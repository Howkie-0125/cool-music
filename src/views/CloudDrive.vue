<template>
    <div class="cloud">
        <div class="cl-header">
            <div class="cl-header-text">
                <div class="cl-title-row">
                    <h1 class="cl-title">云盘</h1>
                    <span v-if="loggedIn" class="cl-usage" :title="`已用 ${usedText} / 共 ${maxText}`">
                        <span class="cu-usage-bar"><span class="cu-usage-fill" :style="{ width: usedPct + '%' }"></span></span>
                        <span class="cu-usage-text">{{ usedText }} / {{ maxText }}</span>
                    </span>
                </div>
                <p class="cl-meta">{{ metaText }}</p>
            </div>
            <div v-if="loggedIn" class="cl-actions">
                <button class="cl-act-btn" :disabled="!items.length || playingAll" @click="playAll">
                    <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    {{ playingAll ? '加载中…' : '播放全部' }}
                </button>
                <button
                    class="cl-act-btn danger"
                    :disabled="!selected.length || removing"
                    @click="askRemoveSelected"
                >
                    <svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    批量删除{{ selected.length ? ` (${selected.length})` : '' }}
                </button>
                <button
                    class="cl-upload-btn"
                    :disabled="uploading"
                    @click="pickFiles"
                >
                    <svg viewBox="0 0 24 24" width="15" height="15">
                        <path d="M12 16V5m0 0l-4 4m4-4l4 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M5 19h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
                    </svg>
                    {{ uploading ? '上传中…' : '上传音乐' }}
                </button>
            </div>
            <input
                ref="fileInput"
                class="cl-file-input"
                type="file"
                multiple
                accept=".mp3,.flac,.m4a,.wav,.ape,.ogg,.aac,audio/*"
                @change="onPick"
            />
        </div>

        <!-- 上传队列 -->
        <section v-if="uploads.length" class="cl-uploads">
            <div class="cu-head">
                <span>上传任务</span>
                <button v-if="!uploading" class="cu-clear" @click="uploads = []">清除记录</button>
            </div>
            <div v-for="u in uploads" :key="u.id" class="cu-row" :class="u.status">
                <span class="cu-name ellipsis" :title="u.name">{{ u.name }}</span>
                <span class="cu-size">{{ fmtSize(u.size) }}</span>
                <span class="cu-state">
                    {{ u.status === 'wait' ? '等待上传' : u.status === 'uploading' ? `上传中 ${Math.round(u.pct * 100)}%` : u.status === 'done' ? '上传成功' : `失败：${u.error || '未知错误'}` }}
                </span>
                <div v-if="u.status === 'uploading'" class="cu-bar">
                    <div class="cu-fill" :style="{ width: Math.round(u.pct * 100) + '%' }"></div>
                </div>
            </div>
        </section>

        <div v-if="!loggedIn" class="cl-hint">
            <p>登录后查看云盘中的歌曲</p>
            <button class="cl-btn" @click="openLogin">立即登录</button>
        </div>

        <div v-else-if="loading" class="loading-rows">
            <div v-for="n in 6" :key="n" class="sk-row"></div>
        </div>

        <div v-else-if="!items.length" class="cl-empty">
            <svg viewBox="0 0 24 24" width="34" height="34">
                <path d="M6.5 18.5a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.6-1.56A4.2 4.2 0 0 1 18 18.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
            <p>云盘还是空的</p>
            <span>点击右上角「上传音乐」把本地歌曲传到云盘</span>
        </div>

        <div v-else class="cl-list">
            <div class="cl-head">
                <button
                    class="sel-box hit-32"
                    :class="{ on: allSelected, partial: someSelected && !allSelected }"
                    title="全选"
                    @click="toggleSelectAll"
                >
                    <svg v-if="allSelected" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <span v-else-if="someSelected" class="sel-dash"></span>
                </button>
                <span class="col-idx">#</span>
                <span class="col-title">歌曲</span>
                <span class="col-size">大小</span>
                <span class="col-act"></span>
            </div>
            <div
                v-for="(song, i) in items"
                :key="song.hash || i"
                class="cl-row"
                :class="{ playing: player.current?.hash === song.hash }"
                @dblclick="play(song, i)"
            >
                <button
                    class="sel-box hit-32"
                    :class="{ on: isSelected(song) }"
                    :title="isSelected(song) ? '取消选择' : '选择'"
                    @click.stop="toggleSelect(song)"
                >
                    <svg v-if="isSelected(song)" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <span class="col-idx">{{ (page - 1) * pageSize + i + 1 }}</span>
                <span class="col-title">
                    <span class="ellipsis">{{ song.name }}</span>
                </span>
                <span class="col-size">{{ song.sizeText }}</span>
                <span class="col-act">
                    <button class="row-btn" @click.stop="play(song, i)" title="播放">
                        <svg viewBox="0 0 24 24" width="13" height="13"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    </button>
                    <button class="row-btn danger" @click.stop="askRemove(song)" title="删除">
                        <svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                    </button>
                </span>
            </div>

            <Pagination v-model="page" :total="total" :page-size="pageSize" @change="load" />
        </div>

        <!-- 删除确认 -->
        <teleport to="body">
            <transition name="del-modal">
                <div v-if="confirm.show" class="del-modal" @click.self="cancelRemove">
                    <div class="del-box">
                        <div class="del-icon">
                            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 8v5M12 16.5h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M10.3 3.8L2.9 17a2 2 0 001.7 3h14.8a2 2 0 001.7-3L13.7 3.8a2 2 0 00-3.4 0z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
                        </div>
                        <h3 class="del-title">{{ confirm.title }}</h3>
                        <p class="del-desc">{{ confirm.desc }}</p>
                        <div class="del-actions">
                            <button class="del-btn" :disabled="removing" @click="cancelRemove">取消</button>
                            <button class="del-btn danger" :disabled="removing" @click="confirmRemove">
                                {{ removing ? '删除中…' : '确认删除' }}
                            </button>
                        </div>
                    </div>
                </div>
            </transition>
        </teleport>
    </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import api from '@/utils/api';
