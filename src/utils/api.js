// src/utils/api.js —— 统一请求层（对接本地 MoeKoe/kugoumusicapi 后端）
let API_BASE = 'http://127.0.0.1:6521';

export const setApiBase = (base) => { if (base) API_BASE = base.replace(/\/+$/, ''); };
export const getApiBase = () => API_BASE;

const authHeader = () => {
    try {
        const raw = localStorage.getItem('cm.auth');
        if (!raw) return '';
        const a = JSON.parse(raw);
        const parts = [];
        if (a.token) parts.push(`token=${a.token}`);
        if (a.userid) parts.push(`userid=${a.userid}`);
        if (a.dfid) parts.push(`dfid=${a.dfid}`);
        return parts.join(';');
    } catch {
        return '';
    }
};

const request = async (path, params = {}, options = {}) => {
    const url = new URL(`${API_BASE}${path}`);
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    const headers = { 'Content-Type': 'application/json' };
    const auth = authHeader();
    if (auth) headers.Authorization = auth;

    const res = await fetch(url.toString(), {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined
    });
    let text = '';
    try {
        text = await res.text();
    } catch (e) {
        return { status: 0, error_msg: '网络读取失败，请检查连接', data: null };
    }

    try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') return parsed;
        return { status: 0, error_msg: String(parsed ?? '响应格式异常'), data: null };
    } catch {
        // 非 JSON 响应：截断展示，避免把整页 HTML 塞进提示
        const brief = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
        return { status: 0, error_msg: brief || '服务返回了非预期的内容', data: null };
    }
};

