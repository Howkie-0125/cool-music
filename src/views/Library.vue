<template>
    <div class="library">
        <!-- 已登录：用户卡 + 会员卡 -->
        <section v-if="auth.isLogin" class="user-card">
            <div class="uc-left">
                <img v-if="avatar" :src="avatar" class="uc-avatar" alt="" />
                <div v-else class="uc-avatar ph">
                    <svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                </div>
                <div class="uc-meta">
                    <div class="uc-name">{{ auth.user?.nickname }}</div>
                    <div class="uc-sub">ID {{ auth.user?.userid }}</div>
                </div>
            </div>
            <div class="uc-actions">
                <button class="uc-claim" :disabled="auth.claiming" @click="manualClaim">
                    {{ auth.claiming ? '领取中…' : (auth.vip?.claimedToday ? '今日已领' : '领取会员') }}
                </button>
                <button class="uc-record" @click="showRecord = true">
                    会员设置
                    <svg viewBox="0 0 24 24" width="11" height="11"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <button class="logout-btn" @click="auth.logout()">退出登录</button>
            </div>
        </section>

        <!-- 会员卡：自动领取状态 + 手动兜底 -->
        <section class="vip-card" :class="{ done: auth.vip?.claimedToday }">
            <div class="vc-main">
                <div class="vc-title">
                    <span class="vc-badge">VIP</span>
                    <span>会员状态</span>
                </div>
                <p class="vc-desc">{{ vipDesc }}</p>
                <div class="vc-switch" v-if="auth.isLogin">
                    <span class="vc-auto" :class="{ on: autoEnabled }">
                        <span class="vc-auto-dot"></span>
                        {{ autoEnabled ? '每天 00:01 自动领取 已开启' : '自动领取 已关闭' }}
                    </span>
                </div>
            </div>
            <div class="vc-right">
                <span class="vc-last" v-if="auth.vip?.lastResult?.message">
                    {{ auth.vip.lastResult.message }}
                </span>
            </div>
        </section>

        <!-- 未登录：提示 + 触发登录弹窗 -->
        <section v-if="!auth.isLogin" class="login-hint">
            <div class="lh-icon">
                <svg viewBox="0 0 24 24" width="26" height="26"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
            </div>
            <div class="lh-text">
                <h3>还没有登录</h3>
                <p>登录酷狗账号，自动领取每日会员，解锁无损音质</p>
            </div>
            <button class="lh-btn" @click="openLogin">立即登录</button>
        </section>

        <!-- 我的歌单 -->
        <section v-if="auth.isLogin" class="my-playlists">
            <div class="mp-head">
                <h2>我的歌单</h2>
                <span class="sub">{{ playlistStore.playlists.length }} 个</span>
            </div>
            <div class="mp-grid">
                <button
                    v-for="pl in playlistStore.playlists"
                    :key="pl.listid"
                    class="mp-card"
                    @click="openPlaylist(pl)"
                >
                    <div class="mp-cover" :class="{ like: pl.isLike }">
                        <svg v-if="pl.isLike" viewBox="0 0 24 24" width="26" height="26">
                            <path d="M12 20.3l-1.4-1.3C5.6 14.6 3 12.2 3 8.9 3 6.3 5.1 4.2 7.7 4.2c1.5 0 2.9.7 3.8 1.8l.5.6.5-.6c.9-1.1 2.3-1.8 3.8-1.8 2.6 0 4.7 2.1 4.7 4.7 0 3.3-2.6 5.7-7.6 10.1z" fill="#fff"/>
                        </svg>
                        <svg v-else viewBox="0 0 24 24" width="24" height="24">
                            <path d="M4 7h10M4 12h10M4 17h7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                            <circle cx="17.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/>
                            <path d="M19.7 16.5V7.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                        </svg>
                    </div>
                    <div class="mp-name ellipsis">{{ pl.name }}</div>
                    <div class="mp-count">{{ pl.count }} 首</div>
                </button>
            </div>
        </section>

        <!-- 播放队列 -->
        <section class="queue-block">
            <div class="qb-head">
                <h2>当前播放队列</h2>
                <span class="sub">{{ player.queue.length }} 首</span>
            </div>
            <div v-if="!player.queue.length" class="empty-tip">还没有歌曲，去「发现音乐」挑几首</div>
            <div v-else class="q-list">
                <div
                    v-for="(song, i) in pagedQueue"
                    :key="song.hash + i"
                    class="q-item"
                    :class="{ active: queueStart + i === player.index }"
                    @dblclick="playAt(queueStart + i)"
                >
                    <span class="q-idx">{{ queueStart + i + 1 }}</span>
                    <img v-if="song.cover" :src="song.cover" class="q-cover" alt="" />
                    <span class="q-name ellipsis">{{ song.name }}</span>
                    <span class="q-artist ellipsis">{{ song.author }}</span>
                    <span class="q-time">{{ msToTime(song.duration) }}</span>
                    <button class="q-del" @click.stop="player.removeAt(queueStart + i)">✕</button>
                </div>

                <Pagination v-model="queuePage" :total="player.queue.length" :page-size="queuePageSize" />
            </div>
        </section>

        <VipRecordModal :visible="showRecord" @close="showRecord = false" />
    </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { usePlayerStore } from '@/stores/player';