import { cleanCloudText, parseCloudName, enrichCloudSong } from '@/utils/cloud';
import { useAuthStore } from '@/stores/auth';
import { usePlayerStore } from '@/stores/player';
import Pagination from '@/components/Pagination.vue';

const auth = useAuthStore();
const player = usePlayerStore();

const items = ref([]);
const selected = ref([]);
const playingAll = ref(false);
const removing = ref(false);
const confirm = ref({ show: false, title: '', desc: '', songs: [] });
const fileInput = ref(null);
const uploads = ref([]);
const uploading = ref(false);
let uploadSeq = 0;
const loading = ref(false);
const page = ref(1);
const pageSize = ref(50);
const total = ref(0);
const maxSize = ref(0);
const usedSize = ref(0);

const loggedIn = computed(() => auth.isLogin);

const fmtSize = (bytes) => {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let n = bytes, i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
};

const maxText = computed(() => fmtSize(maxSize.value));
const usedText = computed(() => fmtSize(usedSize.value));
const usedPct = computed(() => (maxSize.value ? Math.min(100, (usedSize.value / maxSize.value) * 100) : 0));
const metaText = computed(() => (loggedIn.value ? `${total.value} 个文件` : '登录后可查看'));
const allSelected = computed(() => items.value.length > 0 && items.value.every((s) => selected.value.includes(s.hash)));
const someSelected = computed(() => selected.value.length > 0);
const isSelected = (song) => selected.value.includes(song.hash);
const toggleSelect = (song) => {
    const h = song.hash;
    selected.value = selected.value.includes(h)
        ? selected.value.filter((x) => x !== h)
        : [...selected.value, h];
};
const toggleSelectAll = () => {
    selected.value = allSelected.value ? [] : items.value.map((s) => s.hash);
};

const openLogin = () => window.dispatchEvent(new CustomEvent('cool:open-login'));

const AUDIO_EXT = ['mp3', 'flac', 'm4a', 'wav', 'ape', 'ogg', 'aac', 'opus'];
const MAX_UPLOAD_SIZE = 300 * 1024 * 1024;

const extOf = (name) => {
    const m = /\.([^.]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
};

// 从「歌手 - 歌名.mp3」里提取歌手名，提取不到返回空
const artistOf = (name) => {
    const base = String(name || '').replace(/\.[^.]+$/, '');
    const idx = base.indexOf(' - ');
    return idx > 0 ? base.slice(0, idx).trim() : '';
};

const pickFiles = () => {
    if (!loggedIn.value) return openLogin();
    fileInput.value?.click();
};

const onPick = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const tasks = [];
    for (const f of files) {
        const ext = extOf(f.name);
        const id = ++uploadSeq;
        if (!AUDIO_EXT.includes(ext)) {
            tasks.push({ id, file: f, name: f.name, size: f.size, pct: 0, status: 'error', error: `不支持的文件类型（${ext || '未知'}）` });
        } else if (f.size > MAX_UPLOAD_SIZE) {
            tasks.push({ id, file: f, name: f.name, size: f.size, pct: 0, status: 'error', error: '文件超过 300MB 限制' });
        } else {
            tasks.push({ id, file: f, name: f.name, size: f.size, pct: 0, status: 'wait', error: '' });
        }
    }
    uploads.value = [...tasks, ...uploads.value].slice(0, 50);
    runUploads();
};

