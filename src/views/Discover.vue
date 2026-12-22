<template>
    <div class="discover">
        <!-- 顶部问候 -->
        <section class="hero">
            <div class="hero-text">
                <h1>{{ auth.isLogin ? `${greeting}${greeting ? '，' : ''}${auth.user?.nickname || ''}` : (greeting || '发现音乐') }}</h1>
                <p>{{ todayText }}</p>
            </div>
        </section>

        <!-- 三张功能卡：私人推荐 / 每日推荐 / 排行榜 -->
        <section class="entry-grid">
            <!-- 1. 私人推荐：点一下就开始无限连播 -->
            <div class="entry-card private" :class="{ busy: loadingPrivate, playing: privatePlaying }" @click="playPrivate">
                <div class="ec-icon">
                    <svg viewBox="0 0 24 24" width="26" height="26">
                        <path d="M12 3.2l2.2 5.2 5.6.5-4.2 3.7 1.3 5.5L12 15.3 7.1 18.1l1.3-5.5L4.2 8.9l5.6-.5z" fill="currentColor"/>
                    </svg>
                </div>
                <div class="ec-body">
                    <div class="ec-title">私人推荐</div>
                    <div class="ec-desc">{{ privateDesc }}</div>
                </div>
                <button
                    class="ec-play"
                    :title="privatePlaying ? '暂停私人推荐' : '播放私人推荐'"
                    :aria-label="privatePlaying ? '暂停私人推荐' : '播放私人推荐'"
                    @click.stop="togglePrivate"
                >
                    <svg v-if="privatePlaying" viewBox="0 0 24 24" width="16" height="16"><rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="16" height="16"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                </button>
            </div>

            <!-- 2. 每日推荐：卡片 → 详情页；右侧圆形按钮 → 直接播放全部 -->
            <div class="entry-card daily" :class="{ playing: dailyPlaying }" @click="openDaily">
                <div class="ec-icon">
                    <svg viewBox="0 0 24 24" width="26" height="26">
                        <rect x="3.5" y="5" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/>
                        <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                        <path d="M11.2 12.4l3.6 2.1-3.6 2.1z" fill="currentColor"/>
                    </svg>
                </div>
                <div class="ec-body">
                    <div class="ec-title">每日推荐</div>
                    <div class="ec-desc">{{ dailyDesc }}</div>
                </div>
                <button
                    class="ec-play"
                    :disabled="loadingDaily || !dailySongs.length"
                    :title="dailyPlaying ? '暂停每日推荐' : (dailyActive ? '继续播放每日推荐' : '播放每日推荐')"
                    :aria-label="dailyPlaying ? '暂停每日推荐' : (dailyActive ? '继续播放每日推荐' : '播放每日推荐')"
                    @click.stop="toggleDaily"
                >
                    <svg v-if="dailyPlaying" viewBox="0 0 24 24" width="16" height="16"><rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="16" height="16"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                </button>
            </div>

            <!-- 3. 排行榜 -->
            <div class="entry-card ranking" @click="$router.push('/ranking')">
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

// 私人推荐的播放按钮：正在播放私人推荐时显示暂停，暂停/切歌后恢复播放
const privateMode = computed(() => player.isPrivateMode);
const privatePlaying = computed(() => privateMode.value && player.playing && !!player.current);
// 每日推荐的播放按钮：当前队列是每日推荐且正在播放时显示暂停
const dailyActive = computed(() => player.isDailyMode && !!player.current);
const dailyPlaying = computed(() => dailyActive.value && player.playing);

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
    return '根据你的喜好连播';
});

const dailyDesc = computed(() => {
    if (loadingDaily.value) return '加载中…';
    if (!dailySongs.value.length) return '暂无数据';
    return `${dailySongs.value.length} 首 · 点击进入详情`;
});

const rankDesc = computed(() => (rankCount.value ? `${rankCount.value} 个榜单` : '查看全部榜单'));

const openDaily = () => router.push({ name: 'daily' });

const playDaily = () => {
    if (!dailySongs.value.length) return;
    player.setEndless(null);
    player.setQueueSource('daily');
    player.playSong(dailySongs.value[0], dailySongs.value);
};

// 卡片右侧圆形按钮：每日推荐模式下切换播放/暂停
const toggleDaily = () => {
    if (dailyActive.value) {
        player.toggle();
        return;
    }
    playDaily();
};

// 私人推荐的一批（每次 3~5 首），反复调用即可无限续播
const privateBatch = async () => {
    const res = await api.personalFm({ remain_songcnt: 0, playtime: 0 });
    return normalize(res?.data?.song_list || [], fromRecommend);
};

const playPrivate = async () => {
    // 已在私人推荐模式下：暂停时继续播放，然后直接进入歌词详情页
    if (privateMode.value && player.current) {
        if (!player.playing) player.toggle();
        window.dispatchEvent(new CustomEvent('cool:open-fullscreen'));
        return;
    }
    // 挂上无限加载器：播到队尾会自动再取一批
    player.setQueueSource('');
    player.setEndless(privateBatch);
    if (privateSongs.value.length) {
        player.playSong(privateSongs.value[0], privateSongs.value);
        window.dispatchEvent(new CustomEvent('cool:open-fullscreen'));
        return;
    }
    loadingPrivate.value = true;
    try {
        const list = await privateBatch();
        privateSongs.value = list;
        if (list.length) {
            player.playSong(list[0], list);
            window.dispatchEvent(new CustomEvent('cool:open-fullscreen'));
        }
    } finally {
        loadingPrivate.value = false;
    }
};

