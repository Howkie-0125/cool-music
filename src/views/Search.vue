<template>
    <div class="search-page">
        <div class="search-head">
            <h2 v-if="keyword">“{{ keyword }}” 的搜索结果</h2>
            <h2 v-else>搜索</h2>
            <span class="sub" v-if="results.length">{{ results.length }} 首</span>
        </div>

        <div v-if="!keyword" class="hint">
          <p>在上方搜索框输入歌名、歌手或专辑</p>
          <span>试试这些：</span>
          <div class="chips">
            <button v-for="k in hotWords" :key="k" class="chip" @click="quick(k)">{{ k }}</button>
          </div>
        </div>

        <div v-else-if="loading" class="loading-rows">
            <div v-for="n in 8" :key="n" class="sk-row"></div>
        </div>

        <div v-else-if="!results.length" class="hint">
            <p>没有找到相关歌曲</p>
            <span>换个关键词再试试</span>
        </div>

        <div v-else class="song-table">
            <div class="st-head">
                <span class="col-idx">#</span>
                <span class="col-title">歌曲</span>
                <span class="col-artist">歌手</span>
                <span class="col-time">时长</span>
                <span class="col-act"></span>
            </div>
            <div
                v-for="(song, i) in results"
                :key="song.hash + i"
                class="st-row"
                :class="{ playing: player.current?.hash === song.hash }"
                @dblclick="play(song, i)"
            >
                <span class="col-idx">{{ i + 1 }}</span>
                <span class="col-title">
                    <img v-if="song.cover" :src="song.cover" class="row-cover" alt="" />
                    <span class="ellipsis">{{ song.name }}</span>
                </span>
                <span class="col-artist ellipsis">{{ song.author }}</span>
                <span class="col-time">{{ msToTime(song.duration) }}</span>
                <span class="col-act">
                    <button class="row-play" @click.stop="play(song, i)" title="播放">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    </button>
                </span>
            </div>
        </div>
    </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api, { msToTime } from '@/utils/api';
import { fromSearch, normalize } from '@/utils/song';
import { usePlayerStore } from '@/stores/player';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();

const keyword = ref(route.query.q || '');
const results = ref([]);
const loading = ref(false);
const hotWords = ['周杰伦', '林俊杰', '陈奕迅', '五月天', '邓紫棋', '薛之谦'];

const search = async (kw) => {
    if (!kw) {
        results.value = [];
        return;
    }
    loading.value = true;
    try {
        const res = await api.search(kw, 1, 50);
        const list = res?.data?.lists || res?.data?.info || [];
        results.value = normalize(list, fromSearch);
    } catch {
        results.value = [];
    } finally {
        loading.value = false;
    }
};

const quick = (k) => {
    keyword.value = k;
    router.push({ name: 'search', query: { q: k } });
};

const play = (song, i) => {
    player.setEndless(null);
    player.setQueueSource('');
    player.queue = results.value;
    player.index = i;
    player.play();
};

watch(() => route.query.q, (q) => {
    keyword.value = q || '';
    search(keyword.value);
});

onMounted(() => search(keyword.value));
</script>

<style scoped>
.search-page {
    padding-top: 14px;
    max-width: 1100px;
}
.search-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 0 6px 16px;
}
.search-head h2 {
    margin: 0;
    font-size: var(--type-title2);
    font-weight: 700;
}
.sub {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}

.hint {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 100px 0;
    color: var(--cm-text-3);
}
.hint p {
    margin: 0;
    font-size: var(--type-headline);
    color: var(--cm-text-2);
}
.hint span {
    font-size: var(--type-callout);
}
.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
    margin-top: 6px;
}
.chip {
    height: 28px;
    padding: 0 14px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    color: var(--cm-text-2);
    background: #fff;
    border: 1px solid var(--cm-line);
    transition: all 0.15s;
}
.chip:hover {
    color: var(--cm-accent-text);
    border-color: var(--cm-green-line);
    background: var(--cm-green-soft);
}

.song-table {
    display: flex;
    flex-direction: column;
}
.st-head,
.st-row {
    display: grid;
    grid-template-columns: 48px minmax(0, 2.4fr) minmax(0, 1.2fr) 62px 44px;
    align-items: center;
    gap: 12px;
    padding: 0 12px;
    height: 50px;
    border-radius: var(--cm-radius);
}
.st-head {
    height: 32px;
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    border-bottom: 1px solid var(--cm-line);
    border-radius: 0;
    margin-bottom: 4px;
}
.st-row {
    cursor: default;
    transition: background 0.12s;
}
.st-row:hover {
    background: var(--cm-bg-hover);
}
.st-row.playing {
    background: var(--cm-green-soft);
}
.st-row.playing .col-title {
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
    gap: 9px;
    min-width: 0;
    font-size: var(--type-body);
    color: var(--cm-text);
}
.row-cover {
    width: 30px;
    height: 30px;
    border-radius: var(--cm-radius-sm);
    object-fit: cover;
    flex: 0 0 30px;
}
.col-artist {
    font-size: var(--type-body);
    color: var(--cm-text-3);
}
.col-time {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
}
.col-act {
    display: flex;
    justify-content: flex-end;
}
.row-play {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-accent-text);
    opacity: 0;
    transition: opacity 0.15s;
}
.st-row:hover .row-play {
    opacity: 1;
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
</style>
