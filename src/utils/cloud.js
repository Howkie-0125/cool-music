// src/utils/cloud.js —— 云盘歌曲的元数据解析（歌名/歌手/海报/标准 hash）
// 云盘上传的文件 hash 是文件 MD5，通常查不到海报与歌词；
// 这里把「文件名 → 歌名/歌手 → 酷狗搜索匹配 → 封面/标准 hash/专辑」这条链路抽出来，
// 云盘页和播放器（「我的音乐」队列、启动恢复）共用，避免只在云盘页点播时才有海报和歌词。
import api, { cover } from './api';

const META_KEY = 'cm.cloud.meta.v1';
const EXT_RE = /\.[a-zA-Z0-9]{2,5}$/;

// 「01. 周杰伦 - 爱在西元前.flac」去掉序号与扩展名
export const cleanCloudText = (s) => String(s || '')
    .replace(EXT_RE, '')
    .replace(/^\s*\d+\s*[.、]\s*/, '')
    .trim();

// 解析云盘文件名：返回 { author, title }
export const parseCloudName = (raw) => {
    const base = cleanCloudText(raw);
    if (base.includes(' - ')) {
        const idx = base.indexOf(' - ');
        return { author: cleanCloudText(base.slice(0, idx)), title: cleanCloudText(base.slice(idx + 3)) };
    }
    return { author: '', title: base };
};

export const readCloudMetaCache = () => {
    try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch { return {}; }
};

export const writeCloudMetaCache = (cache) => {
    try { localStorage.setItem(META_KEY, JSON.stringify(cache)); } catch { /* 存储不可用时忽略 */ }
};

const PLACEHOLDER_AUTHORS = /^(云盘|未知歌手|本地音乐|未知作者)$/;

// 用歌名 + 歌手在酷狗曲库里搜索，返回最匹配结果的封面、标准 hash 与专辑信息。
// 匹配不到时返回 null，调用方保留原歌名/无封面兜底。
export const searchCloudMeta = async (song) => {
    if (!song) return null;
    const parsed = parseCloudName(song.cloudName || song.rawName || song.name || '');
    const rawName = String(song.name || '').trim();
    const title = (rawName && !EXT_RE.test(rawName) && !rawName.includes(' - ')) ? rawName : (parsed.title || rawName);
    const rawAuthor = String(song.author || '').trim();
    const author = PLACEHOLDER_AUTHORS.test(rawAuthor) ? parsed.author : (rawAuthor || parsed.author);
    const keyword = `${title} ${author}`.trim();
    if (!keyword) return null;
    try {
        const res = await api.search(keyword, 1, 8);
        const lists = res?.data?.lists || [];
        if (!lists.length) return null;
        const t = title.toLowerCase();
        const a = author.toLowerCase();
        const score = (it) => {
            let s = 0;
            const n = String(it.SongName || '').toLowerCase();
            const ar = String(it.SingerName || '').toLowerCase();
            if (n === t) s += 6;
            else if (n.includes(t) || t.includes(n)) s += 2;
            if (a && ar && (ar.includes(a) || a.includes(ar))) s += 3;
            // 目标不是现场版时，优先录音室版本
            const live = /live|现场|演唱会/i.test(n);
            const targetLive = /live|现场|演唱会/i.test(t);
            if (live && !targetLive) s -= 2;
            return s;
        };
        const best = [...lists].sort((x, y) => score(y) - score(x))[0];
        if (!best || score(best) < 4) return null;
        const hashes = [best.SQFileHash, best.FileHash, best.HQFileHash, best.ResFileHash]
            .filter(Boolean)
            .map((h) => String(h).toUpperCase());
        const uniq = [...new Set(hashes)];
        return {
            cover: cover(best.Image, 300),
            stdHash: uniq[0] || '',
            hashes: uniq,
            albumId: best.AlbumID || '',
            albumName: best.AlbumName || '',
            albumAudioId: best.MixSongID || '',
            author: best.SingerName || author || '',
            name: best.SongName || title
        };
    } catch {
        return null;
    }
};

// 把匹配结果写回歌曲对象（队列 / 云盘列表共用的对象会被响应式更新）
export const applyCloudMeta = (song, meta) => {
    if (!song || !meta) return;
    if (meta.cover) song.cover = meta.cover;
    if (meta.stdHash) song.stdHash = meta.stdHash;
    if (Array.isArray(meta.hashes) && meta.hashes.length) song.altHashes = meta.hashes;
    if (meta.author) song.author = meta.author;
    if (meta.albumId) {
        song.albumId = meta.albumId;
        song.album = meta.albumId;
    }
    if (meta.albumName) song.albumName = meta.albumName;
    if (meta.albumAudioId) song.albumAudioId = meta.albumAudioId;
    // 歌名缺失或还是原始文件名时，用搜索到的规范歌名
    const cur = String(song.name || '').trim();
    if (meta.name && (!cur || EXT_RE.test(cur) || cur.includes(' - '))) song.name = meta.name;
    if (!song.cloudName) {
        const parsed = parseCloudName(song.name || '');
        song.cloudName = song.name || parsed.title || '';
    }
};

// 补齐一首云盘歌曲的元数据：优先读本地缓存，缓存没有就搜索并写回
export const enrichCloudSong = async (song, opts = {}) => {
    if (!song || !song.hash) return null;
    const cache = readCloudMetaCache();
    let meta = cache[song.hash] || null;
    if (!meta || opts.force) {
        meta = await searchCloudMeta(song);
        if (meta) {
            cache[song.hash] = meta;
            writeCloudMetaCache(cache);
        }
    }
    if (meta) applyCloudMeta(song, meta);
    return meta;
};

export default { cleanCloudText, parseCloudName, searchCloudMeta, applyCloudMeta, enrichCloudSong };
