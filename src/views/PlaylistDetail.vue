<template>
    <div class="playlist-page">
        <div class="pl-header">
            <div class="pl-cover">
                <div v-if="isLike" class="like-cover">
                    <svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 20.3l-1.4-1.3C5.6 14.6 3 12.2 3 8.9 3 6.3 5.1 4.2 7.7 4.2c1.5 0 2.9.7 3.8 1.8l.5.6.5-.6c.9-1.1 2.3-1.8 3.8-1.8 2.6 0 4.7 2.1 4.7 4.7 0 3.3-2.6 5.7-7.6 10.1z" fill="#fff"/></svg>
                </div>
                <img v-else-if="coverUrl" :src="coverUrl" alt="" />
                <div v-else class="pl-cover-ph">
                    <svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 7h10M4 12h10M4 17h7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="17.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M19.7 16.5V7.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
                </div>
            </div>

            <div class="pl-info">
                <h1 class="pl-name">{{ name }}</h1>
                <p class="pl-meta">
                    <span>{{ songs.length }} 首</span>
                    <span v-if="isLike" class="dot">·</span>
                    <span v-if="isLike">每天自动同步</span>
                </p>
                <div class="pl-actions">
                    <button class="btn-primary" :disabled="!songs.length" @click="playAll">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        播放全部
                    </button>
                </div>
            </div>
        </div>

        <div v-if="loading" class="loading-rows">
            <div v-for="n in 8" :key="n" class="sk-row"></div>
        </div>

        <div v-else-if="!songs.length" class="empty">
            <p>{{ isLike ? '还没有喜欢的歌曲' : '这个歌单还是空的' }}</p>
            <span>在播放栏点 ♡ 就能把当前歌曲加入我的喜欢</span>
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
                v-for="(song, i) in pageSongs"
                :key="song.hash + i"
                class="st-row"
                :class="{ playing: player.current?.hash === song.hash }"
                @dblclick="play(song, pageStart + i)"
            >
                <span class="col-idx">{{ pageStart + i + 1 }}</span>
                <span class="col-title">
                    <img v-if="song.cover" :src="song.cover" class="row-cover" alt="" />
                    <span class="ellipsis">{{ song.name }}</span>
                </span>
                <span class="col-artist ellipsis">{{ song.author }}</span>
                <span class="col-time">{{ msToTime(song.duration) }}</span>
                <span class="col-act">
                    <button class="row-play" @click.stop="play(song, pageStart + i)" title="播放">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    </button>
                </span>
            </div>

            <!-- 分页 -->
            <Pagination v-model="page" :total="songs.length" :page-size="pageSize" />
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import api, { cover, msToTime } from '@/utils/api';
import { fromPlaylist, normalize } from '@/utils/song';
import { usePlayerStore } from '@/stores/player';
import { usePlaylistStore } from '@/stores/playlist';
import Pagination from '@/components/Pagination.vue';

const route = useRoute();
const player = usePlayerStore();
const playlistStore = usePlaylistStore();

const songs = ref([]);
const loading = ref(true);
const detail = ref(null);

// 分页
const page = ref(1);
const pageSize = ref(50);
const pageStart = computed(() => (page.value - 1) * pageSize.value);
const pageSongs = computed(() => songs.value.slice(pageStart.value, pageStart.value + pageSize.value));

const isLike = computed(() => route.query.like === '1');
const name = computed(() => detail.value?.name || route.query.name || '歌单');
const coverUrl = computed(() => {
    const pic = detail.value?.pic || detail.value?.imgurl;
    return pic ? cover(pic, 300) : '';
});

const load = async () => {
    loading.value = true;
    page.value = 1;
    songs.value = [];
    detail.value = null;
    try {
        const gid = route.query.gid || '';
        const listid = route.query.listid || '';

        let targetGid = gid;

        // 自建歌单 / 我的喜欢：按 listid 反查 gid（store 未加载时先等它加载）
        if (!targetGid && (listid || isLike.value)) {
            if (!playlistStore.loaded) await playlistStore.load();
            if (isLike.value) {
                targetGid = playlistStore.likeGid || '';
            } else {
                const item = playlistStore.playlists.find((p) => String(p.listid) === String(listid));
                targetGid = item?.gid || '';
            }
        }

        if (!targetGid) {
            loading.value = false;
            return;
        }

        // 分页取全，避免只拿到前 200 首导致「数量 670 但只有 198 首」
        const raw = await api.playlistTracksAll(targetGid);
        songs.value = normalize(raw, fromPlaylist);
        // 详情用第一页拿（含歌单名称等元信息）
        const first = await api.playlistTracks(targetGid, 1, 1);
        detail.value = first?.data?.list_info || null;
    } catch {
        songs.value = [];
    } finally {
        loading.value = false;
    }
};

const play = (song, i) => {
    player.setEndless(null);
    player.setQueueSource('');
    player.queue = songs.value;
    player.index = i;
    player.play();
};

const playAll = () => {
    if (!songs.value.length) return;
    player.setEndless(null);
    player.setQueueSource('');
    player.playSong(songs.value[0], songs.value);
};

onMounted(load);
watch(() => route.fullPath, load);
</script>

<style scoped>
.playlist-page {
    padding-top: 16px;
    max-width: 1060px;
}
.pl-header {
    display: flex;
    gap: 20px;
    padding-bottom: 22px;
}
.pl-cover {
    width: 132px;
    height: 132px;
    flex: 0 0 132px;
    border-radius: var(--cm-radius-lg);
    overflow: hidden;
    background: var(--cm-bg-active);
    box-shadow: var(--cm-shadow);
}
.pl-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}
.like-cover {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    background: var(--cm-gradient-red);
}
.pl-cover-ph {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
}
.pl-info {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
}
.pl-name {
    margin: 0 0 8px;
    font-size: var(--type-title1);
    font-weight: 700;
    letter-spacing: -0.3px;
}
.pl-meta {
    margin: 0 0 14px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
    display: flex;
    gap: 6px;
}
.dot {
    color: var(--cm-text-3);
}
.pl-actions {
    display: flex;
    gap: 8px;
}
.btn-primary {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 31px;
    padding: 0 16px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
}
.btn-primary:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.btn-primary:disabled {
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
}
.st-row:hover .row-play {
    opacity: 1;
}

.empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 80px 0;
    color: var(--cm-text-3);
}
.empty p {
    margin: 0;
    font-size: var(--type-body);
    color: var(--cm-text-2);
}
.empty span {
    font-size: var(--type-subhead);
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
