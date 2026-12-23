import { defineStore } from 'pinia';
import api, { proxyAudio } from '@/utils/api';
import { parseLyric } from '@/utils/song';
import { enrichCloudSong } from '@/utils/cloud';
import { requireLogin as ensureLogin, isLoggedIn } from '@/utils/requireLogin';

const QUALITY_ORDER = ['flac', '320', '128'];
const MODE_KEY = 'cm.mode';
const PLAYBACK_KEY = 'cm.playback.v1';
const PLAYBACK_QUEUE_MAX = 200;
const HISTORY_MAX = 200;
const MODES = ['loop', 'single', 'shuffle'];
// 上次落盘时间：timeupdate 里做节流，避免频繁写 localStorage
let lastSavedAt = 0;

// 只保存恢复播放需要的字段，避免队列过大撑爆 localStorage
const slimSong = (s) => ({
    hash: s.hash || '',
    name: s.name || '',
    author: s.author || '',
    cover: s.cover || '',
    duration: s.duration || 0,
    albumId: s.albumId || '',
    albumName: s.albumName || '',
    hash320: s.hash320 || '',
    hashFlac: s.hashFlac || '',
    fileid: s.fileid || '',
    mixsongid: s.mixsongid || '',
    // 云盘歌曲：播放时走 /user/cloud/url，歌词/封面用曲库匹配到的标准信息
    cloud: !!s.cloud,
    cloudName: s.cloudName || '',
    stdHash: s.stdHash || '',
    altHashes: Array.isArray(s.altHashes) ? s.altHashes : [],
    albumAudioId: s.albumAudioId || '',
    source: s.source || ''
});

const readMode = () => {
    try {
        const m = localStorage.getItem(MODE_KEY);
        return MODES.includes(m) ? m : 'loop';
    } catch {
        return 'loop';
    }
};