import { useAuthStore } from '@/stores/auth';
import { usePlaylistStore } from '@/stores/playlist';
import { useRouter } from 'vue-router';
import { msToTime, proxyImage } from '@/utils/api';
import Pagination from '@/components/Pagination.vue';
import VipRecordModal from '@/components/VipRecordModal.vue';

const player = usePlayerStore();
const auth = useAuthStore();
const playlistStore = usePlaylistStore();
const router = useRouter();

// 队列分页
const queuePage = ref(1);
const queuePageSize = ref(30);
const queueStart = computed(() => (queuePage.value - 1) * queuePageSize.value);
const pagedQueue = computed(() => player.queue.slice(queueStart.value, queueStart.value + queuePageSize.value));

watch(
    () => player.queue.length,
    (len) => {
        const maxPage = Math.max(1, Math.ceil(len / queuePageSize.value));
        if (queuePage.value > maxPage) queuePage.value = maxPage;
    }
);

const showRecord = ref(false);

const avatar = computed(() => proxyImage(auth.user?.avatar || ''));
const autoEnabled = computed(() => auth.vip?.enabled !== false);

const vipDesc = computed(() => {
    if (!auth.isLogin) return '登录后可领取每日会员';
    if (auth.vip?.claimedToday) return '今日会员已到账，明天 00:01 会自动再领';
    if (auth.vip?.nextRunLocal) return `下次自动领取：${auth.vip.nextRunLocal}`;
    return '每天可领取 1 天 VIP';
});

const manualClaim = async () => {
    const r = await auth.claimVip('manual');
    window.dispatchEvent(new CustomEvent('cool:vip-result', { detail: r }));
};

const openLogin = () => window.dispatchEvent(new CustomEvent('cool:open-login'));



const openPlaylist = (pl) => {
    if (pl.isLike) {
        router.push({ name: 'playlist', query: { like: '1', name: pl.name } });
    } else {
        router.push({ name: 'playlist', query: { listid: pl.listid, gid: pl.gid, name: pl.name } });
    }
};

const playAt = (i) => {
    player.index = i;
    player.play();
};

onMounted(() => auth.refreshVip());
</script>

