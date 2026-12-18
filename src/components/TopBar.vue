<template>
    <!-- 顶栏只覆盖右侧内容区（侧栏通顶通底，所以顶栏右侧起） -->
    <header class="topbar">
        <div class="tb-left"></div>

        <div class="tb-center">
            <div class="search-box">
                <svg class="s-icon" viewBox="0 0 24 24" width="15" height="15">
                    <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/>
                    <path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
                <input
                    v-model="keyword"
                    placeholder="搜索音乐、歌手、歌单"
                    @keydown.enter="submit"
                />
                <button v-if="keyword" class="s-clear" @click="keyword = ''">✕</button>
            </div>
        </div>

        <!-- 前进后退移到右侧 -->
        <div class="tb-right">
            <div class="nav-arrows">
                <button class="arrow hit-32" :disabled="!canBack" @click="back" title="后退">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <button class="arrow hit-32" :disabled="!canForward" @click="forward" title="前进">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
            </div>
            <button class="tb-btn settings-btn hit-32" :class="{ active: $route.name === 'settings' }" title="设置" @click="router.push('/settings')">
                <svg viewBox="0 0 24 24" width="17" height="17">
                    <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" fill="none" stroke="currentColor" stroke-width="1.8"/>
                    <path d="M19.1 13.4a7.4 7.4 0 0 0 0-2.8l1.6-1.2-1.8-3.1-1.9.8a7.5 7.5 0 0 0-2.4-1.4L14.3 3h-3.6l-.3 2.7a7.5 7.5 0 0 0-2.4 1.4l-1.9-.8-1.8 3.1 1.6 1.2a7.4 7.4 0 0 0 0 2.8L4.3 14.6l1.8 3.1 1.9-.8a7.5 7.5 0 0 0 2.4 1.4l.3 2.7h3.6l.3-2.7a7.5 7.5 0 0 0 2.4-1.4l1.9.8 1.8-3.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
                </svg>
            </button>
        </div>
    </header>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useNavHistory } from '@/composables/useNavHistory';

const router = useRouter();
const keyword = ref('');
const { canBack, canForward, back, forward } = useNavHistory();

const submit = () => {
    if (!keyword.value.trim()) return;
    router.push({ name: 'search', query: { q: keyword.value.trim() } });
};

</script>

<style scoped>
.topbar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 60;
    height: 76px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 40px;
    background: transparent;
    -webkit-app-region: drag;
}
/* 顶栏毛玻璃背景：底部渐隐，滚动时内容从下面穿透上来，不再与内容区割裂 */
.topbar::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: linear-gradient(to bottom, var(--cm-bg-raw) 0%, transparent 100%);
    backdrop-filter: blur(22px) saturate(1.6);
    -webkit-backdrop-filter: blur(22px) saturate(1.6);
    -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 0%, #000 52%, transparent 100%);
}

.topbar button,
.topbar input,
.tb-center {
    -webkit-app-region: no-drag;
}

.tb-left {
    flex: 0 0 auto;
    min-width: 92px;
}

.tb-center {
    flex: 1;
    display: flex;
    justify-content: center;
    min-width: 0;
}

.search-box {
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(420px, 100%);
    height: 44px;
    padding: 0 18px;
    border-radius: 22px;
    background: var(--cm-search-bg);
    border: 1px solid var(--cm-line);
    color: var(--cm-text-3);
    transition: border-color 0.18s, box-shadow 0.18s, background 0.18s;
}
.search-box:focus-within {
    border-color: var(--cm-green-line);
    box-shadow: 0 0 0 4px var(--cm-green-soft);
}
.search-box input {
    flex: 1;
    font-size: 14px;
    color: var(--cm-text);
}
.search-box input::placeholder {
    color: var(--cm-text-3);
}
.s-clear {
    color: var(--cm-text-3);
    font-size: var(--type-footnote);
    padding: 2px 4px;
    border-radius: 50%;
}
.s-clear:hover {
    color: var(--cm-text);
}

/* 前进后退：右侧 */
.tb-right {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;
    min-width: 150px;
    justify-content: flex-end;
    -webkit-app-region: no-drag;
}

.nav-arrows {
    display: flex;
    gap: 2px;
}

.arrow,
.tb-btn {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-2);
    transition: background 0.15s, color 0.15s;
}
.arrow:hover:not(:disabled),
.tb-btn:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.arrow:disabled {
    color: var(--cm-text-3);
    opacity: 0.35;
    cursor: default;
}
.tb-btn.active {
    color: var(--cm-accent-text);
    background: var(--cm-accent-soft);
}
</style>
