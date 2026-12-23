<template>
    <footer class="player" :class="{ 'fs-wide': fullscreen }" :data-hash="player.current?.hash || ''" :data-lyric="player.lyricLines.length">
        <!-- 左：正在播放（点击封面进入全屏） -->
        <div class="p-left">
            <div
                class="cover-wrap"
                :class="{ disabled: !player.current }"
                :title="player.current ? (fullscreen ? '退出全屏' : '进入全屏播放') : '暂无播放'"
                @click="onCoverClick"
            >
                <img v-if="player.current?.cover" :src="player.current.cover" class="cover" alt="" />
                <div v-else class="cover empty">
                    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 18V6.5l9-2v11.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="6.6" cy="18" r="2.4" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="15.6" cy="16" r="2.4" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                </div>
                <div class="cover-mask">
                    <svg v-if="!fullscreen" viewBox="0 0 24 24" width="15" height="15"><path d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="15" height="15"><path d="M9 4v5H4M15 20v-5h5M15 4v5h5M9 20v-5H4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </div>
            </div>

            <div class="p-meta">
                <div class="p-name ellipsis">{{ player.current?.name || '未在播放' }}</div>
                <div class="p-artist ellipsis">{{ player.current?.author || '选择一首歌开始' }}</div>
            </div>

        </div>

        <!-- 中：播放控制 + 进度 -->
        <div class="p-center">
            <div class="controls">
                <button class="ctrl" :class="{ on: player.mode !== 'loop' }" @click="cycleMode" :title="modeLabel">
                    <svg v-if="player.mode === 'loop'" viewBox="0 0 24 24" width="17" height="17"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 20v-4h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <svg v-else-if="player.mode === 'single'" viewBox="0 0 24 24" width="17" height="17"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text x="12" y="16" font-size="8" text-anchor="middle" fill="currentColor" font-weight="700">1</text></svg>
                    <!-- 随机播放图标：取飞牛音乐播放器的同款 SVG -->
                    <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                        <path fill-rule="evenodd" clip-rule="evenodd" d="M12.373 17.652c.33-.443.956-.536 1.4-.207.375.279.83.43 1.297.43h1.356c.028 0 .057.003.085.005h4.684a.4.4 0 01.217.735l-5.146 3.328a.626.626 0 01-.965-.525v-1.543h-.23c-.897 0-1.77-.29-2.49-.824a1 1 0 01-.208-1.399zm2.928-15.074c0-.495.549-.794.965-.525l5.146 3.328a.4.4 0 01-.217.735H19.06c-.044.006-.089.01-.134.01H18.3A5.875 5.875 0 0012.427 12c0 .028-.003.056-.005.083a7.872 7.872 0 01-7.871 7.792H3.8a1 1 0 010-2h.75a5.875 5.875 0 000-11.749H3.8a1 1 0 010-2h.75a7.87 7.87 0 016.875 4.036A7.902 7.902 0 0115.3 4.72v-2.14z"/>
                    </svg>
                </button>

                <button class="ctrl" @click="player.prev()" title="上一首">
                    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M18 6v12L8.5 12z" fill="currentColor"/><rect x="5" y="6" width="2" height="12" rx="1" fill="currentColor"/></svg>
                </button>

                <button class="play-btn" :class="{ loading: player.loading }" @click="player.toggle()" :title="player.playing ? '暂停' : '播放'">
                    <svg v-if="player.playing" viewBox="0 0 24 24" width="20" height="20"><rect x="7.5" y="6" width="3.4" height="12" rx="1.4" fill="currentColor"/><rect x="13.1" y="6" width="3.4" height="12" rx="1.4" fill="currentColor"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="20" height="20"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                </button>

                <button class="ctrl" @click="player.next()" title="下一首">
                    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6v12l9.5-6z" fill="currentColor"/><rect x="17" y="6" width="2" height="12" rx="1" fill="currentColor"/></svg>
                </button>

                <!-- 添加我的喜欢：紧跟下一首 -->
                <button class="like-btn hit-32" :class="{ liked: isLiked }" :disabled="!player.current" @click="toggleLike" :title="isLiked ? '取消喜欢' : '添加我喜欢'">
                    <svg viewBox="0 0 24 24" width="17" height="17">
                        <path d="M12 20.3l-1.4-1.3C5.6 14.6 3 12.2 3 8.9 3 6.3 5.1 4.2 7.7 4.2c1.5 0 2.9.7 3.8 1.8l.5.6.5-.6c.9-1.1 2.3-1.8 3.8-1.8 2.6 0 4.7 2.1 4.7 4.7 0 3.3-2.6 5.7-7.6 10.1z"
                            :fill="isLiked ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
                    </svg>
                </button>

                <!-- 歌词：文字入口，位于喜欢后面 -->
                <button
                    class="lyric-btn"
                    :class="{ dl: desktopLyricOn }"
                    :disabled="!player.current"
                    @click="toggleDesktopLyric"
                    :title="desktopLyricOn ? '关闭桌面歌词' : '开启桌面歌词'"
                >
                    歌词
                </button>

                <button class="ctrl" @click="toggleQueue" title="播放队列">
                    <svg viewBox="0 0 24 24" width="17" height="17"><path d="M4 7h11M4 12h11M4 17h7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M18 9v7.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="16.2" cy="17.4" r="1.9" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                </button>
            </div>

            <div class="progress-row">
                <span class="t">{{ msToTime(player.currentTime) }}</span>
                <div class="bar" ref="barRef" @mousedown="startDrag" @click="seekTo">
                    <div class="bar-bg"></div>
                    <div class="bar-fill" :style="{ width: pct + '%' }"></div>
                    <div class="bar-dot" :style="{ left: pct + '%' }"></div>
                </div>
                <span class="t">{{ msToTime(player.duration) }}</span>
            </div>
        </div>

        <!-- 右：音质（展开选择）+ 音量 -->
        <div class="p-right">
            <QualityMenu />

            <button class="ctrl" @click="player.toggleMute()" :title="player.muted ? '取消静音' : '静音'">
                <svg v-if="player.muted || player.volume === 0" viewBox="0 0 24 24" width="17" height="17"><path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                <svg v-else viewBox="0 0 24 24" width="17" height="17"><path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
            </button>

            <div class="vol" @mousedown="startVol">
                <div class="vol-bg"></div>
                <div class="vol-fill" :style="{ width: (player.muted ? 0 : player.volume * 100) + '%' }"></div>
            </div>

        </div>

    </footer>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue';
