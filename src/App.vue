<template>
    <div class="app-shell" :class="{ 'side-collapsed': sideCollapsed, 'is-fullscreen': fullscreen }">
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
            <PlayerBar :fullscreen="fullscreen" @fullscreen="toggleFullscreen" />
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

const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const settings = useSettingsStore();

const showQueue = ref(false);
const fullscreen = ref(false);
const desktopLyricOpen = ref(false);
const loginOpen = ref(false);
let offControl = null;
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

// 把当前歌词推送到桌面歌词窗（只有打开时才推送，省开销）
const pushLyric = () => {
    if (!desktopLyricOpen.value || !window.cool) return;
    const lines = player.lyricLines;
    const i = currentLineIndex.value;
    window.cool.lyric.update({
        current: i >= 0 ? lines[i]?.text : (player.lyricText || ''),
        next: i >= 0 ? (lines[i + 1]?.text || '') : '',
        playing: player.playing,
        name: player.current?.name || '',
        artist: player.current?.author || ''
    });
};

watch([currentLineIndex, () => player.playing, () => player.current?.hash, desktopLyricOpen], pushLyric);

onMounted(async () => {
    if (window.cool) {
        const info = await window.cool.info();
        setApiBase(info.apiBase);
        document.documentElement.dataset.platform = info.platform;
    }
    settings.initTheme();
    await auth.init();
    const savedVolume = await window.cool?.store.get('volume');
    if (typeof savedVolume === 'number') player.setVolume(savedVolume);

    // 启动页：设置里选了「我的音乐」就直接进
    if (settings.get('startupPage') === 'library' && router.currentRoute.value.name === 'discover') {
        router.replace('/library');
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('cool:side-collapsed', onSideCollapsed);
    window.addEventListener('cool:toggle-queue', onToggleQueue);
    window.addEventListener('cool:search', onSearch);
    window.addEventListener('cool:desktop-lyric', onToggleDesktopLyric);
    window.addEventListener('cool:open-login', openLogin);

    // 桌面歌词：接收歌词窗的控制按钮
    offControl = window.cool?.lyric.onControl((action) => {
        if (action === 'prev') player.prev();
        else if (action === 'next') player.next();
        else if (action === 'toggle') player.toggle();
    });

    // 初始状态
    desktopLyricOpen.value = await window.cool?.lyric.isOpen() ?? false;
});

onUnmounted(() => {
    offControl?.();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('cool:side-collapsed', onSideCollapsed);
    window.removeEventListener('cool:toggle-queue', onToggleQueue);
    window.removeEventListener('cool:search', onSearch);
    window.removeEventListener('cool:desktop-lyric', onToggleDesktopLyric);
    window.removeEventListener('cool:open-login', openLogin);
});
</script>

<style scoped>
.app-shell {
    display: flex;
    /* 横向：左侧栏通高 + 右侧一列 */
    flex-direction: row;
    height: 100vh;
    overflow: hidden;
    background: var(--cm-bg);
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
    background: var(--cm-bg);
    padding: 0 24px 24px;
}

</style>
