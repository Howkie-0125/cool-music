<template>
    <transition name="fullscreen">
        <div v-show="visible" class="fs">
            <!-- 背景：当前封面做模糊巨幕 -->
            <div class="fs-bg" :style="bgStyle"></div>
            <div class="fs-veil"></div>

            <!-- 关闭 -->
            <button class="fs-close" @click="$emit('close')" title="退出全屏（Esc）">
                <svg viewBox="0 0 24 24" width="18" height="18">
                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
            </button>

            <div class="fs-body">
                <!-- 左：海报 -->
                <div class="fs-poster-wrap">
                    <div class="fs-poster" :class="{ playing }">
                        <img v-if="player.current?.cover" :src="player.current.cover" class="fs-poster-img" alt="" />
                        <div v-else class="fs-poster-ph">
                            <svg viewBox="0 0 24 24" width="42" height="42"><path d="M9 18V6.5l9-2v11.2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6.6" cy="18" r="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="15.6" cy="16" r="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
                        </div>
                    </div>
                    <div class="fs-song">
                        <h1 class="fs-name ellipsis">{{ player.current?.name || '未在播放' }}</h1>
                        <p class="fs-artist ellipsis">{{ player.current?.author || '' }}</p>
                    </div>
                </div>

                <!-- 右：歌词 -->
                <div class="fs-lyric" ref="lyricRef">
                    <p v-if="player.lyricText" class="fs-empty">{{ player.lyricText }}</p>
                    <p
                        v-for="(line, i) in player.lyricLines"
                        :key="i"
                        class="fs-line"
                        :class="{ active: i === activeLine }"
                        @click="player.seek(line.time)"
                    >{{ line.text }}</p>
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { usePlayerStore } from '@/stores/player';

const props = defineProps({ visible: { type: Boolean, default: false } });
defineEmits(['close']);

const player = usePlayerStore();
const lyricRef = ref(null);

const playing = computed(() => player.playing);

const bgStyle = computed(() => {
    const c = player.current?.cover;
    return c ? { backgroundImage: `url("${c}")` } : {};
});

const activeLine = computed(() => {
    const lines = player.lyricLines;
    if (!lines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].time <= player.currentTime) idx = i;
        else break;
    }
    return idx;
});

watch(activeLine, async (i) => {
    if (!props.visible || i < 0) return;
    await nextTick();
    const el = lyricRef.value?.querySelectorAll('.fs-line')[i];
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

watch(() => props.visible, async (v) => {
    if (v) {
        document.body.style.overflow = 'hidden';
        await nextTick();
        const i = activeLine.value;
        if (i >= 0) {
            const el = lyricRef.value?.querySelectorAll('.fs-line')[i];
            el?.scrollIntoView({ block: 'center' });
        }
    } else {
        document.body.style.overflow = '';
    }
});
</script>

<style scoped>
.fs {
    position: fixed;
    top: 0;
    right: 0;
    left: 0;
    bottom: 0;
    z-index: 100;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.fs-bg {
    position: absolute;
    inset: -10%;
    background-size: cover;
    background-position: center;
    filter: blur(60px) saturate(1.5) brightness(0.55);
    transform: scale(1.15);
    transition: background-image 0.5s;
}
.fs-veil {
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at 30% 20%, rgba(0, 0, 0, 0.18), rgba(0, 0, 0, 0.62));
}

.fs-close {
    position: absolute;
    top: 42px;
    right: 26px;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: rgba(255, 255, 255, 0.86);
    background: rgba(255, 255, 255, 0.12);
    backdrop-filter: blur(8px);
    transition: background 0.15s;
    z-index: 3;
}
.fs-close:hover {
    background: rgba(255, 255, 255, 0.22);
}

.fs-body {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(280px, 420px) 1fr;
    align-items: center;
    gap: 56px;
    /* 顶部让开红绿灯，底部留出播放栏高度 */
    padding: 56px 7vw calc(var(--cm-player-h) + 16px);
}

/* 海报 */
.fs-poster-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 22px;
}
.fs-poster {
    width: min(340px, 100%);
    aspect-ratio: 1;
    border-radius: var(--cm-radius-lg);
    overflow: hidden;
    box-shadow: 0 26px 60px rgba(0, 0, 0, 0.5);
    background: rgba(255, 255, 255, 0.08);
    transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.fs-poster.playing {
    animation: breathe 6s ease-in-out infinite;
}
@keyframes breathe {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.02); }
}
.fs-poster-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}
.fs-poster-ph {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    color: rgba(255, 255, 255, 0.4);
}
.fs-song {
    text-align: center;
    max-width: 100%;
}
.fs-name {
    margin: 0 0 6px;
    font-size: var(--type-title2);
    font-weight: 700;
    color: #fff;
    letter-spacing: -0.2px;
}
.fs-artist {
    margin: 0;
    font-size: var(--type-callout);
    color: rgba(255, 255, 255, 0.62);
}

/* 歌词 */
.fs-lyric {
    height: 100%;
    max-height: 66vh;
    overflow-y: auto;
    padding: 30vh 8px;
    text-align: left;
    scrollbar-width: none;
}
.fs-lyric::-webkit-scrollbar {
    display: none;
}
.fs-line {
    margin: 0;
    padding: 9px 6px;
    font-size: var(--cm-lyric-size, 17px);
    line-height: 1.55;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.32);
    border-radius: var(--cm-radius);
    cursor: pointer;
    transition: color 0.2s, transform 0.2s;
}
.fs-line:hover {
    color: rgba(255, 255, 255, 0.62);
}
.fs-line.active {
    color: #fff;
    font-weight: 700;
    font-size: calc(var(--cm-lyric-size, 17px) + 3px);
    transform: translateX(6px);
    text-shadow: 0 2px 18px rgba(0, 0, 0, 0.4);
}
.fs-empty {
    margin: 0;
    padding: 40px 6px;
    color: rgba(255, 255, 255, 0.4);
    font-size: var(--type-body);
}

.fullscreen-enter-active,
.fullscreen-leave-active {
    transition: opacity 0.24s ease, transform 0.24s ease;
}
.fullscreen-enter-from,
.fullscreen-leave-to {
    opacity: 0;
    transform: scale(1.02);
}

@media (max-width: 900px) {
    .fs-body {
        grid-template-columns: 1fr;
        gap: 20px;
        padding: 30px 24px;
        align-content: center;
    }
    .fs-poster {
        width: min(220px, 60vw);
    }
    .fs-lyric {
        max-height: 34vh;
        padding: 10px 0;
        text-align: center;
    }
}
</style>
