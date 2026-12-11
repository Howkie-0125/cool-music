import { defineStore } from 'pinia';
import api, { proxyAudio } from '@/utils/api';
import { parseLyric } from '@/utils/song';

const QUALITY_ORDER = ['flac', '320', '128'];

export const usePlayerStore = defineStore('player', {
    state: () => ({
        queue: [],          // [{ hash, name, author, cover, duration }]
        index: -1,
        playing: false,
        currentTime: 0,
        duration: 0,
        volume: 0.7,
        muted: false,
        mode: 'loop',       // loop | single | shuffle
        audio: null,
        lyricLines: [],
        lyricText: '',
        loading: false,
        error: '',
        quality: localStorage.getItem('cm.quality') || '320'
    }),
    getters: {
        current: (s) => (s.index >= 0 ? s.queue[s.index] : null),
        hasNext: (s) => s.queue.length > 0,
        progress: (s) => (s.duration ? s.currentTime / s.duration : 0)
    },
    actions: {
        ensureAudio() {
            if (this.audio) return this.audio;
            const audio = new Audio();
            audio.preload = 'auto';
            audio.volume = this.volume;
            audio.addEventListener('timeupdate', () => {
                this.currentTime = audio.currentTime * 1000;
            });
            audio.addEventListener('loadedmetadata', () => {
                this.duration = (audio.duration || 0) * 1000;
            });
            audio.addEventListener('ended', () => this.handleEnded());
            audio.addEventListener('play', () => { this.playing = true; });
            audio.addEventListener('pause', () => { this.playing = false; });
            audio.addEventListener('error', () => {
                this.error = '播放失败，正在尝试下一首';
                setTimeout(() => this.next(), 1200);
            });
            this.audio = audio;
            return audio;
        },

        // 并行请求多个音质，谁先成功用谁（原来是串行等失败，首播要多等好几秒）
        async resolveUrl(hash, qualityList = QUALITY_ORDER) {
            if (!hash) return null;

            const attempts = qualityList.map(async (quality) => {
                try {
                    const res = await api.songUrl(hash, quality);
                    const url = res?.url?.[0];
                    if (url) return { url, quality };
                    throw new Error('no url');
                } catch (e) {
                    throw e;
                }
            });

            try {
                // 任一成功即返回；全部失败才抛错
                return await Promise.any(attempts);
            } catch {
                return null;
            }
        },

        async loadLyric(hash, song = null) {
            this.lyricLines = [];
            this.lyricText = '暂无歌词';
            try {
                // 主路：按 hash 查
                let candidate = (await api.lyric(hash))?.candidates?.[0];
                // 兜底：部分歌曲按 hash 查不到，用「歌名 + 时长」再查一次
                if (!candidate && song?.name) {
                    const keywords = `${song.name} ${song.author || ''}`.trim();
                    const retry = await api.lyricSearch({ hash, keywords, duration: Math.round((song.duration || 0) / 1000) });
                    candidate = retry?.candidates?.[0];
                }
                if (!candidate) return;
                const detail = await api.lyricDetail(candidate.id, candidate.accesskey);
                const raw = detail?.decodeContent || '';
                const lines = parseLyric(raw);
                this.lyricLines = lines;
                this.lyricText = lines.length ? '' : '暂无歌词';
            } catch {
                this.lyricText = '歌词加载失败';
            }
        },

        async playSong(song, list = null) {
            if (list?.length) {
                this.queue = list;
                this.index = Math.max(0, list.findIndex((s) => s.hash === song.hash));
            } else if (song) {
                const exists = this.queue.findIndex((s) => s.hash === song.hash);
                if (exists >= 0) this.index = exists;
                else {
                    this.queue.push(song);
                    this.index = this.queue.length - 1;
                }
            }
            await this.play();
        },

        async play() {
            const song = this.current;
            if (!song) return;
            const audio = this.ensureAudio();
            this.loading = true;
            this.error = '';

            const qualities = this.quality === 'flac'
                ? ['flac', '320', '128']
                : this.quality === '320' ? ['320', '128'] : ['128'];

            const resolved = await this.resolveUrl(song.hash, qualities);
            this.loading = false;
            if (!resolved) {
                this.error = '该歌曲暂无版权或需要会员';
                return;
            }

            // 先设置 src 并立刻触发播放，歌词随后异步加载（不阻塞出声）
            audio.src = proxyAudio(resolved.url);
            this.resolvedQuality = resolved.quality;
            audio.play().catch(() => {
                this.error = '需要点击一次播放按钮才能开始';
            });
            this.loadLyric(song.hash, song);
        },

        toggle() {
            const audio = this.ensureAudio();
            if (!this.current) return;
            if (audio.paused) {
                if (!audio.src) this.play();
                else audio.play().catch(() => {});
            } else {
                audio.pause();
            }
        },

        pause() { this.audio?.pause(); },

        handleEnded() {
            if (this.mode === 'single') {
                this.seek(0);
                this.play();
                return;
            }
            this.next();
        },

        next() {
            if (!this.queue.length) return;
            if (this.mode === 'shuffle') {
                let idx = this.index;
                while (idx === this.index && this.queue.length > 1) {
                    idx = Math.floor(Math.random() * this.queue.length);
                }
                this.index = idx;
            } else {
                this.index = (this.index + 1) % this.queue.length;
            }
            this.play();
        },

        prev() {
            if (!this.queue.length) return;
            this.index = (this.index - 1 + this.queue.length) % this.queue.length;
            this.play();
        },

        seek(ms) {
            const audio = this.ensureAudio();
            if (!audio.duration) return;
            audio.currentTime = Math.max(0, Math.min(audio.duration, ms / 1000));
            this.currentTime = audio.currentTime * 1000;
        },

        setVolume(v) {
            this.volume = Math.max(0, Math.min(1, v));
            if (this.audio) this.audio.volume = this.muted ? 0 : this.volume;
        },

        toggleMute() {
            this.muted = !this.muted;
            if (this.audio) this.audio.volume = this.muted ? 0 : this.volume;
        },

        setMode(mode) {
            this.mode = mode;
        },

        setQuality(q) {
            if (this.quality === q) return;
            this.quality = q;
            localStorage.setItem('cm.quality', q);
            // 正在播放时切音质，从当前进度重新取流，不让用户手动重播
            const audio = this.audio;
            if (audio && this.current && !audio.paused) {
                const resumeAt = audio.currentTime;
                this.reloadAt(resumeAt);
            }
        },

        // 用当前音质重新解析同一首歌，并恢复到指定播放位置
        async reloadAt(seconds) {
            const song = this.current;
            if (!song) return;
            try {
                const qualities = this.quality === 'flac'
                    ? ['flac', '320', '128']
                    : this.quality === '320' ? ['320', '128'] : ['128'];
                const resolved = await this.resolveUrl(song.hash, qualities);
                if (!resolved) return;
                const audio = this.ensureAudio();
                this.loading = true;
                audio.src = proxyAudio(resolved.url);
                audio.currentTime = seconds || 0;
                await audio.play();
                this.loading = false;
            } catch {
                this.loading = false;
            }
        },

        addToQueue(songs) {
            const list = Array.isArray(songs) ? songs : [songs];
            for (const s of list) {
                if (!this.queue.find((x) => x.hash === s.hash)) this.queue.push(s);
            }
            if (this.index < 0 && this.queue.length) this.index = 0;
        },

        clearQueue() {
            this.queue = [];
            this.index = -1;
            this.pause();
        },

        removeAt(i) {
            this.queue.splice(i, 1);
            if (this.index >= this.queue.length) this.index = this.queue.length - 1;
        }
    }
});

export default usePlayerStore;
