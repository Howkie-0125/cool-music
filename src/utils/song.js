// src/utils/song.js —— 不同接口返回的歌曲结构差异很大，统一归一化
import { cover } from './api';

// 搜索接口：FileHash / SongName / SingerName / Duration(秒) / Image
export const fromSearch = (s) => ({
    hash: (s.FileHash || '').toUpperCase(),
    name: s.SongName || s.FileName || '未知歌曲',
    author: s.SingerName || '未知歌手',
    cover: cover(s.Image, 300),
    duration: (s.Duration || 0) * 1000,
    albumId: s.AlbumID || s.AlbumId || '',
    albumName: s.AlbumName || '',
    source: 'search'
});

// 每日推荐：hash / songname / author_name / sizable_cover / time_length(秒)
export const fromRecommend = (s) => ({
    hash: (s.hash || s.hash_128 || '').toUpperCase(),
    name: s.ori_audio_name || s.songname || '未知歌曲',
    author: s.author_name || '未知歌手',
    cover: cover(s.sizable_cover || s.trans_param?.union_cover, 300),
    duration: (s.time_length || 0) * 1000,
    albumId: s.album_id || '',
    albumName: s.album_name || '',
    source: 'recommend'
});

// 排行 / 歌单：audio_info 内含各音质 hash
export const fromRank = (s) => {
    const info = s.audio_info || {};
    const authors = (s.authors || []).map((a) => a.author_name).join('、');
    return {
        hash: (info.hash_128 || info.hash_320 || info.hash_flac || s.hash || '').toUpperCase(),
        hash320: (info.hash_320 || '').toUpperCase(),
        hashFlac: (info.hash_flac || '').toUpperCase(),
        name: s.songname || s.filename || '未知歌曲',
        author: s.author_name || authors || '未知歌手',
        cover: cover(s.trans_param?.union_cover || s.album_info?.image, 300),
        duration: (info.duration_128 || info.duration_320 || 0),
        albumId: s.album_id || '',
        albumName: s.album_info?.album_name || '',
        source: 'rank'
    };
};

// 歌单歌曲：接口返回的是云歌单结构（filename / hash / cover / singerinfo / timelen）
export const fromPlaylist = (s) => {
    const info = s.audio_info || {};
    const singer = (s.singerinfo || []).map((x) => x.name).filter(Boolean).join('、');
    // filename 形如「歌手 - 歌名」，取出歌名
    const rawName = s.songname || s.filename || s.name || '';
    const name = rawName.includes(' - ') ? rawName.split(' - ').slice(1).join(' - ') : rawName;
    return {
        hash: (info.hash_128 || s.hash || info.hash_320 || '').toUpperCase(),
        hash320: (info.hash_320 || '').toUpperCase(),
        name: name || '未知歌曲',
        author: s.singername || singer || (rawName.includes(' - ') ? rawName.split(' - ')[0] : '未知歌手'),
        cover: cover(s.cover || s.album_img || s.trans_param?.union_cover, 300),
        duration: s.timelen || info.duration_128 || 0,
        albumId: s.album_id || '',
        fileid: s.fileid || '',
        mixsongid: s.mixsongid || '',
        source: 'playlist'
    };
};

export const normalize = (list, mapper) => (Array.isArray(list) ? list.map(mapper).filter((s) => s.hash) : []);

// 解析歌词：同时支持 LRC `[mm:ss.xx]` 与 KRC `[起始ms,时长ms]` 两种时间戳格式
// KRC 额外解析 `<offset,dur,0>字` 得到逐字时间轴（桌面歌词 KTV 逐字高亮要用）
export const parseLyric = (raw) => {
    if (!raw) return [];
    const lines = [];
    // KRC：整行一个时间戳 [start,dur]<逐字偏移...>文本
    const krcRe = /^\[(\d+),(\d+)\]/;
    // KRC 逐字标记：<相对行首的偏移ms, 该字时长ms, 0>
    const wordRe = /<(\d+),(\d+),(\d+)>([^<]*)/g;
    // LRC：一行可能有多个 [mm:ss.xx]
    const lrcRe = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

    for (const rawLine of String(raw).replace(/^\uFEFF/, '').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('[id:') || line.startsWith('[ar:') ||
            line.startsWith('[ti:') || line.startsWith('[al:') || line.startsWith('[by:') ||
            line.startsWith('[hash:') || line.startsWith('[sign:') || line.startsWith('[qq:') ||
            line.startsWith('[total:') || line.startsWith('[offset:') || line.startsWith('[language:') ||
            line.startsWith('[kana:') || line.startsWith('[pr:') || line.startsWith('[ver:')) {
            continue;
        }

        // KRC 优先
        const krc = krcRe.exec(line);
        if (krc) {
            const time = Number(krc[1]);
            const dur = Number(krc[2]);
            const body = line.replace(krcRe, '');

            // 逐字时间轴（相对行首 → 绝对毫秒）
            const words = [];
            wordRe.lastIndex = 0;
            let wm;
            while ((wm = wordRe.exec(body))) {
                const t = time + Number(wm[1]);
                const d = Number(wm[2]);
                const text = wm[4];
                if (text) words.push({ t, d, text });
            }

            const text = body.replace(/<[\d.,]+>/g, '').trim();
            if (text) lines.push({ time, dur, text, words });
            continue;
        }

        // LRC
        lrcRe.lastIndex = 0;
        const stamps = [];
        let m;
        while ((m = lrcRe.exec(line))) {
            const min = Number(m[1]);
            const sec = Number(m[2]);
            const frac = Number((m[3] || '0').padEnd(3, '0'));
            stamps.push(min * 60000 + sec * 1000 + frac);
        }
        if (!stamps.length) continue;
        const text = line.replace(lrcRe, '').replace(/<[\d.,]+>/g, '').trim();
        if (!text) continue;
        stamps.forEach((t) => lines.push({ time: t, text, words: [] }));
    }

    return lines.sort((a, b) => a.time - b.time);
};

export default { fromSearch, fromRecommend, fromRank, normalize, parseLyric };