export const api = {
    health: () => request('/__health'),

    // 首页
    recommend: () => request('/everyday/recommend'),
    rankList: () => request('/rank/list'),
    rankAudio: (rankid, page = 1, pagesize = 50) => request('/rank/audio', { rankid, page, pagesize }),
    playlistSquare: (category_id = 0) => request('/top/playlist', { category_id }),
    // 私人推荐（card_id: 1=私人专属好歌 2=经典怀旧 3=热门 4=小众 6=VIP专属）
    topCard: (card_id = '1') => request('/top/card', { card_id }),
    // 私人电台：每次返回几首，反复调用即可无限续播
    personalFm: (params = {}) => request('/personal/fm', params, { method: 'POST', body: {} }),

    // 云盘
    userCloud: (page = 1, pagesize = 50) => request('/user/cloud', { page, pagesize }),
    cloudUrl: (hash, name) => request('/user/cloud/url', { hash, name, album_id: 0 }),
    cloudDel: async (fileids) => {
        const res = await request('/user/cloud/del', { fileids }, { method: 'POST', body: {} });
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.msg || res?.error || '删除失败');
        return res;
    },
    // 上传本地音频到云盘：二进制 body 交给本地服务处理，返回上传结果
    cloudUpload: (file, opts = {}) => new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        const url = new URL(`${API_BASE}/user/cloud/upload`);
        if (opts.name) url.searchParams.set('name', opts.name);
        if (opts.author_name) url.searchParams.set('author_name', opts.author_name);
        if (opts.extendname) url.searchParams.set('extendname', opts.extendname);
        if (opts.auto_match !== undefined) url.searchParams.set('auto_match', opts.auto_match ? '1' : '0');
        xhr.open('POST', url.toString());
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        const auth = authHeader();
        if (auth) xhr.setRequestHeader('Authorization', auth);
        if (xhr.upload) {
            xhr.upload.onprogress = (e) => {
                if (opts.onProgress && e.lengthComputable && e.total) opts.onProgress(e.loaded / e.total);
            };
        }
        xhr.onload = () => {
            let parsed = null;
            try { parsed = JSON.parse(xhr.responseText); } catch { /* 非 JSON */ }
            if (parsed && typeof parsed === 'object') {
                if (opts.onProgress) opts.onProgress(1);
                resolve(parsed);
            } else {
                const brief = String(xhr.responseText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
                resolve({ status: 0, error_msg: brief || `上传失败（HTTP ${xhr.status}）`, data: null });
            }
        };
        xhr.onerror = () => resolve({ status: 0, error_msg: '上传失败，请检查网络或本地服务', data: null });
        xhr.ontimeout = () => resolve({ status: 0, error_msg: '上传超时，请稍后重试', data: null });
        xhr.timeout = 10 * 60 * 1000;
        xhr.send(file);
    }),

    // 搜索
    search: (keywords, page = 1, pagesize = 30) => request('/search', { keywords, page, pagesize }),
    searchSuggest: (keywords) => request('/search/suggest', { keywords }),

    // 歌单
    playlistDetail: (ids) => request('/playlist/detail', { ids }),
    playlistTracks: (id, page = 1, pagesize = 100) => request('/playlist/track/all', { id, page, pagesize }),

    // 分页取全歌单（接口单页上限 200）
    playlistTracksAll: async (id, maxPages = 20) => {
        const out = [];
        for (let page = 1; page <= maxPages; page++) {
            const res = await request('/playlist/track/all', { id, page, pagesize: 200 });
            const songs = res?.data?.songs || [];
            if (!songs.length) break;
            out.push(...songs);
            const total = Number(res?.data?.list_info?.count ?? res?.data?.total ?? 0);
            if (total && out.length >= total) break;
            if (songs.length < 200) break;
        }
        // 去重（防止跨页重复）
        const seen = new Set();
        return out.filter((s) => {
            const h = (s.audio_info?.hash_128 || s.hash || '').toUpperCase();
            if (!h || seen.has(h)) return false;
            seen.add(h);
            return true;
        });
    },

    // 播放
    songUrl: (hash, quality = '128', extra = {}) => request('/song/url', { hash, quality, ...extra }),
    privilege: (hash) => request('/privilege/lite', { hash }),
    lyric: (hash) => request('/search/lyric', { hash }),
    lyricSearch: (params) => request('/search/lyric', params),
    lyricDetail: (id, accesskey) => request('/lyric', { id, accesskey, fmt: 'krc', decode: true }),

    // 登录
    qrKey: () => request('/login/qr/key'),
    qrCreate: (key) => request('/login/qr/create', { key, qrimg: true }),
    qrCheck: (key) => request('/login/qr/check', { key, timestamp: Date.now() }),

    // 手机号登录
    sendCaptcha: (mobile) => request('/captcha/sent', { mobile }, { method: 'POST', body: {} }),
    loginCellphone: (mobile, code, userid) => request('/login/cellphone', { mobile, code, userid }, { method: 'POST', body: {} }),

    // 用户
    userDetail: (userid) => request('/user/detail', { userid }),
    userPlaylist: (page = 1, pagesize = 50) => request('/user/playlist', { page, pagesize }),
    userVip: () => request('/user/vip/detail'),
    vipDetail: () => request('/user/vip/detail'),
    listenHistory: () => request('/user/history'),

    // 收藏
    playlistTracksAdd: (params) => request('/playlist/tracks/add', {}, { method: 'POST', body: params }),
    // 新建歌单
    playlistAdd: async (params) => {
        const res = await request('/playlist/add', {}, { method: 'POST', body: params });
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.error || '创建失败');
        return res;
    },
    // 重命名歌单
    playlistUpdate: async ({ listid, name, total_ver = 0, sort = 0 }) => {
        const res = await request('/playlist/update', {}, {
            method: 'POST',
            body: { listid, name, total_ver, sort, type: 0 }
        });
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.error || '重命名失败');
        return res;
    },
    // 删除自建歌单
    playlistDel: async (listid) => {
        const res = await request('/playlist/del', {}, {
            method: 'POST',
            body: { listid, type: 0, total_ver: 0 }
        });
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.error || '删除失败');
        return res;
    },

    // 加入/移出歌单（listid + data=名称|hash）
    addToPlaylist: async (listid, song) => {
        const name = encodeURIComponent(String(song.name || '').replace(/,/g, ''));
        const payload = `${name}|${song.hash}`;
        const res = await request(`/playlist/tracks/add?listid=${listid}&data=${encodeURIComponent(payload)}`);
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.error || '添加失败');
        return res;
    },
    // 移出歌单：fileid 必须是该歌单内的曲目记录 ID（不是歌曲 hash）
    removeFromPlaylist: async (listid, fileid) => {
        const id = typeof fileid === 'object' && fileid ? (fileid.fileid || 0) : fileid;
        if (!id) throw new Error('缺少歌曲记录 ID，无法取消');
        const res = await request(`/playlist/tracks/del?listid=${listid}&fileids=${id}`);
        if (res?.status !== 1) throw new Error(res?.error_msg || res?.error || '取消失败');
        return res;
    }
};

// 音频走本地代理，规避 CORS 与 CDN 校验
export const proxyAudio = (url) => `${API_BASE}/__proxy?url=${encodeURIComponent(url)}`;
export const proxyImage = (url) => {
    if (!url) return '';
    if (url.startsWith('data:') || url.startsWith('/')) return url;
    return `${API_BASE}/__img?url=${encodeURIComponent(url)}`;
};

export const cover = (url, size = 400) => {
    if (!url) return '';
    const resolved = String(url).replace('{size}', String(size));
    return proxyImage(resolved);
};

export const msToTime = (ms) => {
    const total = Math.floor((ms || 0) / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
};

export default api;