const runUploads = async () => {
    if (uploading.value) return;
    uploading.value = true;
    try {
        for (const u of uploads.value) {
            if (u.status !== 'wait') continue;
            u.status = 'uploading';
            u.pct = 0;
            try {
                const res = await api.cloudUpload(u.file, {
                    name: u.name,
                    author_name: artistOf(u.name) || '本地音乐',
                    extendname: extOf(u.name),
                    auto_match: true,
                    onProgress: (p) => { if (u.status === 'uploading') u.pct = Math.max(0, Math.min(1, p)); }
                });
                if (res?.status === 1 || res?.status === 200) {
                    u.status = 'done';
                    u.pct = 1;
                } else {
                    const msg = typeof res?.error_msg === 'string' ? res.error_msg
                        : typeof res?.msg === 'string' ? res.msg
                        : typeof res?.error === 'string' ? res.error
                        : (res?.message || '上传失败');
                    u.status = 'error';
                    u.error = msg.slice(0, 120);
                }
            } catch (err) {
                u.status = 'error';
                u.error = (err?.message || '上传失败').slice(0, 120);
            }
        }
    } finally {
        uploading.value = false;
        const hasDone = uploads.value.some((u) => u.status === 'done');
        if (hasDone) {
            page.value = 1;
            await load();
        }
    }
};

const load = async () => {
    if (!loggedIn.value) return;
    loading.value = true;
    try {
        const res = await api.userCloud(page.value, pageSize.value);
        const d = res?.data || {};
        total.value = Number(d.list_count || 0);
        maxSize.value = Number(d.max_size || 0);
        usedSize.value = Number(d.used_size || 0);
        selected.value = [];

        items.value = (d.list || []).map((f) => {
            const rawName = f.name || f.filename || f.hash || '未知文件';
            const parsed = parseCloudName(rawName);
            const rawAuthor = cleanCloudText(f.author_name || '');
            const author = (rawAuthor && !/^本地音乐$/.test(rawAuthor))
                ? rawAuthor
                : (parsed.author || '未知歌手');
            const fileid = f.kv_id ?? f.id ?? f.fileid;
            const size = Number(f.size ?? f.filesize ?? 0);
            return {
                hash: (f.hash || '').toUpperCase(),
                name: parsed.title || rawName,
                rawName,
                cloudName: rawName,
                author,
                fileid,
                size,
                sizeText: fmtSize(size),
                timelen: Number(f.timelen || 0),
                album: f.album_id || '',
                cover: '',
                stdHash: '',
                altHashes: [],
                albumAudioId: '',
                cloud: true
            };
        });
    } catch {
        items.value = [];
    } finally {
        loading.value = false;
    }
};

const play = async (song, i) => {
    if (!song.hash) return;
    try {
        // 先用曲库搜索补齐封面与曲库标准 hash，歌词与海报才有来源
        await enrichCloudSong(song);
        const list = items.value.map(toQueueSong);
        player.setEndless(null);
        player.setQueueSource('');
        await player.playSong(list[i], list);
    } catch {
        /* 静默 */
    }
};

const toQueueSong = (f) => ({
    hash: f.hash,
    name: f.name,
    author: f.author || '云盘',
    cover: f.cover || '',
    duration: f.timelen,
    cloud: true,
    cloudName: f.cloudName || f.rawName || f.name,
    stdHash: f.stdHash || '',
    altHashes: Array.isArray(f.altHashes) ? f.altHashes : [],
    albumId: f.album || '',
    albumName: f.albumName || '',
    albumAudioId: f.albumAudioId || ''
});

const playAll = async () => {
    if (!items.value.length || playingAll.value) return;
    playingAll.value = true;
    try {
        await Promise.all(items.value.map((f) => enrichCloudSong(f)));
        const list = items.value.map(toQueueSong);
        player.setEndless(null);
        player.setQueueSource('');
        await player.playSong(list[0], list);
    } finally {
        playingAll.value = false;
    }
};

const askRemove = (song) => {
    if (!song.fileid) return;
    confirm.value = {
        show: true,
        title: '删除歌曲',
        desc: `确定要从云盘删除「${song.name}」吗？此操作不可恢复。`,
        songs: [song]
    };
};