<style scoped>
.library {
    padding-top: 14px;
    max-width: 1000px;
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.user-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    background: #fff;
    border-radius: var(--cm-radius-lg);
    box-shadow: var(--cm-shadow);
}
.uc-left {
    display: flex;
    align-items: center;
    gap: 12px;
}
.uc-avatar {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--cm-bg-active);
}
.uc-avatar.ph {
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
}
.uc-name {
    font-size: 15px;
    font-weight: 650;
}
.uc-sub {
    font-size: 11.5px;
    color: var(--cm-text-3);
    margin-top: 2px;
}
.uc-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
}
.uc-claim {
    height: 30px;
    padding: 0 16px;
    border-radius: 15px;
    font-size: 12.5px;
    font-weight: 600;
    color: #fff;
    background: linear-gradient(135deg, #f0b64b, #e09b28);
    box-shadow: 0 4px 12px rgba(224, 155, 40, 0.28);
    transition: transform 0.12s, opacity 0.15s;
}
.uc-claim:hover:not(:disabled) {
    transform: translateY(-1px);
}
.uc-claim:disabled {
    background: #d9dde2;
    box-shadow: none;
    cursor: default;
}
.uc-record {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 30px;
    padding: 0 13px;
    border-radius: 15px;
    font-size: 12.5px;
    color: var(--cm-text-2);
    border: 1px solid var(--cm-line);
    transition: background 0.15s, color 0.15s;
}
.uc-record:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}

.logout-btn {
    font-size: 12px;
    color: var(--cm-text-3);
    padding: 6px 12px;
    border-radius: 13px;
    border: 1px solid var(--cm-line);
}
.logout-btn:hover {
    color: var(--cm-text);
    background: var(--cm-bg-hover);
}

.vip-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 18px 20px;
    border-radius: var(--cm-radius-lg);
    background: linear-gradient(120deg, #fffaf0, #fff3d9);
    border: 1px solid #f3e2bc;
}
.vip-card.done {
    background: linear-gradient(120deg, #f2fdf7, #e2f8ec);
    border-color: #c9ecda;
}
.vc-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 650;
    color: #8a6412;
}
.vip-card.done .vc-title {
    color: #1f8a54;
}
.vc-badge {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.4px;
    padding: 2px 6px;
    border-radius: 4px;
    color: #fff;
    background: linear-gradient(135deg, #f3c25b, #e2a63a);
}
.vip-card.done .vc-badge {
    background: linear-gradient(135deg, #4ecf8c, #21c26b);
}
.vc-desc {
    margin: 7px 0 0;
    font-size: 12px;
    color: #97762e;
}
.vip-card.done .vc-desc {
    color: #4d7c63;
}
.vc-switch {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
}
.sw {
    display: inline-flex;
    cursor: pointer;
}
.sw input {
    display: none;
}
.sw-track {
    width: 34px;
    height: 19px;
    border-radius: 10px;
    background: #dccba4;
    position: relative;
    transition: background 0.18s;
    display: block;
}
.sw input:checked + .sw-track {
    background: var(--cm-green);
}
.sw-thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.18s;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
}
.sw input:checked + .sw-track .sw-thumb {
    transform: translateX(15px);
}
.sw-label {
    font-size: 11.5px;
    color: #97762e;
}

.vc-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
}
.vc-claim {
    height: 34px;
    padding: 0 20px;
    border-radius: 17px;
    font-size: 13px;
    font-weight: 650;
    color: #fff;
    background: linear-gradient(135deg, #f0b64b, #e09b28);
    box-shadow: 0 5px 14px rgba(224, 155, 40, 0.32);
    transition: transform 0.12s, opacity 0.15s;
}
.vc-auto {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
    color: #97762e;
}
.vc-auto-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #c9a24a;
}
.vc-auto.on {
    color: #2f9e63;
}
.vc-auto.on .vc-auto-dot {
    background: var(--cm-green);
}

.vc-record {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 26px;
    padding: 0 12px;
    border-radius: 13px;
    font-size: 11.5px;
    color: #97762e;
    background: rgba(255, 255, 255, 0.75);
    border: 1px solid rgba(224, 161, 44, 0.4);
    transition: background 0.15s;
}
.vc-record:hover {
    background: #fff;
}

