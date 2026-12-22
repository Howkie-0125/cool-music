<template>
    <div class="daily">
        <!-- 头部：日期 + 播放全部 -->
        <section class="dl-hero">
            <div class="hero-cover">
                <svg viewBox="0 0 24 24" width="34" height="34">
                    <rect x="3.5" y="5" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
                    <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                    <path d="M11.2 12.4l3.6 2.1-3.6 2.1z" fill="currentColor"/>
                </svg>
            </div>
            <div class="hero-meta">
                <h1>每日推荐</h1>
                <p>{{ todayText }}<span v-if="songs.length"> · 共 {{ songs.length }} 首</span></p>
                <div class="hero-actions">
                    <button class="play-all" :disabled="!songs.length || loading" @click="playAll">
                        <svg v-if="dailyPlaying" viewBox="0 0 24 24" width="14" height="14"><rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/></svg>
                        <svg v-else viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        {{ dailyPlaying ? '暂停播放' : (dailyActive ? '继续播放' : '播放全部') }}
                    </button>
                    <button class="shuffle-all" :disabled="!songs.length || loading" @click="shuffleAll">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M4 7h11l-2.5 2.5M20 17H9l2.5-2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M15 7l3 3M9 17l-3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                        随机播放
                    </button>
                </div>
            </div>
        </section>

        <!-- 列表 -->
        <section class="dl-block">
            <div v-if="loading" class="dl-empty">正在加载今日推荐…</div>
            <div v-else-if="!songs.length" class="dl-empty">
                今日暂无推荐，稍后再来看看
            </div>

            <div v-else class="dl-list">
                <div class="list-head">
                    <span class="c-idx">#</span>
                    <span class="c-name">歌曲</span>
                    <span class="c-artist">歌手</span>
                    <span class="c-time">时长</span>
                </div>
                <button
                    v-for="(song, i) in songs"
                    :key="song.hash"
                    class="row"
                    :class="{ active: isCurrent(song) && player.playing }"
                    @click="playOne(i)"
                >
                    <span class="c-idx">{{ isCurrent(song) && player.playing ? '♪' : i + 1 }}</span>
                    <span class="c-name">
                        <img v-if="song.cover" :src="song.cover" class="row-cover" alt="" />
                        <span class="row-title ellipsis">{{ song.name }}</span>
                    </span>
                    <span class="c-artist ellipsis">{{ song.author }}</span>
                    <span class="c-time">{{ msToTime(song.duration) }}</span>
                </button>
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api, { msToTime } from '@/utils/api';
import { normalize, fromRecommend } from '@/utils/song';
import { usePlayerStore } from '@/stores/player';

const player = usePlayerStore();

const songs = ref([]);
const loading = ref(true);
const dailyActive = computed(() => player.isDailyMode && !!player.current);
const dailyPlaying = computed(() => dailyActive.value && player.playing);

const todayText = computed(() => {
    const d = new Date();
    const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${week}`;
});

const isCurrent = (song) => player.current?.hash === song.hash;

const playAll = () => {
    if (!songs.value.length) return;
    if (dailyActive.value) {
        player.toggle();
        return;
    }
    player.setEndless(null);
    player.setQueueSource('daily');
    player.playSong(songs.value[0], songs.value);
};

const shuffleAll = () => {
    if (!songs.value.length) return;
    player.setEndless(null);
    player.setQueueSource('daily');
    player.setMode('shuffle');
    // 从随机一首开始，队列仍是今日全部
    const start = Math.floor(Math.random() * songs.value.length);
    player.playSong(songs.value[start], songs.value);
};

const playOne = (i) => {
    const song = songs.value[i];
    if (!song) return;
    if (isCurrent(song)) {
        player.toggle();
        return;
    }
    player.setEndless(null);
    player.setQueueSource('daily');
    player.queue = songs.value;
    player.index = i;
    player.play();
};

onMounted(async () => {
    try {
        const res = await api.recommend();
        songs.value = normalize(res?.data?.song_list || [], fromRecommend);
    } catch {
        songs.value = [];
    } finally {
        loading.value = false;
    }
});
</script>

<style scoped>
.daily {
    padding-top: 12px;
    max-width: 1160px;
}

.dl-hero {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 6px 4px 24px;
}
.hero-cover {
    width: 108px;
    height: 108px;
    flex: 0 0 108px;
    border-radius: var(--cm-radius-lg);
    display: grid;
    place-items: center;
    color: #fff;
    background: var(--cm-gradient-red);
    box-shadow: 0 10px 26px rgba(249, 61, 99, 0.26);
}
.hero-meta h1 {
    margin: 0 0 6px;
    font-size: var(--type-title1);
    font-weight: 700;
    letter-spacing: -0.3px;
}
.hero-meta p {
    margin: 0 0 14px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.hero-actions {
    display: flex;
    gap: 10px;
}
.play-all,
.shuffle-all {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 16px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 600;
}
.play-all {
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    box-shadow: 0 4px 12px rgba(249, 61, 99, 0.3);
}
.play-all:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.shuffle-all {
    color: var(--cm-accent-text);
    background: var(--cm-green-soft);
}
.shuffle-all:hover:not(:disabled) {
    background: var(--cm-green);
    color: var(--cm-accent-fg);
}
.play-all:disabled,
.shuffle-all:disabled {
    opacity: 0.5;
    cursor: default;
}

.dl-block {
    background: #fff;
    border-radius: var(--cm-radius-lg);
    padding: 8px 10px 12px;
    box-shadow: var(--cm-shadow);
}
.dl-empty {
    padding: 56px 0;
    text-align: center;
    font-size: var(--type-body);
    color: var(--cm-text-3);
}

.list-head,
.row {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) 180px 62px;
    align-items: center;
    gap: 12px;
    padding: 0 10px;
}
.list-head {
    height: 34px;
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    border-bottom: 1px solid var(--cm-line);
}
.row {
    width: 100%;
    height: 46px;
    border-radius: var(--cm-radius);
    text-align: left;
    transition: background 0.12s;
}
.row:hover {
    background: var(--cm-bg-hover);
}
.row.active .row-title {
    color: var(--cm-accent-text);
}
.c-idx {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    text-align: center;
    font-variant-numeric: tabular-nums;
}
.row.active .c-idx {
    color: var(--cm-accent-text);
}
.c-name {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}
.row-cover {
    width: 32px;
    height: 32px;
    border-radius: var(--cm-radius-sm);
    object-fit: cover;
    flex: 0 0 32px;
}
.row-title {
    font-size: var(--type-body);
    color: var(--cm-text);
}
.c-artist {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.c-time {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
    text-align: right;
}

[data-theme='dark'] .dl-block {
    background: var(--cm-bg-card);
}
</style>
