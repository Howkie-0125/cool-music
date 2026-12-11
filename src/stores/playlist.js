import { defineStore } from 'pinia';
import api from '@/utils/api';

// 用户歌单（我的喜欢 + 自建歌单）
export const usePlaylistStore = defineStore('playlist', {
    state: () => ({
        playlists: [],       // [{ name, listid, gid, count, isLike }]
        likeGid: '',         // 「我喜欢」的 global_collection_id
        likeListid: '',      // 「我喜欢」的 listid
        likeHashes: [],      // 我喜欢里的歌曲 hash 集合，用于判断是否已喜欢
        loading: false,
        loaded: false,
        _cache: {}
    }),
    getters: {
        likePlaylist: (s) => s.playlists.find((p) => p.isLike) || null,
        customPlaylists: (s) => s.playlists.filter((p) => !p.isLike && !p.isCollected),
        collectedPlaylists: (s) => s.playlists.filter((p) => p.isCollected)
    },
    actions: {
        // 缓存各歌单的全量曲目，避免重复请求
        async _fetchAll(gid) {
            if (this._cache[gid]) return this._cache[gid];
            this._cache[gid] = await api.playlistTracksAll(gid);
            return this._cache[gid];
        },

        async load() {
            if (this.loading) return;
            const raw = localStorage.getItem('cm.auth');
            const auth = raw ? JSON.parse(raw) : null;
            if (!auth?.token) return;

            this.loading = true;
            try {
                const res = await api.userPlaylist(1, 100);
                const info = res?.data?.info || [];
                const uid = String(auth.userid);

                this.playlists = info.map((p) => ({
                    name: p.name,
                    listid: p.listid,
                    gid: p.global_collection_id || '',
                    // 接口里歌曲数量字段是 count（不是 song_count）
                    count: Number(p.count ?? p.song_count ?? 0),
                    isLike: p.name === '我喜欢',
                    isCollected: String(p.list_create_userid) !== uid,
                    createUser: p.nickname || ''
                }));

                // 数量校准：用分页去重后的实际条数（接口的 count 会含重复条目，偏大）
                await Promise.all(this.playlists.map(async (pl) => {
                    if (!pl.gid) return;
                    try {
                        const all = await this._fetchAll(pl.gid);
                        if (all.length > 0) pl.count = all.length;
                    } catch {
                        /* 拿不到就用原值 */
                    }
                }));
                this.playlists = [...this.playlists];

                // 顺手缓存「我喜欢」的 hash
                const likeItem = this.playlists.find((x) => x.isLike);
                if (likeItem?.gid) {
                    const all = await this._fetchAll(likeItem.gid).catch(() => []);
                    this.likeHashes = all.map((s) => (s.audio_info?.hash_128 || s.hash || '').toUpperCase());
                }

                const like = this.playlists.find((p) => p.isLike);
                if (like) {
                    this.likeGid = like.gid;
                    this.likeListid = like.listid;
                    localStorage.setItem('cm.like', JSON.stringify({ gid: like.gid, listid: like.listid }));
                }
                this.loaded = true;
            } catch {
                this.playlists = [];
            } finally {
                this.loading = false;
            }
        },

        // 拉「我喜欢」的歌曲 hash（分页取全，用于红心状态）
        async loadLikeHashes() {
            if (!this.likeGid) return [];
            try {
                const all = await this._fetchAll(this.likeGid);
                this.likeHashes = all.map((s) => (s.audio_info?.hash_128 || s.hash || '').toUpperCase());
                return this.likeHashes;
            } catch {
                return this.likeHashes;
            }
        },

        isLiked(hash) {
            if (!hash) return false;
            return this.likeHashes.includes(String(hash).toUpperCase());
        },

        // 加入「我喜欢」
        async addLike(song) {
            if (!song?.hash) return { ok: false, message: '没有可收藏的歌曲' };
            if (!this.likeListid) await this.load();
            if (!this.likeListid) return { ok: false, message: '未找到「我喜欢」歌单，请先登录' };

            try {
                await api.addToPlaylist(this.likeListid, song);
                const h = String(song.hash).toUpperCase();
                if (!this.likeHashes.includes(h)) this.likeHashes.push(h);
                return { ok: true, message: '已添加到我喜欢' };
            } catch (e) {
                return { ok: false, message: e?.message || '添加失败' };
            }
        },

        async removeLike(song) {
            if (!song?.hash) return { ok: false };
            try {
                await api.removeFromPlaylist(this.likeListid, song);
                this.likeHashes = this.likeHashes.filter((h) => h !== String(song.hash).toUpperCase());
                return { ok: true, message: '已取消喜欢' };
            } catch {
                return { ok: false, message: '取消失败' };
            }
        },

        reset() {
            this._cache = {};
            this.playlists = [];
            this.likeGid = '';
            this.likeListid = '';
            this.likeHashes = [];
            this.loaded = false;
        }
    }
});

export default usePlaylistStore;
