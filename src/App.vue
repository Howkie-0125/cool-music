<template>
    <div class="app-shell" :class="{ 'side-collapsed': sideCollapsed, 'is-fullscreen': fullscreen }">
        <!-- macOS 顶部：为左上角红绿灯预留 28px，同目标站 desktop-window-titlebar-inset -->
        <div class="window-drag-strip" aria-hidden="true"></div>

        <!-- 侧栏通顶通底：占满整个窗口高度 -->
        <SideNav />

        <!-- 右侧一列：顶栏 + 内容 + 播放栏 -->
        <div class="app-right">
            <TopBar />
            <main class="app-main">
                <router-view v-slot="{ Component }">
                    <transition name="fade" mode="out-in">
                        <component :is="Component" />
                    </transition>
                </router-view>
            </main>
            <div class="player-dock" :class="{ 'is-fs': fullscreen }">
                <PlayerBar :fullscreen="fullscreen" @fullscreen="toggleFullscreen" />
            </div>
        </div>

        <!-- 全屏播放：铺满整个窗口（隐藏侧栏与内容区），底部控制条展开为整宽 -->
        <FullScreenPlayer :visible="fullscreen" @close="fullscreen = false" />
        <QueueDrawer v-if="showQueue" @close="showQueue = false" />
        <LoginModal :visible="loginOpen" @close="loginOpen = false" @logged-in="onLoggedIn" />
        <Toast />
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import TopBar from '@/components/TopBar.vue';
import SideNav from '@/components/SideNav.vue';
import PlayerBar from '@/components/PlayerBar.vue';
import FullScreenPlayer from '@/components/FullScreenPlayer.vue';
import QueueDrawer from '@/components/QueueDrawer.vue';
import Toast from '@/components/VipToast.vue';
import LoginModal from '@/components/LoginModal.vue';
import { useAuthStore } from '@/stores/auth';
import { usePlayerStore } from '@/stores/player';
import { useSettingsStore } from '@/stores/settings';
import { setApiBase } from '@/utils/api';
import { initNavHistory } from '@/composables/useNavHistory';

const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const settings = useSettingsStore();

const showQueue = ref(false);
const fullscreen = ref(false);
const desktopLyricOpen = ref(false);
const loginOpen = ref(false);
let offControl = null;
let savePlaybackStop = null;
const savePlayback = () => player.savePlaybackState();
const sideCollapsed = ref(localStorage.getItem('cm.sideCollapsed') === '1');

const toggleFullscreen = () => {
    fullscreen.value = !fullscreen.value;
};

const onKey = (e) => {
    if (e.key === 'Escape' && fullscreen.value) {
        fullscreen.value = false;
        return;
    }
    // 空格播放/暂停（输入框内不拦截）
    if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault();
        player.toggle();
    }
};

const onSideCollapsed = (e) => { sideCollapsed.value = !!e.detail; };
const onToggleQueue = () => { showQueue.value = !showQueue.value; };
const onOpenFullscreen = () => {
    if (!auth.isLogin) return;
    fullscreen.value = true;
};
const openLogin = () => { loginOpen.value = true; };
const onLoggedIn = async () => {
    await auth.refreshVip();
    await auth.refreshVipDetail();
};
let lyricBusy = false;
const onToggleDesktopLyric = async (e) => {
    if (!window.cool) return;
    if (lyricBusy) return;          // 防抖：避免连续触发互相抵消
    lyricBusy = true;
    try {
        // 以主进程真实状态为准，避免渲染层状态漂移导致「开了又关」
        const current = await window.cool.lyric.isOpen();
        // detail 可能是 undefined / '' / true / false，只有布尔值才当作明确意图
        const hasExplicit = typeof e?.detail === 'boolean';
        const want = hasExplicit ? e.detail : !current;
        if (want === current) {
            desktopLyricOpen.value = current;
            syncLyricState(current);
            return;
        }
        desktopLyricOpen.value = await window.cool.lyric.toggle(want);
        syncLyricState(desktopLyricOpen.value);
    } finally {
        setTimeout(() => { lyricBusy = false; }, 900);
    }
};

const syncLyricState = (on) => {
    window.dispatchEvent(new CustomEvent('cool:desktop-lyric-state', { detail: on }));
};
const onSearch = (e) => {
    if (e.detail) router.push({ name: 'search', query: { q: e.detail } });
};