import { usePlayerStore } from '@/stores/player';
import { usePlaylistStore } from '@/stores/playlist';
import { msToTime } from '@/utils/api';
import { requireLogin } from '@/utils/requireLogin';
import QualityMenu from './QualityMenu.vue';

const props = defineProps({ fullscreen: { type: Boolean, default: false } });
const emit = defineEmits(['fullscreen']);

const player = usePlayerStore();
const playlistStore = usePlaylistStore();

const barRef = ref(null);
const desktopLyricOn = ref(false);
const dragging = ref(false);
const dragPct = ref(0);

// 没有播放歌曲时不允许进入全屏
const onCoverClick = () => {
    if (!player.current) return;
    emit('fullscreen');   // 由父级在全屏/退出之间切换
};

const pct = computed(() => {
    if (dragging.value) return dragPct.value;
    return player.duration ? Math.min(100, (player.currentTime / player.duration) * 100) : 0;
});

const modeLabel = computed(() => ({ loop: '列表循环', single: '单曲循环', shuffle: '随机播放' }[player.mode]));

const isLiked = computed(() => playlistStore.isSongLiked(player.current));

const toggleLike = async () => {
    const song = player.current;
    if (!song) return;
    if (!requireLogin('登录后才能收藏和取消喜欢')) return;
    const wasLiked = isLiked.value;
    const r = wasLiked ? await playlistStore.removeLike(song) : await playlistStore.addLike(song);
    const ok = r.ok !== false;
    // 通知侧栏/我的喜欢页刷新（仅作广播，不覆盖本地红心状态）
    window.dispatchEvent(new CustomEvent('cool:like-changed', { detail: { liked: !wasLiked, ok } }));
    window.dispatchEvent(new CustomEvent('cool:vip-result', {
        detail: {
            ok,
            kind: ok ? 'ok' : 'warn',
            title: ok ? (wasLiked ? '已取消喜欢' : '已添加到我喜欢') : '喜欢操作失败',
            message: ok ? (song.name || '') : (r.message || '请稍后重试'),
            already: false
        }
    }));
};

const cycleMode = () => {
    const order = ['loop', 'single', 'shuffle'];
    player.setMode(order[(order.indexOf(player.mode) + 1) % order.length]);
};

const toggleQueue = () => window.dispatchEvent(new CustomEvent('cool:toggle-queue'));