const askRemoveSelected = () => {
    const songs = items.value.filter((s) => selected.value.includes(s.hash));
    if (!songs.length) return;
    confirm.value = {
        show: true,
        title: '批量删除',
        desc: `确定要从云盘删除选中的 ${songs.length} 首歌曲吗？此操作不可恢复。`,
        songs
    };
};

const cancelRemove = () => {
    if (removing.value) return;
    confirm.value = { show: false, title: '', desc: '', songs: [] };
};

const confirmRemove = async () => {
    const songs = confirm.value.songs || [];
    if (!songs.length || removing.value) return;
    const ids = songs.map((s) => s.fileid).filter(Boolean);
    if (!ids.length) return;
    removing.value = true;
    try {
        await api.cloudDel(ids.join(','));
        confirm.value = { show: false, title: '', desc: '', songs: [] };
        await load();
    } catch (e) {
        confirm.value = { ...confirm.value, desc: e?.message || '删除失败，请稍后重试' };
    } finally {
        removing.value = false;
    }
};

watch(() => auth.isLogin, (v) => {
    if (v) load();
    else {
        items.value = [];
        selected.value = [];
    }
});

onMounted(load);
</script>

<style scoped>
.cloud {
    padding-top: 16px;
    max-width: 1000px;
}
.cl-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
    flex-wrap: wrap;
}
.cl-header-text {
    min-width: 0;
}
.cl-title-row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
}
.cl-usage {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    border-radius: var(--cm-radius-pill);
    background: var(--cm-bg-hover);
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    line-height: 1;
}
.cu-usage-bar {
    width: 44px;
    height: 4px;
    border-radius: 2px;
    background: var(--cm-bg-active);
    overflow: hidden;
    flex: 0 0 44px;
}
.cu-usage-fill {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: linear-gradient(90deg, var(--cm-accent-hover), var(--cm-accent));
    transition: width 0.3s;
}
.cu-usage-text {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
.cl-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    flex-wrap: wrap;
}
.cl-act-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 34px;
    padding: 0 13px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 500;
    color: var(--cm-text-2);
    background: var(--cm-bg-hover);
    transition: background 0.15s, color 0.15s;
}
.cl-act-btn:hover:not(:disabled) {
    background: var(--cm-bg-active);
    color: var(--cm-text);
}
.cl-act-btn.danger:hover:not(:disabled) {
    color: #e05454;
    background: rgba(224, 84, 84, 0.12);
}
.cl-act-btn:disabled {
    opacity: 0.45;
    cursor: default;
}
.cl-upload-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 16px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    flex: 0 0 auto;
}
.cl-upload-btn:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.cl-upload-btn:disabled {
    opacity: 0.6;
    cursor: default;
}
.cl-file-input {
    display: none;
}
.cl-uploads {
    margin-bottom: 18px;
    padding: 10px 14px;
    border-radius: var(--cm-radius-lg);
    background: var(--cm-bg-card);
    border: 1px solid var(--cm-line);
}
.cu-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    padding-bottom: 6px;
}
.cu-clear {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}
.cu-clear:hover {
    color: var(--cm-text);
}
.cu-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 70px 130px;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    font-size: var(--type-callout);
    position: relative;
}
.cu-name {
    color: var(--cm-text);
}
.cu-size {
    color: var(--cm-text-3);
    font-size: var(--type-footnote);
    font-variant-numeric: tabular-nums;
}
.cu-state {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    text-align: right;
}
.cu-row.done .cu-state {
    color: var(--cm-accent-text);
}
.cu-row.error .cu-state {
    color: #e05454;
}
.cu-bar {
    grid-column: 1 / -1;
    height: 4px;
    border-radius: 2px;
    background: var(--cm-bg-active);
    overflow: hidden;
}
.cu-fill {
    height: 100%;
    border-radius: 2px;
    background: var(--cm-green);
    transition: width 0.15s;
}
.cl-title {
    margin: 0 0 5px;
    font-size: var(--type-title1);
    font-weight: 700;
    color: var(--cm-text);
}
.cl-meta {
    margin: 0;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}

.cl-hint,
.cl-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 80px 0;
    color: var(--cm-text-3);
}
.cl-hint p,
.cl-empty p {
    margin: 0;
    font-size: var(--type-headline);
    color: var(--cm-text-2);
}
.cl-empty span {
    font-size: var(--type-subhead);
}
.cl-btn {
    height: 32px;
    padding: 0 20px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-body);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
}
.cl-btn:hover {
    background: var(--cm-green-hover);
}

