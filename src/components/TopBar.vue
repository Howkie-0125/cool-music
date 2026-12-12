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
    height: 70px;
    flex: 0 0 70px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 30px;
    background: var(--cm-bg-raw, rgba(248, 249, 250, 0.82));
    -webkit-app-region: drag;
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
    width: min(440px, 100%);
    height: 40px;
    padding: 0 16px;
    border-radius: var(--cm-radius-pill);
    background: var(--cm-bg-card);
    border: 1px solid transparent;
    color: var(--cm-text-3);
    transition: border-color 0.18s, box-shadow 0.18s, background 0.18s;
}
.search-box:focus-within {
    border-color: var(--cm-green-line);
    box-shadow: 0 0 0 4px var(--cm-green-soft);
}
.search-box input {
    flex: 1;
    font-size: var(--type-headline);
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
    gap: 8px;
    flex: 0 0 auto;
    min-width: 150px;
    justify-content: flex-end;
}

.nav-arrows {
    display: flex;
    gap: 4px;
}

.arrow {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-2);
    transition: background 0.15s, color 0.15s;
}
.arrow:hover:not(:disabled) {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.arrow:disabled {
    color: #d3d8de;
    cursor: default;
}
</style>
