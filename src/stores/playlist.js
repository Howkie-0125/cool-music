import { defineStore } from 'pinia';
import api from '@/utils/api';

// 用户歌单（我的喜欢 + 自建歌单）
export const usePlaylistStore = defineStore('playlist', {
    state: () => ({
        playlists: [],       // [{ name, listid, gid, count, isLike }]
        likeGid: '',         // 「我喜欢」的 global_collection_id
        likeListid: '',      // 「我喜欢」的 listid
        likeHashes: [],      // 我喜欢里的歌曲 hash 集合，用于判断是否已喜欢
        likeFileids: {},     // 我喜欢 hash → fileid（取消喜欢时需要用）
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
                    this._setLikeData(all);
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
                this._setLikeData(all);
                return this.likeHashes;
            } catch {
                return this.likeHashes;
            }
        },

        _setLikeData(all) {
            const hashes = [];
            const fileids = {};
            for (const s of all || []) {
                const h = String(s.audio_info?.hash_128 || s.hash || '').toUpperCase();
                if (!h) continue;
                hashes.push(h);
                const fid = s.fileid ?? s.file_id ?? 0;
                if (fid) fileids[h] = fid;
            }
            this.likeHashes = hashes;
            this.likeFileids = fileids;
        },

        _bumpLikeCount(delta) {
            const like = this.playlists.find((p) => p.isLike);
            if (like) like.count = Math.max(0, Number(like.count || 0) + delta);
        },

        isLiked(hash) {
            if (!hash) return false;
            return this.likeHashes.includes(String(hash).toUpperCase());
        },

        // 一首歌可能有多个音质 hash（hash / hash320 / hashFlac），任一命中即视为已喜欢
        _songHashes(song) {
            if (!song) return [];
            return [...new Set(
                [song.hash, song.hash320, song.hashFlac]
                    .filter(Boolean)
                    .map((h) => String(h).toUpperCase())
            )];
        },

        isSongLiked(song) {
            const hashes = this._songHashes(song);
            return hashes.some((h) => this.likeHashes.includes(h));
        },

        // 加入「我喜欢」
        async addLike(song) {
            if (!song?.hash) return { ok: false, message: '没有可收藏的歌曲' };
            if (!this.likeListid) await this.load();
            if (!this.likeListid) return { ok: false, message: '未找到「我喜欢」歌单，请先登录' };

            try {
                await api.addToPlaylist(this.likeListid, song);
                const h = String(song.hash).toUpperCase();
                if (!this.likeHashes.includes(h)) {
                    this.likeHashes = [...this.likeHashes, h];
                    this._bumpLikeCount(1);
                }
                // 歌单内容已变化，清掉缓存让下次读取拿到最新列表（含 fileid）
                delete this._cache[this.likeGid];
                return { ok: true, message: '已添加到我喜欢', liked: true };
            } catch (e) {
                return { ok: false, message: e?.message || '添加失败' };
            }
        },

        async removeLike(song) {
            if (!song?.hash) return { ok: false, message: '没有可取消的歌曲' };
            if (!this.likeListid) await this.load();
            if (!this.likeListid) return { ok: false, message: '未找到「我喜欢」歌单，请先登录' };
            const h = String(song.hash).toUpperCase();
            try {
                // 取消喜欢接口要的是「我喜欢」歌单里的 fileid，而不是歌曲 hash。
                // 不能用当前播放歌曲自带的 fileid：它可能来自另一个歌单，不同歌单的 fileid 不通用。
                let fileid = this.likeFileids[h] || 0;
                if (!fileid) {
                    delete this._cache[this.likeGid];
                    const all = await this._fetchAll(this.likeGid).catch(() => []);
                    this._setLikeData(all);
                    fileid = this.likeFileids[h] || 0;
                    // 多音质 hash 兜底：用 hash_320 / hash_flac 等别名再匹配一次
                    if (!fileid) {
                        const wanted = new Set(this._songHashes(song));
                        for (const s of all || []) {
                            const info = s.audio_info || {};
                            const hs = [info.hash_128, info.hash_320, info.hash_flac, s.hash]
                                .filter(Boolean)
                                .map((x) => String(x).toUpperCase());
                            if (hs.some((x) => wanted.has(x))) {
                                fileid = s.fileid ?? s.file_id ?? 0;
                                if (fileid) break;
                            }
                        }
                    }
                }
                if (!fileid) throw new Error('未找到该歌曲在「我喜欢」中的记录');
                await api.removeFromPlaylist(this.likeListid, fileid);
                const wanted = new Set([...this._songHashes(song), h]);
                const had = this.likeHashes.some((x) => wanted.has(x));
                this.likeHashes = this.likeHashes.filter((x) => !wanted.has(x));
                delete this.likeFileids[h];
                if (had) this._bumpLikeCount(-1);
                delete this._cache[this.likeGid];
                return { ok: true, message: '已取消喜欢', liked: false };
            } catch (e) {
                return { ok: false, message: e?.message || '取消失败' };
            }
        },

        reset() {
            this._cache = {};
            this.playlists = [];
            this.likeGid = '';
            this.likeListid = '';
            this.likeHashes = [];
            this.likeFileids = {};
            this.loaded = false;
        }
    }
});

export default usePlaylistStore;