// 卡片右侧圆形按钮：私人推荐模式下切换播放/暂停
const togglePrivate = () => {
    if (privateMode.value && player.current) {
        player.toggle();
        return;
    }
    playPrivate();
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
            player.setEndless(null);
            player.setQueueSource('');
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
    padding: 10px 4px 22px;
}
.hero-text h1 {
    margin: 0 0 9px;
    font-size: var(--type-large-title);
    font-weight: 600;
    letter-spacing: -0.6px;
    color: var(--cm-text);
}
.hero-text p {
    margin: 0;
    font-size: var(--type-headline);
    color: var(--cm-text-2);
}

/* 三张入口卡 */
.entry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
    margin-bottom: 34px;
}
.entry-card {
    display: flex;
    align-items: center;
    gap: 15px;
    padding: 19px 21px;
    border-radius: var(--cm-radius-xl);
    background: var(--cm-bg-card);
    border: 1px solid var(--cm-line);
    box-shadow: var(--cm-shadow-card);
    text-align: left;
    cursor: pointer;
    transition: transform 0.16s, box-shadow 0.2s;
}
.entry-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.24);
}
.entry-card.busy {
    opacity: 0.6;
    cursor: default;
}

/* 三张入口卡使用飞牛音乐的渐变配色：红 / 紫 / 蓝 */
.entry-card.private {
    background: var(--cm-gradient-red);
    border-color: transparent;
    box-shadow: 0 12px 32px rgba(249, 61, 99, 0.24);
}
.entry-card.daily {
    background: var(--cm-gradient-purple);
    border-color: transparent;
    box-shadow: 0 12px 32px rgba(91, 63, 224, 0.22);
}
.entry-card.ranking {
    background: var(--cm-gradient-blue);
    border-color: transparent;
    box-shadow: 0 12px 32px rgba(43, 95, 217, 0.22);
}
.entry-card.private .ec-title,
.entry-card.daily .ec-title,
.entry-card.ranking .ec-title {
    color: #fff;
}
.entry-card.private .ec-desc,
.entry-card.daily .ec-desc,
.entry-card.ranking .ec-desc {
    color: rgba(255, 255, 255, 0.82);
}

.ec-icon {
    width: 52px;
    height: 52px;
    flex: 0 0 52px;
    border-radius: 16px;
    display: grid;
    place-items: center;
    color: #fff;
    background: rgba(255, 255, 255, 0.18);
}
.entry-card.private .ec-icon {
    background: rgba(255, 255, 255, 0.20);
}
/* 私人推荐 / 每日推荐正在播放：圆形按钮显示为「暂停」并高亮 */
.entry-card.private.playing .ec-play,
.entry-card.daily.playing .ec-play {
    color: var(--cm-accent);
    background: rgba(255, 255, 255, 0.92);
}
.ec-body {
    flex: 1;
    min-width: 0;
}
.ec-title {
    font-size: var(--type-title3);
    font-weight: 600;
    color: var(--cm-text);
    margin-bottom: 4px;
    letter-spacing: -0.1px;
}
.ec-desc {
    font-size: var(--type-body);
    color: var(--cm-text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

/* 卡片内文字区允许压缩，避免长文案把布局撑歪 */
.ec-body {
    flex: 1;
    min-width: 0;
}
.ec-play {
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: #fff;
    background: rgba(255, 255, 255, 0.18);
    transition: background 0.18s, color 0.18s, transform 0.15s;
}
.entry-card:hover .ec-play:not(:disabled) {
    color: var(--cm-accent);
    background: rgba(255, 255, 255, 0.92);
}
.ec-play:disabled {
    opacity: 0.45;
    cursor: default;
}

/* 区块 */
.block {
    margin-bottom: 30px;
}
.block-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 0 4px 14px;
}
.block-head h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 600;
    letter-spacing: -0.3px;
}
.sub {
    font-size: var(--type-body);
    color: var(--cm-text-3);
}
.head-play {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 18px;
    border-radius: var(--cm-radius-pill);
    font-size: var(--type-body);
    font-weight: 600;
    color: var(--cm-accent-text);
    background: var(--cm-green-soft);
    transition: background 0.18s, color 0.18s;
}
.head-play:hover {
    background: var(--cm-green);
    color: var(--cm-accent-fg);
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
    gap: 12px;
    padding: 9px 11px;
    border-radius: var(--cm-radius);
    text-align: left;
    transition: background 0.12s;
}
.dl-item:hover {
    background: var(--cm-bg-hover);
}
.dl-idx {
    width: 16px;
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    text-align: center;
    flex: 0 0 16px;
}
.dl-cover {
    width: 38px;
    height: 38px;
    border-radius: var(--cm-radius);
    object-fit: cover;
    flex: 0 0 32px;
}
.dl-name {
    flex: 1;
    min-width: 0;
    font-size: var(--type-headline);
    font-weight: 500;
    color: var(--cm-text);
}
.dl-artist {
    flex: 0 0 auto;
    max-width: 90px;
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}

/* 推荐歌单 */
.playlist-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 18px;
}
.pl-card {
    cursor: pointer;
}
.pl-cover {
    position: relative;
    aspect-ratio: 1;
    border-radius: var(--cm-radius-lg);
    overflow: hidden;
    background: var(--cm-bg-active);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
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
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    box-shadow: 0 4px 14px rgba(249, 61, 99, 0.42);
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
    margin-top: 10px;
    font-size: 14px;
    font-weight: 600;
    color: var(--cm-text);
}
.pl-meta {
    margin-top: 3px;
    font-size: 12px;
    color: var(--cm-text-3);
}
</style>
