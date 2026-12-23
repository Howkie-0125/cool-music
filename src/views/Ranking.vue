<template>
    <div class="ranking">
        <div class="rk-layout">
            <!-- 左侧榜单列表（QQ音乐排行榜同款两栏） -->
            <aside class="rk-list">
                <div class="rk-list-head">
                    <h2>排行榜</h2>
                    <span class="sub">{{ ranks.length }} 个</span>
                </div>
                <button
                    v-for="r in ranks"
                    :key="r.rankid"
                    class="rk-item"
                    :class="{ active: currentRank?.rankid === r.rankid }"
                    @click="selectRank(r)"
                >
                    <img :src="r.cover" class="rk-thumb" alt="" />
                    <div class="rk-meta">
                        <div class="rk-name ellipsis">{{ r.name }}</div>
                        <div class="rk-sub ellipsis">{{ r.sub }}</div>
                    </div>
                </button>
            </aside>

            <!-- 右侧歌曲列表 -->
            <section class="rk-songs">
                <div class="rk-head" v-if="currentRank">
                    <div class="rk-head-left">
                        <h2>{{ currentRank.name }}</h2>
                        <span class="sub">{{ songs.length }} 首 · {{ currentRank.sub }}</span>
                    </div>
                    <button class="play-all" :disabled="!songs.length" @click="playAll">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        播放全部
                    </button>
                </div>

                <transition name="rk-switch" mode="out-in">
                    <div v-if="loading" key="loading" class="loading-rows">
                        <div v-for="n in 8" :key="n" class="sk-row"></div>
                    </div>

                    <div v-else :key="currentRank?.rankid || 'songs'" class="song-table">
                        <div class="st-head">
                            <span class="col-idx">#</span>
                            <span class="col-title">歌曲</span>
                            <span class="col-artist">歌手</span>
                            <span class="col-time">时长</span>
                            <span class="col-act"></span>
                        </div>
                        <div
                            v-for="(song, i) in songs"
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
                </transition>
            </section>
        </div>
    </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import api, { cover, msToTime } from '@/utils/api';
import { fromRank, normalize } from '@/utils/song';
import { usePlayerStore } from '@/stores/player';

const route = useRoute();
const player = usePlayerStore();

const ranks = ref([]);
const currentRank = ref(null);
const songs = ref([]);
const loading = ref(true);

const loadRanks = async () => {
    const res = await api.rankList();
    const list = res?.data?.info || [];
    ranks.value = list
        .filter((r) => r.rankid && (r.rankname || r.zone))
        .slice(0, 30)
        .map((r) => ({
            rankid: r.rankid,
            name: r.rankname || r.intro || '排行榜',
            sub: r.update_frequency || (r.play_times ? `${(r.play_times / 10000).toFixed(0)} 万次播放` : ''),
            cover: cover(r.banner_9 || r.img_9 || r.imgurl || r.img_cover, 200)
        }));
    return ranks.value;
};

const selectRank = async (r) => {
    currentRank.value = r;
    loading.value = true;
    songs.value = [];
    try {
        const res = await api.rankAudio(r.rankid, 1, 60);
        const list = res?.data?.songlist || [];
        songs.value = normalize(list, fromRank);
    } finally {
        loading.value = false;
    }
};

const play = (song, i) => {
    player.setEndless(null);
    player.setQueueSource('');
    player.queue = player.queue.length && player.current?.hash === song.hash ? player.queue : songs.value;
    player.index = i;
    player.play();
};

const playAll = () => {
    if (!songs.value.length) return;
    player.setEndless(null);
    player.setQueueSource('');
    player.playSong(songs.value[0], songs.value);
};

// 推荐歌单里点进来（同一视图展示歌单详情）
const loadPlaylist = async (gid, name) => {
    loading.value = true;
    currentRank.value = { rankid: gid, name: name || '歌单', sub: '歌单' };
    try {
        const res = await api.playlistTracks(gid, 1, 100);
        const list = res?.data?.songs || res?.data?.list || [];
        songs.value = normalize(list, fromRank);
        if (!songs.value.length) songs.value = [];
    } finally {
        loading.value = false;
    }
};