onMounted(async () => {
    window.addEventListener('cool:desktop-lyric-state', onLyricState);
    desktopLyricOn.value = await window.cool?.lyric.isOpen() ?? false;
});

onUnmounted(() => {
    window.removeEventListener('cool:desktop-lyric-state', onLyricState);
});

// 桌面歌词：右键「歌词」按钮切换
const toggleDesktopLyric = () => {
    window.dispatchEvent(new CustomEvent('cool:desktop-lyric'));
};

const onLyricState = (e) => { desktopLyricOn.value = !!e.detail; };

// 歌词浮层的显示/收起（播放栏「歌词」文字按钮）
const pctFromEvent = (e) => {
    const rect = barRef.value.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
};

const startDrag = (e) => {
    if (!player.duration) return;
    dragging.value = true;
    dragPct.value = pctFromEvent(e) * 100;
    const move = (ev) => { dragPct.value = pctFromEvent(ev) * 100; };
    const up = (ev) => {
        dragging.value = false;
        player.seek(pctFromEvent(ev) * player.duration);
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
};

const seekTo = (e) => {
    if (!player.duration) return;
    player.seek(pctFromEvent(e) * player.duration);
};

const startVol = (e) => {
    const el = e.currentTarget;
    const calc = (ev) => {
        const rect = el.getBoundingClientRect();
        return Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    };
    player.setVolume(calc(e));
    const move = (ev) => player.setVolume(calc(ev));
    const up = () => {
        window.cool?.store.set('volume', player.volume);
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
};
</script>

<style scoped>
.player {
    position: relative;
    width: 100%;
    max-width: 1040px;
    height: var(--cm-player-h);
    display: grid;
    grid-template-columns: minmax(210px, 1fr) minmax(320px, 1.4fr) minmax(220px, 1fr);
    align-items: center;
    gap: 16px;
    padding: 0 20px;
    background: var(--cm-player-bg-raw);
    border: 1px solid var(--cm-side-border);
    border-radius: 44px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.26);
    transition: background 0.25s, border-color 0.25s;
    z-index: 120;
}

/*
   全屏模式：播放控制条铺满整个窗口宽度，
   进度条与功能键展开到播放器全宽
*/
.player.fs-wide {
    /* 全屏时音乐功能区背景透明，直接压在全屏海报上 */
    max-width: none;
    height: 88px;
    background: transparent;
    border: none;
    border-radius: 0;
    box-shadow: none;
    backdrop-filter: none;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
    grid-template-columns: minmax(260px, 0.9fr) minmax(520px, 2.6fr) minmax(220px, 0.9fr);
    gap: 28px;
    padding: 0 32px;
}
.player.fs-wide .p-name {
    color: #fff !important;
}
.player.fs-wide .p-artist {
    color: rgba(255, 255, 255, 0.6) !important;
}
.player.fs-wide .t {
    color: rgba(255, 255, 255, 0.6) !important;
}
.player.fs-wide .quality-btn {
    color: #ffb0c0;
    border-color: rgba(255, 176, 192, 0.5);
}
.player.fs-wide .like-btn {
    color: rgba(255, 255, 255, 0.72);
}
.player.fs-wide .like-btn.liked {
    color: #ff8aa0;
}
.player.fs-wide .lyric-btn {
    color: rgba(255, 255, 255, 0.78);
    border-color: rgba(255, 255, 255, 0.28);
}
.player.fs-wide .lyric-btn:hover:not(:disabled) {
    color: #fff;
    background: rgba(255, 255, 255, 0.12);
}
.player.fs-wide .lyric-btn.on {
    color: #ffb0c0;
    border-color: rgba(255, 176, 192, 0.5);
    background: rgba(255, 176, 192, 0.12);
}
.player.fs-wide .ctrl {
    color: rgba(255, 255, 255, 0.72);
}
.player.fs-wide .ctrl:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.1);
}
.player.fs-wide .ctrl.on {
    color: var(--cm-accent-text);
}
.player.fs-wide .t {
    color: rgba(255, 255, 255, 0.45);
}
.player.fs-wide .bar-bg {
    background: rgba(255, 255, 255, 0.16);
}
.player.fs-wide .vol-bg {
    background: rgba(255, 255, 255, 0.16);
}
.player.fs-wide .vol-fill {
    background: rgba(255, 255, 255, 0.7);
}
.player.fs-wide .progress-row {
    gap: 14px;
}
.player.fs-wide .controls {
    gap: 12px;
}
.player.fs-wide .like-btn {
    color: rgba(255, 255, 255, 0.7);
}