.vc-claim:hover:not(:disabled) {
    transform: translateY(-1px);
}
.vc-claim:disabled {
    background: #d9dde2;
    box-shadow: none;
    cursor: default;
}
.vc-last {
    font-size: 11px;
    color: #97762e;
    max-width: 240px;
    text-align: right;
}

/* 未登录提示块 */
.login-hint {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 22px 24px;
    background: #fff;
    border-radius: var(--cm-radius-lg);
    box-shadow: var(--cm-shadow);
}
.lh-icon {
    width: 48px;
    height: 48px;
    flex: 0 0 48px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    background: var(--cm-bg);
}
.lh-text {
    flex: 1;
    min-width: 0;
}
.lh-text h3 {
    margin: 0 0 4px;
    font-size: 15px;
    font-weight: 650;
    color: var(--cm-text);
}
.lh-text p {
    margin: 0;
    font-size: 12.5px;
    color: var(--cm-text-3);
}
.lh-btn {
    flex: 0 0 auto;
    height: 34px;
    padding: 0 22px;
    border-radius: 17px;
    font-size: 13px;
    font-weight: 600;
    color: #fff;
    background: var(--cm-green);
}
.lh-btn:hover {
    background: var(--cm-green-hover);
}

/* 我的歌单 */
.my-playlists {
    background: #fff;
    border-radius: var(--cm-radius-lg);
    box-shadow: var(--cm-shadow);
    padding: 16px 18px 14px;
}
.mp-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding-bottom: 14px;
}
.mp-head h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
}
.mp-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: 14px;
}
.mp-card {
    text-align: left;
    transition: transform 0.14s;
}
.mp-card:hover {
    transform: translateY(-2px);
}
.mp-cover {
    aspect-ratio: 1;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: linear-gradient(140deg, #eef6f1, #e3f1ea);
    color: var(--cm-text-3);
    margin-bottom: 8px;
    overflow: hidden;
}
.mp-cover.like {
    background: linear-gradient(135deg, #ff8aa6, #ef5b7b);
    color: #fff;
}
.mp-name {
    font-size: 13px;
    font-weight: 500;
    color: var(--cm-text);
}
.mp-count {
    font-size: 11.5px;
    color: var(--cm-text-3);
    margin-top: 2px;
}

.queue-block {
    background: #fff;
    border-radius: var(--cm-radius-lg);
    box-shadow: var(--cm-shadow);
    padding: 16px 18px 12px;
}
.qb-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding-bottom: 10px;
}
.qb-head h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
}
.sub {
    font-size: 11.5px;
    color: var(--cm-text-3);
}
.empty-tip {
    padding: 30px 0;
    text-align: center;
    font-size: 12.5px;
    color: var(--cm-text-3);
}
.q-list {
    display: flex;
    flex-direction: column;
}
.q-item {
    display: grid;
    grid-template-columns: 34px 34px minmax(0, 2fr) minmax(0, 1fr) 56px 26px;
    align-items: center;
    gap: 9px;
    height: 42px;
    padding: 0 6px;
    border-radius: 7px;
    font-size: 12.5px;
}
.q-item:hover {
    background: var(--cm-bg-hover);
}
.q-item.active {
    background: var(--cm-green-soft);
    color: var(--cm-green);
    font-weight: 600;
}
.q-idx {
    font-size: 11px;
    color: var(--cm-text-3);
    text-align: center;
}
.q-cover {
    width: 30px;
    height: 30px;
    border-radius: 5px;
    object-fit: cover;
}
.q-artist,
.q-time {
    font-size: 11.5px;
    color: var(--cm-text-3);
}
.q-del {
    color: #d2d7dd;
    font-size: 11px;
    opacity: 0;
}
.q-item:hover .q-del {
    opacity: 1;
}
.q-del:hover {
    color: var(--cm-text-2);
}
</style>