// 当前歌词行索引
const currentLineIndex = computed(() => {
    const lines = player.lyricLines;
    if (!lines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].time <= player.currentTime) idx = i;
        else break;
    }
    return idx;
});

// ===== 系统媒体会话（Windows SMTC / macOS Now Playing）=====
// 键盘上的上一首 / 下一首 / 播放暂停走的就是这条链路；
// 顺带让系统媒体浮层、锁屏控制器能显示歌曲信息并控制播放
const setupMediaSession = () => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action, handler) => {
        try { ms.setActionHandler(action, handler); } catch { /* 部分平台不支持该动作 */ }
    };

    safeSet('play', () => player.toggle());
    safeSet('pause', () => player.pause());
    safeSet('previoustrack', () => player.prev());
    safeSet('nexttrack', () => player.next());
    safeSet('stop', () => player.stop());
    safeSet('seekto', (d) => { if (d?.seekTime != null) player.seek(d.seekTime * 1000); });
};

const updateMediaMetadata = () => {
    if (!('mediaSession' in navigator)) return;
    const song = player.current;
    const ms = navigator.mediaSession;
    try {
        ms.playbackState = player.playing ? 'playing' : 'paused';
    } catch { /* ignore */ }
    if (!song) return;
    try {
        ms.metadata = new MediaMetadata({
            title: song.name || '',
            artist: song.author || '',
            album: song.albumName || '',
            artwork: song.cover
                ? [{ src: song.cover, sizes: '300x300', type: 'image/jpeg' }]
                : []
        });
    } catch { /* ignore */ }
};

watch([() => player.current?.hash, () => player.playing], updateMediaMetadata);

// 同步播放状态到主进程，供托盘右键菜单显示当前歌曲和控制按钮
watch(
    [() => player.current?.name, () => player.playing],
    ([name, playing]) => {
        window.cool?.player?.setState({ name: name || '', playing: !!playing });
    },
    { immediate: true }
);

// 把当前歌词推送到桌面歌词窗（只有打开时才推送，省开销）
// 带上逐字时间轴 + 当前播放位置，歌词窗自己插值渲染 KTV 逐字进度
const pushLyric = () => {
    if (!desktopLyricOpen.value || !window.cool) return;
    const lines = player.lyricLines;
    const i = currentLineIndex.value;
    const cur = i >= 0 ? lines[i] : null;
    // 注意：words 是响应式数组，必须转成纯对象，否则 IPC 结构化克隆会抛
    // "An object could not be cloned"
    const words = (cur?.words || []).map((w) => ({ t: w.t, d: w.d, text: w.text }));
    window.cool.lyric.update({
        current: cur?.text || (i < 0 ? (player.lyricText || '') : ''),
        next: i >= 0 ? (lines[i + 1]?.text || '') : '',
        nextLineTime: i >= 0 ? (lines[i + 1]?.time || 0) : 0,
        words,
        lineTime: cur?.time ?? 0,
        lineDur: cur?.dur ?? 0,
        position: player.currentTime || 0,
        playing: player.playing,
        name: player.current?.name || '',
        artist: player.current?.author || ''
    });
};

watch([currentLineIndex, () => player.playing, () => player.current?.hash, desktopLyricOpen], pushLyric);

// 桌面歌词开/关状态可能来自多处（播放栏按钮、托盘、歌词窗自身关闭），
// 轮询主进程真实状态兜底，避免状态漂移导致歌词不推送
let lyricStateTimer = null;

// 逐字进度需要更密的推送：开着桌面歌词时每 200ms 同步一次播放位置
let lyricTimer = null;
watch(desktopLyricOpen, (on) => {
    clearInterval(lyricTimer);
    lyricTimer = null;
    if (!on) return;
    pushLyric();
    lyricTimer = setInterval(pushLyric, 200);
});