/* 左侧 */
.p-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}
.cover-wrap {
    position: relative;
    width: 42px;
    height: 42px;
    border-radius: 10px;
    overflow: hidden;
    flex: 0 0 42px;
    cursor: pointer;
    background: var(--cm-bg-active);
}
.cover {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}
.cover.empty {
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
}
.cover-mask {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.5);
    color: #fff;
    opacity: 0;
    transition: opacity 0.15s;
}
.cover-wrap:hover .cover-mask {
    opacity: 1;
}
.cover-wrap.disabled {
    cursor: default;
    opacity: 0.55;
}
.cover-wrap.disabled .cover-mask {
    display: none;
}
.p-meta {
    min-width: 0;
    flex: 1;
}
.p-name {
    font-size: 15px;
    font-weight: 600;
    margin-bottom: 3px;
    color: var(--cm-text);
    letter-spacing: -0.1px;
}
.p-artist {
    font-size: 11px;
    color: var(--cm-text-3);
}

.like-btn {
    flex: 0 0 auto;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    transition: color 0.15s, background 0.15s, transform 0.12s;
}
.like-btn:hover:not(:disabled) {
    background: var(--cm-bg-hover);
    color: var(--cm-accent);
    transform: scale(1.08);
}
.like-btn.liked {
    color: var(--cm-accent);
}
.like-btn:disabled {
    opacity: 0.4;
    cursor: default;
}

/* 歌词按钮（文字） */
.lyric-btn {
    height: 24px;
    padding: 0 9px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 500;
    color: var(--cm-text-2);
    border: 1px solid var(--cm-line);
    transition: color 0.15s, border-color 0.15s, background 0.15s;
}
.lyric-btn:hover:not(:disabled) {
    color: var(--cm-text);
    background: var(--cm-bg-hover);
    border-color: transparent;
}
.lyric-btn.on {
    color: var(--cm-accent-text);
    border-color: var(--cm-green-line);
    background: var(--cm-green-soft);
}
.lyric-btn.dl {
    color: #d99a1e;
    border-color: rgba(217, 154, 30, 0.4);
    background: rgba(217, 154, 30, 0.1);
}
.lyric-btn:disabled {
    opacity: 0.4;
    cursor: default;
}

/* 中间 */
.p-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
}
.controls {
    display: flex;
    align-items: center;
    gap: 10px;
}
.ctrl {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-2);
    transition: color 0.15s, background 0.15s;
}
.ctrl:hover {
    color: var(--cm-text);
    background: var(--cm-bg-hover);
}
.ctrl.on {
    color: var(--cm-accent-text);
}

.play-btn {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    box-shadow: 0 8px 20px rgba(249, 61, 99, 0.32);
    transition: transform 0.14s, background 0.15s, box-shadow 0.18s;
}
.play-btn:hover {
    background: var(--cm-green-hover);
    transform: scale(1.05);
}
.play-btn.loading {
    animation: pulse 0.9s ease-in-out infinite;
}
@keyframes pulse {
    50% { opacity: 0.6; }
}

.progress-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
}
.t {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
    flex: 0 0 auto;
}
.bar {
    position: relative;
    flex: 1;
    height: 14px;
    display: flex;
    align-items: center;
    cursor: pointer;
}
.bar-bg {
    position: absolute;
    left: 0;
    right: 0;
    height: 4px;
    border-radius: 2px;
    background: var(--cm-bg-active);
}
.bar-fill {
    position: absolute;
    left: 0;
    height: 4px;
    border-radius: 2px;
    background: var(--cm-green);
}
.bar-dot {
    position: absolute;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #fff;
    border: 2px solid var(--cm-green);
    transform: translateX(-50%);
    opacity: 0;
    transition: opacity 0.15s;
}
.bar:hover .bar-dot {
    opacity: 1;
}

/* 右侧 */
.p-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
}
.vol {
    position: relative;
    width: 74px;
    height: 14px;
    display: flex;
    align-items: center;
    cursor: pointer;
}
.vol-bg {
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    border-radius: 2px;
    background: #e6e8eb;
}
.vol-fill {
    position: absolute;
    left: 0;
    height: 3px;
    border-radius: 2px;
    background: var(--cm-text-2);
}
.lyric-head button {
    color: var(--cm-text-3);
}
</style>
