<template>
    <div class="cloud">
        <div class="cl-header">
            <h1 class="cl-title">云盘</h1>
            <p class="cl-meta">{{ metaText }}</p>
        </div>

        <!-- 容量条 -->
        <div class="cl-storage" v-if="loggedIn">
            <div class="cs-bar">
                <div class="cs-fill" :style="{ width: usedPct + '%' }"></div>
            </div>
            <div class="cs-text">
                <span>已用 {{ usedText }}</span>
                <span>共 {{ maxText }}</span>
            </div>
        </div>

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
            <span>云盘歌曲需要在酷狗客户端上传，这里只能播放和删除</span>
        </div>

        <div v-else class="cl-list">
            <div class="cl-head">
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
                <span class="col-idx">{{ (page - 1) * pageSize + i + 1 }}</span>
                <span class="col-title">
                    <span class="ellipsis">{{ song.name }}</span>
                </span>
                <span class="col-size">{{ song.sizeText }}</span>
                <span class="col-act">
                    <button class="row-btn" @click.stop="play(song, i)" title="播放">
                        <svg viewBox="0 0 24 24" width="13" height="13"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    </button>
                    <button class="row-btn danger" @click.stop="remove(song)" title="删除">
                        <svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                    </button>
                </span>
            </div>

            <Pagination v-model="page" :total="total" :page-size="pageSize" @change="load" />
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import api from '@/utils/api';
import { useAuthStore } from '@/stores/auth';
import { usePlayerStore } from '@/stores/player';
import Pagination from '@/components/Pagination.vue';

const auth = useAuthStore();
const player = usePlayerStore();

const items = ref([]);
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

const openLogin = () => window.dispatchEvent(new CustomEvent('cool:open-login'));

const load = async () => {
    if (!loggedIn.value) return;
    loading.value = true;
    try {
        const res = await api.userCloud(page.value, pageSize.value);
        const d = res?.data || {};
        total.value = Number(d.list_count || 0);
        maxSize.value = Number(d.max_size || 0);
        usedSize.value = Number(d.used_size || 0);

        items.value = (d.list || []).map((f) => ({
            hash: (f.hash || '').toUpperCase(),
            name: f.filename || f.name || f.hash || '未知文件',
            fileid: f.id || f.fileid,
            size: Number(f.filesize || 0),
            sizeText: fmtSize(Number(f.filesize || 0)),
            timelen: Number(f.timelen || 0),
            album: f.album_id || ''
        }));
    } catch {
        items.value = [];
    } finally {
        loading.value = false;
    }
};

const play = async (song, i) => {
    if (!song.hash) return;
    try {
        const res = await api.cloudUrl(song.hash, song.name);
        const url = res?.data?.url || res?.url;
        if (!url) {
            window.dispatchEvent(new CustomEvent('cool:vip-result', {
                detail: { ok: false, message: '该云盘文件暂时无法获取播放地址' }
            }));
            return;
        }
        const list = items.value.map((f) => ({
            hash: f.hash,
            name: f.name,
            author: '云盘',
            cover: '',
            duration: f.timelen
        }));
        player.setEndless(null);
        player.setQueueSource('');
        player.queue = list;
        player.index = i;
        // 直接播放已解析的地址
        const audio = player.ensureAudio();
        audio.src = `http://127.0.0.1:6521/__proxy?url=${encodeURIComponent(url)}`;
        await audio.play();
        player.playing = true;
    } catch {
        /* 静默 */
    }
};

const remove = async (song) => {
    if (!song.fileid) return;
    try {
        await api.cloudDel(song.fileid);
        await load();
    } catch {
        /* 静默 */
    }
};

watch(() => auth.isLogin, (v) => { if (v) load(); });

onMounted(load);
</script>

<style scoped>
.cloud {
    padding-top: 16px;
    max-width: 1000px;
}
.cl-header {
    margin-bottom: 16px;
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

.cl-storage {
    margin-bottom: 20px;
    padding: 14px 18px;
    border-radius: var(--cm-radius-lg);
    background: #fff;
    box-shadow: var(--cm-shadow);
}
.cs-bar {
    height: 6px;
    border-radius: 3px;
    background: var(--cm-bg-active);
    overflow: hidden;
}
.cs-fill {
    height: 100%;
    border-radius: 3px;
    background: linear-gradient(90deg, var(--cm-accent-hover), var(--cm-accent));
    transition: width 0.3s;
}
.cs-text {
    display: flex;
    justify-content: space-between;
    margin-top: 8px;
    font-size: var(--type-subhead);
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
    grid-template-columns: 44px minmax(0, 1fr) 90px 80px;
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
    min-width: 0;
    font-size: var(--type-body);
    color: var(--cm-text);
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

[data-theme='dark'] .cl-storage {
    background: var(--cm-bg-card);
}
[data-theme='dark'] .sk-row {
    background: linear-gradient(100deg, #1f2329, #262b32, #1f2329);
    background-size: 200% 100%;
}
</style>