onMounted(async () => {
    // 初始化前进/后退历史栈（Electron 下 window.history 不可靠）
    initNavHistory();

    if (window.cool) {
        const info = await window.cool.info();
        setApiBase(info.apiBase);
        document.documentElement.dataset.platform = info.platform;
    }
    settings.initTheme();
    await auth.init();
    const savedVolume = await window.cool?.store.get('volume');
    if (typeof savedVolume === 'number') player.setVolume(savedVolume);
    // 恢复上次的播放模式（随机/单曲/循环）
    await player.initPersistentState();

    // 恢复上次听的歌：队列、当前歌曲与播放进度（上次在播就自动续播）
    player.restorePlaybackState().catch(() => {});

    // 启动页：设置里选了「我的音乐」就直接进
    if (settings.get('startupPage') === 'library' && router.currentRoute.value.name === 'discover') {
        router.replace('/library');
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('cool:side-collapsed', onSideCollapsed);
    window.addEventListener('cool:toggle-queue', onToggleQueue);
    window.addEventListener('cool:open-fullscreen', onOpenFullscreen);
    window.addEventListener('cool:search', onSearch);
    window.addEventListener('cool:desktop-lyric', onToggleDesktopLyric);
    window.addEventListener('cool:open-login', openLogin);

    // 播放状态变化时立即保存（切歌/暂停/播放/队列变化），退出前也落一次盘
    window.addEventListener('beforeunload', savePlayback);
    savePlaybackStop = watch(
        [() => player.current?.hash, () => player.playing, () => player.queueSource, () => player.queue.length],
        () => player.savePlaybackState()
    );

    // 系统媒体键 / 媒体浮层
    setupMediaSession();
    updateMediaMetadata();

    // 桌面歌词：接收歌词窗的控制按钮 / 系统媒体键（上一首、下一首、播放暂停、停止）
    offControl = window.cool?.lyric.onControl((action) => {
        if (action === 'prev') player.prev();
        else if (action === 'next') player.next();
        else if (action === 'toggle') player.toggle();
        else if (action === 'stop') player.stop();
    });

    // 初始状态
    desktopLyricOpen.value = await window.cool?.lyric.isOpen() ?? false;

    // 兜底同步：歌词窗被别处打开/关闭时，这里也能跟上
    lyricStateTimer = setInterval(async () => {
        const open = await window.cool?.lyric.isOpen();
        if (typeof open === 'boolean' && open !== desktopLyricOpen.value) {
            desktopLyricOpen.value = open;
            syncLyricState(open);
        }
    }, 1500);
});

onUnmounted(() => {
    savePlaybackStop?.();
    window.removeEventListener('beforeunload', savePlayback);
    offControl?.();
    clearInterval(lyricTimer);
    clearInterval(lyricStateTimer);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('cool:side-collapsed', onSideCollapsed);
    window.removeEventListener('cool:toggle-queue', onToggleQueue);
    window.removeEventListener('cool:open-fullscreen', onOpenFullscreen);
    window.removeEventListener('cool:search', onSearch);
    window.removeEventListener('cool:desktop-lyric', onToggleDesktopLyric);
    window.removeEventListener('cool:open-login', openLogin);
});
</script>

<style scoped>
.app-shell {
    position: relative;
    display: flex;
    /* 横向：左侧栏通高 + 右侧一列 */
    flex-direction: row;
    height: 100vh;
    padding-top: var(--cm-titlebar-inset);
    overflow: hidden;
    background: var(--cm-layout-bg);
}

/* macOS 红绿灯预留条：仅占顶部 28px，同时是可拖动区域 */
.window-drag-strip {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: var(--cm-titlebar-inset);
    z-index: 5;
    -webkit-app-region: drag;
}

/* 全屏播放：隐藏侧栏，让全屏层铺满整个窗口 */
.app-shell.is-fullscreen .sidenav {
    display: none;
}
.app-shell.is-fullscreen .app-right > .topbar,
.app-shell.is-fullscreen .app-main {
    visibility: hidden;
}

/* 右侧容器：顶栏 + 内容 + 播放栏 */
.app-right {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.app-main {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    background: transparent;
    padding: 76px 40px 112px;
}

/* 播放栏浮在内容之上：底部 16px 的毛玻璃胶囊 */
.player-dock {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 16px;
    z-index: 120;
    display: flex;
    justify-content: center;
    padding: 0 24px;
    pointer-events: none;
}
.player-dock > * {
    pointer-events: auto;
}
/* 全屏模式：胶囊铺满整宽，由 PlayerBar.fs-wide 透明化 */
.player-dock.is-fs {
    bottom: 0;
    padding: 0;
}

</style>