export const usePlayerStore = defineStore('player', {
    state: () => ({
        queue: [],          // [{ hash, name, author, cover, duration }]
        index: -1,
        playing: false,
        currentTime: 0,
        duration: 0,
        volume: 0.7,
        muted: false,
        // 播放模式持久化：上次选的随机/单曲/循环，下次打开继续用
        mode: readMode(),   // loop | single | shuffle
        audio: null,
        lyricLines: [],
        lyricText: '',
        loading: false,
        error: '',
        quality: localStorage.getItem('cm.quality') || '320',
        // 无限推荐：队尾自动补歌的加载器（私人推荐用）
        endlessLoader: null,
        extending: false,
        // 当前队列来源：daily = 每日推荐（用于播放按钮切换暂停状态）
        queueSource: '',
        // 随机播放的播放历史栈：记录当前歌曲之前听过的歌曲 hash，上一首按它回退
        shuffleHistory: [],
        // 启动恢复时待应用的播放位置（毫秒）
        pendingSeekMs: 0
    }),
    getters: {
        current: (s) => (s.index >= 0 ? s.queue[s.index] : null),
        hasNext: (s) => s.queue.length > 0,
        progress: (s) => (s.duration ? s.currentTime / s.duration : 0),
        // 当前队列是否由私人推荐（无限连播）驱动
        isPrivateMode: (s) => typeof s.endlessLoader === 'function',
        // 当前队列是否为每日推荐
        isDailyMode: (s) => s.queueSource === 'daily'
    },
    actions: {
        ensureAudio() {
            if (this.audio) return this.audio;
            const audio = new Audio();
            audio.preload = 'auto';
            audio.volume = this.volume;
            audio.addEventListener('timeupdate', () => {
                this.currentTime = audio.currentTime * 1000;
                // 每 3 秒落一次盘，记住播放进度
                if (this.playing && Date.now() - lastSavedAt > 3000) this.savePlaybackState();
            });
            audio.addEventListener('loadedmetadata', () => {
                this.duration = (audio.duration || 0) * 1000;
            });
            audio.addEventListener('ended', () => this.handleEnded());
            audio.addEventListener('play', () => { this.playing = true; });
            audio.addEventListener('pause', () => { this.playing = false; });
            audio.addEventListener('error', () => {
                // 退出登录/清空播放时我们主动移除了 src，这时的 error 不是播放失败
                if (!audio.getAttribute('src') || !this.current) return;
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
                // 候选 hash：当前 hash + 曲库搜索匹配到的多个音质 hash（云盘文件 MD5 查不到时靠它们）
                const hashList = [...new Set(
                    [hash, ...(Array.isArray(song?.altHashes) ? song.altHashes : []), song?.stdHash]
                        .filter(Boolean)
                        .map((h) => String(h).toUpperCase())
                )];
                let candidate = null;
                for (const h of hashList) {
                    candidate = (await api.lyric(h))?.candidates?.[0];
                    if (candidate) break;
                }
                // 兜底一：用「歌名 + 时长」再查一次
                if (!candidate && song?.name) {
                    const keywords = `${song.name} ${song.author || ''}`.trim();
                    const retry = await api.lyricSearch({ hash, keywords, duration: Math.round((song.duration || 0) / 1000) });
                    candidate = retry?.candidates?.[0];
                }
                // 兜底二：只要歌名再查（歌手名带序号 / 本地音乐等占位词时，上一轮会查空）
                if (!candidate && song?.name) {
                    const retry = await api.lyricSearch({ keywords: String(song.name).trim(), duration: Math.round((song.duration || 0) / 1000) });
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
            if (!ensureLogin()) {
                // 未登录：清掉页面上直接写入的队列/当前歌曲，等登录后再重新点播
                this.resetPlayback();
                return false;
            }
            if (list?.length) {
                const changedList = this._isDifferentQueue(list);
                this.queue = list;
                this.index = Math.max(0, list.findIndex((s) => s.hash === song.hash));
                if (changedList) {
                    this.shuffleHistory = [];
                } else {
                    this._rememberCurrent();
                }
            } else if (song) {
                const exists = this.queue.findIndex((s) => s.hash === song.hash);
                if (exists >= 0) {
                    if (exists !== this.index) this._rememberCurrent();
                    this.index = exists;
                } else {
                    this._rememberCurrent();
                    this.queue.push(song);
                    this.index = this.queue.length - 1;
                }
            }
            await this.play();
            return true;
        },

        // 判断新列表是否和当前队列是同一批歌（用于决定是否清空随机历史）
        _isDifferentQueue(list) {
            if (!Array.isArray(list) || !this.queue.length) return true;
            if (list.length !== this.queue.length) return true;
            const cur = this.queue.map((s) => s.hash);
            const next = list.map((s) => s.hash);
            return cur.some((h, i) => h !== next[i]);
        },

        // 把当前歌曲压入随机播放历史（栈底在前，最近在最后）
        _rememberCurrent() {
            const cur = this.current;
            if (!cur?.hash || this.index < 0) return;
            const h = String(cur.hash).toUpperCase();
            const hist = this.shuffleHistory.filter((x) => x !== h);
            hist.push(h);
            if (hist.length > HISTORY_MAX) hist.splice(0, hist.length - HISTORY_MAX);
            this.shuffleHistory = hist;
        },

        async play() {
            if (!ensureLogin()) {
                this.resetPlayback();
                return false;
            }
            const song = this.current;
            if (!song) return;
            const audio = this.ensureAudio();
            this.loading = true;
            this.error = '';

            // 启动恢复时待跳转的位置（毫秒）；正常切歌则为 0
            const seekMs = this.pendingSeekMs > 0 ? this.pendingSeekMs : 0;
            this.pendingSeekMs = 0;

            const qualities = this.quality === 'flac'
                ? ['flac', '320', '128']
                : this.quality === '320' ? ['320', '128'] : ['128'];

            // 云盘歌曲：播放地址来自云盘接口（hash 是上传文件的 MD5）
            let resolved = null;
            if (song.cloud) {
                // 「我的音乐」队列里的云盘歌曲可能只有原始文件名，先补齐歌名/封面/标准 hash
                if (!song.stdHash || !song.cover) {
                    try { await enrichCloudSong(song); } catch { /* 搜不到不影响播放 */ }
                }
                try {
                    const r = await api.cloudUrl(song.hash, song.cloudName || song.name);
                    const url = r?.data?.url || r?.url;
                    if (url) resolved = { url, quality: 'cloud' };
                } catch {
                    resolved = null;
                }
            } else {
                resolved = await this.resolveUrl(song.hash, qualities);
            }
            this.loading = false;
            if (!resolved) {
                this.error = song.cloud ? '该云盘文件暂时无法获取播放地址' : '该歌曲暂无版权或需要会员';
                return;
            }

            // 先设置 src 并立刻触发播放，歌词随后异步加载（不阻塞出声）
            audio.src = proxyAudio(resolved.url);
            this.resolvedQuality = resolved.quality;
            if (seekMs > 0) {
                // 恢复上次播放位置：等音频元数据就绪后跳转，避免设置被浏览器忽略
                const seekSec = seekMs / 1000;
                const applySeek = () => {
                    try { audio.currentTime = seekSec; } catch { /* ignore */ }
                };
                this.currentTime = seekMs;
                audio.addEventListener('loadedmetadata', applySeek, { once: true });
                if (audio.readyState >= 1) applySeek();
            } else {
                this.currentTime = 0;
            }
            audio.play().catch(() => {
                this.error = '需要点击一次播放按钮才能开始';
            });
            // 云盘文件 hash 通常匹配不到歌词，使用搜索匹配到的标准 hash 查询
            this.loadLyric(song.stdHash || song.hash, song);
        },

        toggle() {
            if (!ensureLogin()) {
                this.resetPlayback();
                return;
            }
            const audio = this.ensureAudio();
            if (!this.current) return;
            if (audio.paused) {
                // 已播完的歌：从 0 重新开始（不是停在结尾假装暂停）
                if (audio.ended || (audio.duration && audio.currentTime >= audio.duration - 0.3)) {
                    audio.currentTime = 0;
                    this.currentTime = 0;
                }
                if (!audio.src) this.play();
                else audio.play().catch(() => {});
            } else {
                audio.pause();
            }
        },

        pause() { this.audio?.pause(); },

        // 停止：暂停并回到开头
        stop() {
            this.audio?.pause();
            this.seek(0);
        },

        handleEnded() {
            if (this.mode === 'single') {
                this.seek(0);
                this.play();
                return;
            }
            this.next();
        },

        next() {
            if (!ensureLogin()) {
                this.resetPlayback();
                return;
            }
            if (!this.queue.length) return;
            // 无限推荐：快放到底时提前补一批，队列永不耗尽
            if (this.index >= this.queue.length - 2) this.extendQueue();
            if (this.mode === 'shuffle') {
                // 先记下当前这首歌，再随机挑下一首
                this._rememberCurrent();
                let idx = -1;
                if (this.queue.length > 1) {
                    let guard = 0;
                    while (guard < 100) {
                        idx = Math.floor(Math.random() * this.queue.length);
                        if (idx !== this.index) break;
                        guard += 1;
                    }
                }
                if (idx >= 0 && idx !== this.index) this.index = idx;
            } else {
                this.index = (this.index + 1) % this.queue.length;
            }
            this.play();
        },

        // 设置无限推荐加载器（传 null 关闭）
        setEndless(loader) {
            this.endlessLoader = typeof loader === 'function' ? loader : null;
        },

        // 标记当前队列来源（'' | 'daily'）
        setQueueSource(src = '') {
            this.queueSource = src || '';
        },

        // 从加载器再取一批歌追加到队尾
        async extendQueue() {
            if (this.extending || typeof this.endlessLoader !== 'function') return 0;
            this.extending = true;
            try {
                const more = await this.endlessLoader();
                if (!Array.isArray(more) || !more.length) return 0;
                const seen = new Set(this.queue.map((s) => s.hash));
                const add = more.filter((s) => s?.hash && !seen.has(s.hash));
                if (add.length) this.queue.push(...add);
                return add.length;
            } catch {
                return 0;
            } finally {
                this.extending = false;
            }
        },

        prev() {
            if (!ensureLogin()) {
                this.resetPlayback();
                return;
            }
            if (!this.queue.length) return;
            // 随机模式：优先回到上一首听过的歌（历史上的最近一首）
            if (this.mode === 'shuffle') {
                const curHash = String(this.current?.hash || '').toUpperCase();
                const hist = [...this.shuffleHistory];
                while (hist.length) {
                    const h = hist.pop();
                    const idx = this.queue.findIndex((s) => String(s.hash || '').toUpperCase() === h);
                    if (idx >= 0 && idx !== this.index) {
                        this.shuffleHistory = hist.filter((x) => x !== h);
                        this.index = idx;
                        this.play();
                        return;
                    }
                }
                if (curHash) {
                    this.shuffleHistory = this.shuffleHistory.filter((x) => x !== curHash);
                }
            }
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
            if (!MODES.includes(mode)) return;
            this.mode = mode;
            // 切换播放模式时重置随机历史，避免混入列表循环的顺序
            this.shuffleHistory = [];
            try { localStorage.setItem(MODE_KEY, mode); } catch { /* ignore */ }
            // 同时落一份到主进程配置：localStorage 在强制结束进程时可能来不及刷盘
            window.cool?.store.set('playMode', mode);
        },

        // 把当前队列、歌曲与播放进度落盘，下次启动恢复
        savePlaybackState() {
            try {
                // 未登录不记录播放历史，等登录后再记录
                if (!isLoggedIn()) {
                    localStorage.removeItem(PLAYBACK_KEY);
                    return;
                }
                if (!this.queue.length || this.index < 0 || !this.current) {
                    localStorage.removeItem(PLAYBACK_KEY);
                    return;
                }
                const total = this.queue.length;
                // 以当前歌曲为中心最多保存 200 首，队列过大时也能恢复上次听到的位置
                let start = Math.max(0, this.index - 50);
                let end = Math.min(total, start + PLAYBACK_QUEUE_MAX);
                if (end - start < PLAYBACK_QUEUE_MAX) start = Math.max(0, end - PLAYBACK_QUEUE_MAX);
                const queue = this.queue.slice(start, end).map(slimSong);
                const payload = {
                    v: 1,
                    queue,
                    index: this.index - start,
                    currentTime: Math.max(0, Math.round(this.currentTime || 0)),
                    queueSource: this.queueSource === 'daily' ? 'daily' : '',
                    shuffleHistory: this.shuffleHistory.slice(-HISTORY_MAX),
                    playing: !!this.playing,
                    savedAt: Date.now()
                };
                localStorage.setItem(PLAYBACK_KEY, JSON.stringify(payload));
                lastSavedAt = Date.now();
            } catch {
                /* 存储不可用/写满时不影响正常播放 */
            }
        },

        // 启动时恢复上次的队列、歌曲与播放进度；只恢复不自动播放，等待用户手动点播放
        async restorePlaybackState() {
            // 未登录时不恢复上次播放记录，并清掉可能残留的本地记录
            if (!isLoggedIn()) {
                this.resetPlayback();
                return false;
            }
            let saved = null;
            try { saved = JSON.parse(localStorage.getItem(PLAYBACK_KEY) || 'null'); } catch { saved = null; }
            if (!saved || saved.v !== 1 || !Array.isArray(saved.queue) || !saved.queue.length) return false;
            const queue = saved.queue.filter((s) => s && s.hash);
            if (!queue.length) return false;
            const index = Math.max(0, Math.min(queue.length - 1, Number(saved.index) || 0));
            this.queue = queue;
            this.index = index;
            this.queueSource = saved.queueSource === 'daily' ? 'daily' : '';
            this.shuffleHistory = Array.isArray(saved.shuffleHistory)
                ? saved.shuffleHistory.filter((h) => typeof h === 'string').slice(-HISTORY_MAX)
                : [];
            this.setEndless(null);
            let pos = Math.max(0, Number(saved.currentTime) || 0);
            const dur = Number(this.current?.duration || 0);
            // 上次已播到结尾附近：从头开始
            if (dur > 0 && pos > dur - 3000) pos = 0;
            this.pendingSeekMs = pos;
            this.currentTime = pos;
            // 注意：这里不调用 play()，避免打开应用就自动出声；
            // 用户手动点击播放时，toggle() 会走 play() 并应用 pendingSeekMs 接着上次进度播放
            this.playing = false;
            this.loading = false;
            // 云盘歌曲：打开应用时后台补齐歌名/海报/标准 hash，播放栏和队列立即可见
            for (const s of this.queue) {
                if (s?.cloud && (!s.stdHash || !s.cover)) {
                    enrichCloudSong(s).catch(() => {});
                }
            }
            return true;
        },

        // 启动时恢复上次的播放模式（以主进程配置为准，localStorage 兜底）
        async initPersistentState() {
            try {
                const saved = await window.cool?.store.get('playMode');
                if (MODES.includes(saved)) {
                    this.mode = saved;
                    try { localStorage.setItem(MODE_KEY, saved); } catch { /* ignore */ }
                }
            } catch { /* ignore */ }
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
            this.shuffleHistory = [];
            this.endlessLoader = null;
            this.queueSource = '';
            this.pause();
            this.savePlaybackState();
        },

        // 退出登录时彻底清空播放状态：队列、当前歌曲、时长、歌词与持久化记录
        resetPlayback() {
            const audio = this.audio;
            if (audio) {
                try {
                    audio.pause();
                    audio.removeAttribute('src');
                    audio.load();
                } catch { /* ignore */ }
            }
            this.queue = [];
            this.index = -1;
            this.playing = false;
            this.currentTime = 0;
            this.duration = 0;
            this.lyricLines = [];
            this.lyricText = '';
            this.loading = false;
            this.error = '';
            this.shuffleHistory = [];
            this.endlessLoader = null;
            this.extending = false;
            this.queueSource = '';
            this.pendingSeekMs = 0;
            this.resolvedQuality = '';
            try { localStorage.removeItem(PLAYBACK_KEY); } catch { /* ignore */ }
        },

        removeAt(i) {
            this.queue.splice(i, 1);
            if (this.index >= this.queue.length) this.index = this.queue.length - 1;
            const remain = new Set(this.queue.map((s) => String(s.hash || '').toUpperCase()));
            this.shuffleHistory = this.shuffleHistory.filter((h) => remain.has(h));
            if (!this.queue.length) {
                this.endlessLoader = null;
                this.queueSource = '';
            }
            this.savePlaybackState();
        }
    }
});

export default usePlayerStore;