.cl-list {
    display: flex;
    flex-direction: column;
}
.cl-head,
.cl-row {
    display: grid;
    grid-template-columns: 28px 44px minmax(0, 1fr) 90px 80px;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    height: 44px;
    border-radius: var(--cm-radius);
}
.cl-head {
    height: 32px;
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    border-bottom: 1px solid var(--cm-line);
    border-radius: 0;
    margin-bottom: 4px;
}
.cl-row:hover {
    background: var(--cm-bg-hover);
}
.cl-row.playing {
    background: var(--cm-green-soft);
}
.cl-row.playing .col-title {
    color: var(--cm-accent-text);
    font-weight: 600;
}
.col-idx {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
    padding-left: 6px;
}
.col-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    font-size: var(--type-body);
    color: var(--cm-text);
}
.sel-box {
    width: 18px;
    height: 18px;
    flex: 0 0 18px;
    border-radius: 50%;
    border: 1.5px solid var(--cm-line-strong);
    display: grid;
    place-items: center;
    color: transparent;
    background: transparent;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
}
.sel-box:hover {
    border-color: var(--cm-accent);
    color: var(--cm-accent-text);
}
.sel-box.on {
    border-color: var(--cm-green);
    background: var(--cm-green);
    color: var(--cm-accent-fg);
}
.sel-box.partial {
    border-color: var(--cm-green);
    color: var(--cm-green);
}
.sel-dash {
    width: 8px;
    height: 2px;
    border-radius: 1px;
    background: currentColor;
}
.col-size {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
}
.col-act {
    display: flex;
    justify-content: flex-end;
    gap: 4px;
}
.row-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    opacity: 0;
    transition: opacity 0.15s, color 0.15s;
}
.cl-row:hover .row-btn {
    opacity: 1;
}
.row-btn:hover {
    color: var(--cm-accent-text);
    background: var(--cm-bg-active);
}
.row-btn.danger:hover {
    color: #e05454;
}

/* 删除确认弹窗 */
.del-modal {
    position: fixed;
    inset: 0;
    z-index: 330;
    display: grid;
    place-items: center;
    background: rgba(12, 16, 22, 0.42);
    backdrop-filter: blur(3px);
}
.del-box {
    width: 380px;
    max-width: calc(100vw - 48px);
    padding: 24px 24px 18px;
    border-radius: var(--cm-radius-lg);
    background: var(--cm-menu-bg);
    backdrop-filter: blur(28px) saturate(1.4);
    -webkit-backdrop-filter: blur(28px) saturate(1.4);
    border: 1px solid var(--cm-line);
    box-shadow: 0 24px 64px rgba(10, 16, 26, 0.32);
    text-align: center;
    animation: delPop 0.16s ease;
}
@keyframes delPop {
    from { transform: scale(0.96); opacity: 0.6; }
}
.del-icon {
    width: 44px;
    height: 44px;
    margin: 0 auto 12px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: #e05454;
    background: rgba(224, 84, 84, 0.14);
}
.del-title {
    margin: 0 0 6px;
    font-size: var(--type-title3);
    font-weight: 650;
    color: var(--cm-text);
}
.del-desc {
    margin: 0 0 18px;
    font-size: var(--type-callout);
    line-height: 1.6;
    color: var(--cm-text-3);
    word-break: break-word;
}
.del-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
}
.del-btn {
    height: 34px;
    min-width: 96px;
    padding: 0 18px;
    border-radius: var(--cm-radius-pill);
    font-size: var(--type-body);
    font-weight: 500;
    color: var(--cm-text-2);
    background: var(--cm-bg-hover);
    transition: background 0.15s, color 0.15s;
}
.del-btn:hover:not(:disabled) {
    background: var(--cm-bg-active);
    color: var(--cm-text);
}
.del-btn.danger {
    color: #fff;
    background: #e05454;
    font-weight: 600;
}
.del-btn.danger:hover:not(:disabled) {
    background: #cc4444;
    color: #fff;
}
.del-btn:disabled {
    opacity: 0.6;
    cursor: default;
}
.del-modal-enter-active,
.del-modal-leave-active {
    transition: opacity 0.16s ease;
}
.del-modal-enter-from,
.del-modal-leave-to {
    opacity: 0;
}

.loading-rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 10px;
}
.sk-row {
    height: 44px;
    border-radius: var(--cm-radius);
    background: linear-gradient(100deg, #f0f2f4, #f7f8fa, #f0f2f4);
    background-size: 200% 100%;
    animation: shimmer 1.3s infinite;
}
@keyframes shimmer {
    to { background-position: -200% 0; }
}

[data-theme='dark'] .sk-row {
    background: linear-gradient(100deg, #1f2329, #262b32, #1f2329);
    background-size: 200% 100%;
}
</style>