const boot = async () => {
    await loadRanks();
    if (route.query.pl) {
        await loadPlaylist(route.query.pl, route.query.name);
    } else if (ranks.value.length) {
        await selectRank(ranks.value[0]);
    } else {
        loading.value = false;
    }
};

onMounted(boot);

watch(() => route.query.pl, async (id) => {
    if (id) await loadPlaylist(id, route.query.name);
    else if (ranks.value.length && !route.query.pl) await selectRank(ranks.value[0]);
});
</script>

<style scoped>
.ranking {
    /* 负外边距让榜单列表向上伸入顶栏下方，滚动时内容可穿透到导航栏背景之上 */
    margin-top: -76px;
    height: calc(100% + 76px);
    padding-top: 0;
}
.rk-layout {
    display: flex;
    gap: 20px;
    height: 100%;
    min-height: 0;
}

.rk-list {
    width: 246px;
    flex: 0 0 246px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    overflow-y: auto;
    padding-top: 76px;
    padding-bottom: 20px;
    scrollbar-width: none;
}
.rk-list::-webkit-scrollbar {
    display: none;
}
.rk-list-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 4px 6px 10px;
}
.rk-list-head h2 {
    margin: 0;
    font-size: var(--type-title3);
    font-weight: 700;
}
.sub {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}

.rk-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 10px;
    border-radius: var(--cm-radius-lg);
    text-align: left;
    transition: background 0.22s ease, transform 0.22s ease, box-shadow 0.22s ease;
}
.rk-item:hover {
    background: var(--cm-bg-hover);
    transform: translateX(2px);
}
.rk-item.active {
    background: var(--cm-green-soft);
    box-shadow: inset 0 0 0 1px var(--cm-green-line);
}
.rk-thumb {
    width: 48px;
    height: 48px;
    border-radius: var(--cm-radius);
    object-fit: cover;
    flex: 0 0 44px;
    background: #eceff2;
    transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s ease;
}
.rk-item:hover .rk-thumb,
.rk-item.active .rk-thumb {
    transform: scale(1.04);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
}
.rk-meta {
    min-width: 0;
}
.rk-name {
    font-size: var(--type-body);
    font-weight: 550;
    color: var(--cm-text);
}
.rk-item.active .rk-name {
    color: var(--cm-accent-text);
}
.rk-sub {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
    margin-top: 2px;
}

.rk-songs {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding-top: 76px;
    padding-bottom: 20px;
    scrollbar-width: none;
}
.rk-songs::-webkit-scrollbar {
    display: none;
}
.rk-head {
    /* 标题区用透明背景，不再盖一层黑色底 */
    position: relative;
    z-index: 1;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 4px 6px 14px;
    background: transparent;
    transition: opacity 0.22s ease;
}
.rk-head-left {
    display: flex;
    align-items: baseline;
    gap: 10px;
}
.rk-head h2 {
    margin: 0;
    font-size: var(--type-title2);
    font-weight: 700;
}
.play-all {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 15px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
}
.play-all:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.play-all:disabled {
    background: #d5dae0;
    cursor: default;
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
    transition: background 0.18s ease, transform 0.18s ease;
}
.st-row:hover {
    background: var(--cm-bg-hover);
    transform: translateX(2px);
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
    font-size: var(--type-callout);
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
    transition: opacity 0.15s, transform 0.18s ease, background 0.18s ease;
}
.st-row:hover .row-play {
    opacity: 1;
}
.row-play:hover {
    transform: scale(1.08);
    background: var(--cm-green-soft);
}

/* 切换榜单时的过渡：淡入 + 轻微上移 */
.rk-switch-enter-active,
.rk-switch-leave-active {
    transition: opacity 0.2s ease, transform 0.2s ease;
}
.rk-switch-enter-from {
    opacity: 0;
    transform: translateY(8px);
}
.rk-switch-leave-to {
    opacity: 0;
    transform: translateY(-6px);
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
