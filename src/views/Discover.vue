<template>
    <div class="discover">
        <!-- 顶部问候 -->
        <section class="hero">
            <div class="hero-text">
                <h1>{{ greeting ? greeting + (auth.isLogin ? '，' : '') : '' }}{{ auth.isLogin ? auth.user?.nickname : (greeting || '发现音乐') }}</h1>
                <p>{{ todayText }}</p>
            </div>
        </section>

        <!-- 三张功能卡：私人推荐 / 每日推荐 / 排行榜 -->
        <section class="entry-grid">
            <!-- 1. 私人推荐 -->
            <button class="entry-card private" :disabled="loadingPrivate" @click="playPrivate">
                <div class="ec-icon">
                    <svg viewBox="0 0 24 24" width="26" height="26">
                        <path d="M12 3.2l2.2 5.2 5.6.5-4.2 3.7 1.3 5.5L12 15.3 7.1 18.1l1.3-5.5L4.2 8.9l5.6-.5z" fill="currentColor"/>
                    </svg>
                </div>
                <div class="ec-body">
                    <div class="ec-title">私人推荐</div>
                    <div class="ec-desc">{{ privateDesc }}</div>
                </div>
                <span class="ec-play">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                </span>
            </button>

            <!-- 2. 每日推荐（汇总成一个按钮） -->
            <button class="entry-card daily" :disabled="loadingDaily || !dailySongs.length" @click="playDaily">
                <div class="ec-icon">
                    <svg viewBox="0 0 24 24" width="26" height="26">
                        <rect x="3.5" y="5" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/>
                        <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                        <path d="M11.2 12.4l3.6 2.1-3.6 2.1z" fill="currentColor"/>
                    </svg>
                </div>
                <div class="ec-body">
                    <div class="ec-title">每日推荐</div>
                    <div class="ec-desc">{{ loadingDaily ? '加载中…' : `${dailySongs.length} 首 · 点击播放全部` }}</div>
                </div>
                <span class="ec-play">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                </span>
            </button>

            <!-- 3. 排行榜 -->
            <button class="entry-card ranking" @click="$router.push('/ranking')">
                <div class="ec-icon">
                    <svg viewBox="0 0 24 24" width="26" height="26">
                        <path d="M5 20V11M12 20V4M19 20v-6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                    </svg>
                </div>
                <div class="ec-body">
                    <div class="ec-title">排行榜</div>
                    <div class="ec-desc">{{ rankDesc }}</div>
                </div>
                <span class="ec-play">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </span>
            </button>
        </section>

        <!-- 每日推荐歌曲列表（折叠展示，点按钮播放全部） -->
        <section v-if="dailySongs.length" class="block">
            <div class="block-head">
                <h2>今日推荐歌曲</h2>
                <span class="sub">{{ dailySongs.length }} 首</span>
                <button class="head-play" @click="playDaily">
                    <svg viewBox="0 0 24 24" width="13" height="13"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    播放全部
                </button>
            </div>
            <div class="daily-list">
                <button
                    v-for="(song, i) in dailySongs.slice(0, 12)"
                    :key="song.hash"
                    class="dl-item"
                    @click="playOne(song, i)"
                >
                    <span class="dl-idx">{{ i + 1 }}</span>
                    <img v-if="song.cover" :src="song.cover" class="dl-cover" alt="" />
                    <span class="dl-name ellipsis">{{ song.name }}</span>
                    <span class="dl-artist ellipsis">{{ song.author }}</span>
                </button>
            </div>
        </section>

        <!-- 推荐歌单 -->
        <section class="block">
            <div class="block-head">
                <h2>推荐歌单</h2>
                <span class="sub">按播放量</span>
            </div>
            <div class="playlist-grid">
                <div v-for="pl in playlists" :key="pl.id" class="pl-card" @click="openPlaylist(pl)">
                    <div class="pl-cover">
                        <img :src="pl.cover" alt="" loading="lazy" />
                        <button class="pl-play" title="直接播放" @click.stop="playPlaylist(pl)">
                            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        </button>
                    </div>
                    <div class="pl-name ellipsis">{{ pl.name }}</div>
                    <div class="pl-meta ellipsis">{{ pl.count }}</div>
                </div>
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import api, { cover } from '@/utils/api';
import { fromRecommend, fromPlaylist, normalize } from '@/utils/song';
import { usePlayerStore } from '@/stores/player';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

const router = useRouter();
const player = usePlayerStore();
const auth = useAuthStore();
const settings = useSettingsStore();

const dailySongs = ref([]);
const privateSongs = ref([]);
const playlists = ref([]);
const loadingDaily = ref(true);
const loadingPrivate = ref(true);
const rankCount = ref(0);

const greeting = computed(() => {
    if (settings.get('greetings') === 'off') return '';
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
});

const todayText = computed(() => {
    const d = new Date();
    const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${week}`;
});

const privateDesc = computed(() => {
    if (loadingPrivate.value) return '加载中…';
    if (!privateSongs.value.length) return '暂无数据';
    return `${privateSongs.value.length} 首 · 根据你的喜好`;
});

const rankDesc = computed(() => (rankCount.value ? `${rankCount.value} 个榜单` : '查看全部榜单'));

const playDaily = () => {
    if (dailySongs.value.length) player.playSong(dailySongs.value[0], dailySongs.value);
};

const playOne = (song, i) => {
    player.queue = dailySongs.value;
    player.index = i;
    player.play();
};

const playPrivate = async () => {
    if (privateSongs.value.length) {
        player.playSong(privateSongs.value[0], privateSongs.value);
        return;
    }
    loadingPrivate.value = true;
    try {
        const res = await api.topCard('1');
        privateSongs.value = normalize(res?.data?.song_list || [], fromRecommend).slice(0, 30);
        if (privateSongs.value.length) player.playSong(privateSongs.value[0], privateSongs.value);
    } finally {
        loadingPrivate.value = false;
    }
};

// 点击卡片：进入歌单详情
const openPlaylist = (pl) => {
    router.push({
        name: 'playlist',
        query: { gid: pl.gid, name: pl.name }
    });
};

// 点封面播放按钮：直接播放整个歌单
const playingId = ref('');
const playPlaylist = async (pl) => {
    if (!pl.gid || playingId.value) return;
    playingId.value = pl.id;
    try {
        const raw = await api.playlistTracksAll(pl.gid);
        const songs = normalize(raw, fromPlaylist);
        if (songs.length) {
            player.playSong(songs[0], songs);
        } else {
            window.dispatchEvent(new CustomEvent('cool:vip-result', {
                detail: { ok: false, kind: 'info', title: '无法播放', message: '该歌单暂无可用歌曲' }
            }));
        }
    } catch {
        /* 静默 */
    } finally {
        playingId.value = '';
    }
};

const loadDaily = async () => {
    try {
        const res = await api.recommend();
        dailySongs.value = normalize(res?.data?.song_list || [], fromRecommend);
    } catch {
        dailySongs.value = [];
    } finally {
        loadingDaily.value = false;
    }
};

// 私人推荐：静默预取数量，不自动播放
const loadPrivate = async () => {
    try {
        const res = await api.topCard('1');
        privateSongs.value = normalize(res?.data?.song_list || [], fromRecommend).slice(0, 30);
    } catch {
        privateSongs.value = [];
    } finally {
        loadingPrivate.value = false;
    }
};

const loadRanks = async () => {
    try {
        const res = await api.rankList();
        rankCount.value = (res?.data?.info || []).filter((r) => r.rankid).length;
    } catch {
        rankCount.value = 0;
    }
};

const loadPlaylists = async () => {
    try {
        const res = await api.playlistSquare();
        playlists.value = (res?.data?.special_list || []).slice(0, 10).map((s) => ({
            id: s.global_collection_id || s.specialid,
            gid: s.global_collection_id || '',
            name: s.specialname || s.name || '未命名歌单',
            cover: cover(s.imgurl || s.pic || s.flexible_cover, 320),
            count: s.play_count ? `${(s.play_count / 10000).toFixed(0)} 万次播放` : (s.nickname || '精选')
        }));
    } catch {
        playlists.value = [];
    }
};

onMounted(async () => {
    await Promise.all([loadDaily(), loadPrivate(), loadRanks(), loadPlaylists()]);
});
</script>

<style scoped>
.discover {
    padding-top: 8px;
    max-width: 1160px;
}

.hero {
    padding: 8px 4px 20px;
}
.hero-text h1 {
    margin: 0 0 6px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.3px;
}
.hero-text p {
    margin: 0;
    font-size: 12.5px;
    color: var(--cm-text-3);
}

/* 三张入口卡 */
.entry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 14px;
    margin-bottom: 30px;
}
.entry-card {
    display: flex;
    align-items: center;
    gap: 13px;
    padding: 16px 18px;
    border-radius: var(--cm-radius-lg);
    background: #fff;
    box-shadow: var(--cm-shadow);
    text-align: left;
    transition: transform 0.14s, box-shadow 0.18s;
}
.entry-card:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: var(--cm-shadow-lg);
}
.entry-card:disabled {
    opacity: 0.6;
    cursor: default;
}
.ec-icon {
    width: 46px;
    height: 46px;
    flex: 0 0 46px;
    border-radius: 12px;
    display: grid;
    place-items: center;
}
.entry-card.private .ec-icon {
    color: #fff;
    background: linear-gradient(135deg, #ff9a76, #ef5b7b);
}
.entry-card.daily .ec-icon {
    color: #fff;
    background: linear-gradient(135deg, #66d19e, #21c26b);
}
.entry-card.ranking .ec-icon {
    color: #fff;
    background: linear-gradient(135deg, #7aa8ff, #4a8cf7);
}
.ec-body {
    flex: 1;
    min-width: 0;
}
.ec-title {
    font-size: 15px;
    font-weight: 650;
    color: var(--cm-text);
    margin-bottom: 3px;
}
.ec-desc {
    font-size: 11.5px;
    color: var(--cm-text-3);
}
.ec-play {
    flex: 0 0 auto;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    background: var(--cm-bg);
    transition: background 0.15s, color 0.15s;
}
.entry-card:hover:not(:disabled) .ec-play {
    color: #fff;
    background: var(--cm-green);
}

/* 区块 */
.block {
    margin-bottom: 30px;
}
.block-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 0 4px 12px;
}
.block-head h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 650;
}
.sub {
    font-size: 11.5px;
    color: var(--cm-text-3);
}
.head-play {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 13px;
    border-radius: 14px;
    font-size: 12px;
    font-weight: 600;
    color: var(--cm-green);
    background: var(--cm-green-soft);
}
.head-play:hover {
    background: var(--cm-green);
    color: #fff;
}

/* 每日推荐列表 */
.daily-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 4px 18px;
}
.dl-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border-radius: 8px;
    text-align: left;
    transition: background 0.12s;
}
.dl-item:hover {
    background: var(--cm-bg-hover);
}
.dl-idx {
    width: 16px;
    font-size: 11px;
    color: var(--cm-text-3);
    text-align: center;
    flex: 0 0 16px;
}
.dl-cover {
    width: 32px;
    height: 32px;
    border-radius: 5px;
    object-fit: cover;
    flex: 0 0 32px;
}
.dl-name {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    color: var(--cm-text);
}
.dl-artist {
    flex: 0 0 auto;
    max-width: 90px;
    font-size: 11.5px;
    color: var(--cm-text-3);
}

/* 推荐歌单 */
.playlist-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 16px;
}
.pl-card {
    cursor: pointer;
}
.pl-cover {
    position: relative;
    aspect-ratio: 1;
    border-radius: var(--cm-radius);
    overflow: hidden;
    background: #eceff2;
}
.pl-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.25s;
}
.pl-card:hover .pl-cover img {
    transform: scale(1.04);
}
.pl-play {
    position: absolute;
    right: 8px;
    bottom: 8px;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: #fff;
    background: var(--cm-green);
    box-shadow: 0 4px 14px rgba(33, 194, 107, 0.45);
    opacity: 0;
    transform: translateY(4px);
    transition: opacity 0.18s, transform 0.18s;
}
.pl-card:hover .pl-play {
    opacity: 1;
    transform: translateY(0);
}
.pl-play:hover {
    background: var(--cm-green-hover);
}
.pl-name {
    margin-top: 8px;
    font-size: 13.5px;
    font-weight: 500;
    color: var(--cm-text);
}
.pl-meta {
    margin-top: 2px;
    font-size: 12.5px;
    color: var(--cm-text-3);
}

[data-theme='dark'] .entry-card {
    background: var(--cm-bg-card);
}
[data-theme='dark'] .ec-play {
    background: var(--cm-bg-hover);
}
</style>
