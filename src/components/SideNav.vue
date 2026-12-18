<template>
    <!-- 侧栏通顶通底：从窗口顶部一直延伸到底部，包含红绿灯留白区 -->
    <aside class="sidenav" :class="{ collapsed }">
        <!-- 顶部：仅保留红绿灯留白 / 窗口可拖动区（已去掉应用 logo 与品牌名） -->
        <div class="side-drag">
            <div class="traffic-space"></div>
        </div>

        <!-- 品牌区：飞牛音乐式「logo + 名称」 -->
        <div class="side-brand" :class="{ mini: collapsed }">
            <img class="sb-logo" :src="brandMark" alt="" />
            <span v-if="!collapsed" class="sb-name">Cool Music</span>
        </div>

        <!-- 个人信息：头像 + 昵称/VIP到期 + VIP标识 + 领取按钮 -->
        <div class="profile" @click="onProfileClick">
            <div class="pf-avatar-wrap hit-32">
                <img v-if="avatar" :src="avatar" class="pf-avatar" alt="" />
                <div v-else class="pf-avatar ph">
                    <svg viewBox="0 0 24 24" width="17" height="17">
                        <circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
                        <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                    </svg>
                </div>
            </div>

            <div v-if="!collapsed" class="pf-meta">
                <div class="pf-name ellipsis">{{ auth.isLogin ? auth.user?.nickname : '点击登录' }}</div>
                <!-- 有会员显示到期日期，无会员显示未领取会员 -->
                <div class="pf-sub ellipsis" :class="{ 'has-vip': hasVip }">{{ vipSubText }}</div>
            </div>

            <!-- 右侧竖排：VIP 标识 + 领取按钮（两者同高） -->
            <div v-if="!collapsed" class="pf-right">
            <span class="vip-tag" :class="{ active: hasVip }" :title="hasVip ? 'VIP 会员' : '未开通会员'">
                <svg viewBox="0 0 24 24" width="11" height="11"><path d="M4 8l4 3 4-5 4 5 4-3-2 10H6z" :fill="hasVip ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
                <span>VIP</span>
            </span>

            <button
                class="claim-mini"
                :class="{ done: vipDone }"
                :disabled="auth.claiming"
                :title="vipLabel"
                @click.stop="claim"
            >
                <svg v-if="auth.claiming" class="spin" viewBox="0 0 24 24" width="12" height="12">
                    <path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
                </svg>
                <svg v-else viewBox="0 0 24 24" width="12" height="12">
                    <rect x="3.5" y="9" width="17" height="11" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
                    <path d="M3.5 12.6h17M12 9v11" stroke="currentColor" stroke-width="1.7"/>
                    <path d="M12 9C10.4 9 8 8.2 8 6.4 8 5 9 4 10.3 4 11.6 4 12 6 12 9zm0 0c1.6 0 4-.8 4-2.6C16 5 15 4 13.7 4 12.4 4 12 6 12 9z" fill="none" stroke="currentColor" stroke-width="1.7"/>
                </svg>
            </button>
            </div>
        </div>

        <!-- 主导航（已去掉「搜索」） -->
        <div class="nav-group">
            <button
                v-for="item in onlineItems"
                :key="item.path"
                class="nav-item"
                :class="{ active: isActive(item.path) }"
                :title="item.name"
                @click="$router.push(item.path)"
            >
                <span class="ni-icon" v-html="item.icon"></span>
                <span class="ni-text">{{ item.name }}</span>
            </button>
        </div>

        <!-- 我的音乐：喜欢按钮在最前，其后是自建歌单 -->
        <div class="nav-group scroll-area">
            <div class="group-title">
                <span>我的音乐</span>
                <button class="add-btn hit-32" title="新建歌单" @click="createPlaylist">
                    <svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
                </button>
            </div>

            <!-- 喜欢按钮：排在最前面 -->
            <button
                class="nav-item like-item"
                :class="{ active: isLikeActive }"
                @click="openLike"
                @contextmenu.prevent="openMenu($event, { name: '我的喜欢', gid: playlistStore.likeGid, isLike: true })"
            >
                <span class="ni-icon heart">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 20.3l-1.4-1.3C5.6 14.6 3 12.2 3 8.9 3 6.3 5.1 4.2 7.7 4.2c1.5 0 2.9.7 3.8 1.8l.5.6.5-.6c.9-1.1 2.3-1.8 3.8-1.8 2.6 0 4.7 2.1 4.7 4.7 0 3.3-2.6 5.7-7.6 10.1z" fill="currentColor"/></svg>
                </span>
                <span class="ni-text">我的喜欢</span>
                <span class="ni-badge">{{ likeCount }}</span>
            </button>

            <button
                v-for="pl in playlistStore.customPlaylists"
                :key="pl.listid"
                class="nav-item"
                :class="{ active: isPlaylistActive(pl) }"
                :title="pl.name"
                @click="openPlaylist(pl)"
                @contextmenu.prevent="openMenu($event, pl)"
            >
                <span class="ni-icon">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 7h10M4 12h10M4 17h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="17.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M19.7 16.5V7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                </span>
                <span class="ni-text ellipsis">{{ pl.name }}</span>
                <span class="ni-badge">{{ pl.count || '' }}</span>
            </button>

            <div v-if="!auth.isLogin" class="empty-tip">登录后显示我的歌单</div>
        </div>

        <!-- 歌单右键菜单 -->
        <teleport to="body">
            <div v-if="menu.show" class="ctx-mask" @click="closeMenu" @contextmenu.prevent="closeMenu">
                <div class="ctx-menu" :style="{ left: menu.x + 'px', top: menu.y + 'px' }">
                    <button class="ctx-item" @click="menuPlay">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M8.5 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        播放全部
                    </button>
                    <button class="ctx-item" @click="menuDownload">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 18h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                        下载全部
                    </button>
                    <template v-if="!menu.playlist?.isLike">
                    <div class="ctx-sep"></div>
                    <button class="ctx-item" @click="menuRename">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M4 20h4l10-10-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" stroke="currentColor" stroke-width="1.7"/></svg>
                        重命名
                    </button>
                    <button class="ctx-item danger" @click="menuDelete">
                        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
                        删除歌单
                    </button>
                    </template>
                </div>
            </div>
        </teleport>

        <!-- 歌单名输入 / 确认弹窗 -->
        <PromptModal
            :visible="prompt.visible"
            :title="prompt.title"
            :desc="prompt.desc"
            :placeholder="prompt.placeholder"
            :default-value="prompt.value"
            :confirm-text="prompt.confirmText"
            :loading="prompt.loading"
            :error="prompt.error"
            @confirm="onPromptConfirm"
            @cancel="prompt.visible = false"
        />

        <!-- 底部：收起按钮（设置移到顶栏右侧，与目标界面一致） -->
        <div class="side-bottom" :class="{ stacked: collapsed }">
            <button class="bottom-btn collapse-btn hit-32" :title="collapsed ? '展开侧栏' : '收起侧栏'" @click="toggleCollapse">
                <svg v-if="!collapsed" viewBox="0 0 24 24" width="17" height="17">
                    <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M19 5v14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
                </svg>
                <svg v-else viewBox="0 0 24 24" width="17" height="17">
                    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M5 5v14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
                </svg>
            </button>
        </div>
    </aside>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { usePlayerStore } from '@/stores/player';
import { usePlaylistStore } from '@/stores/playlist';
import { proxyImage } from '@/utils/api';
import api from '@/utils/api';
import { normalize, fromPlaylist } from '@/utils/song';
import PromptModal from '@/components/PromptModal.vue';
import { useSettingsStore } from '@/stores/settings';
import markWhite from '@/assets/mark-white.svg';
import markDark from '@/assets/mark-dark.svg';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const playlistStore = usePlaylistStore();
const settings = useSettingsStore();

const collapsed = ref(localStorage.getItem('cm.sideCollapsed') === '1');

// 深色底用白色 logo，浅色底用黑色 logo
const brandMark = computed(() => (settings.isDark ? markWhite : markDark));


const avatar = computed(() => proxyImage(auth.user?.avatar || ''));

// 有会员：vipType > 0 或今天已领
const hasVip = computed(() => {
    if (!auth.isLogin) return false;
    return Number(auth.user?.vipType || 0) > 0 || !!auth.vip?.claimedToday;
});

// 会员到期日期
const vipEndDate = computed(() => {
    const end = auth.vip?.endTime || auth.user?.vipEndTime;
    if (!end) return '';
    // 已是 ISO 串（含 T）直接解析；「2026-12-11 13:50:13」这种要先把 - 换成 /
    const raw = String(end);
    const d = raw.includes('T') ? new Date(raw) : new Date(raw.replace(/-/g, '/'));
    if (isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
});

// 名称下方文字：有会员显示到期日，无会员显示未领取会员
const vipSubText = computed(() => {
    if (!auth.isLogin) return '登录后每天领会员';
    if (hasVip.value && vipEndDate.value) return `VIP ${vipEndDate.value} 到期`;
    if (hasVip.value) return 'VIP 会员';
    return '未领取会员';
});

const vipDone = computed(() => !!auth.vip?.claimedToday);
const vipLabel = computed(() => {
    if (!auth.isLogin) return '登录后领取会员';
    if (auth.claiming) return '领取中…';
    if (auth.vip?.claimedToday) return '今日会员已领取';
    return '领取今日会员';
});

const openLogin = () => window.dispatchEvent(new CustomEvent('cool:open-login'));

const claim = async () => {
    if (!auth.isLogin) {
        openLogin();
        return;
    }
    const r = await auth.claimVip('manual');
    window.dispatchEvent(new CustomEvent('cool:vip-result', { detail: r }));
};

const likeCount = computed(() => {
    const like = playlistStore.likePlaylist;
    if (!like) return playlistStore.likeHashes.length || '';
    return like.count || playlistStore.likeHashes.length || '';
});

const onlineItems = [
    {
        name: '发现音乐',
        path: '/',
        icon: '<svg viewBox="0 0 24 24" width="17" height="17"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.4 8.6l-2 4.8-4.8 2 2-4.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
    },
    {
        name: '排行榜',
        path: '/ranking',
        icon: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M5 20V10M12 20V4M19 20v-7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>'
    },
    {
        name: '云盘',
        path: '/cloud',
        icon: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M6.5 18.5a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.6-1.56A4.2 4.2 0 0 1 18 18.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
    }
];

const isActive = (path) => (path === '/' ? route.path === '/' : route.path.startsWith(path));
const isLikeActive = computed(() => route.name === 'playlist' && route.query.like === '1');
const isPlaylistActive = (pl) => route.name === 'playlist' && String(route.query.listid) === String(pl.listid);

// 外部（全屏播放）要求强制收起/展开
const applyCollapsed = (val) => {
    if (collapsed.value === val) return;
    collapsed.value = val;
    document.documentElement.style.setProperty('--cm-side-w', val ? '64px' : '229px');
    window.dispatchEvent(new CustomEvent('cool:side-collapsed', { detail: val }));
};

const onSetSideCollapsed = (e) => applyCollapsed(!!e.detail);

const toggleCollapse = () => {
    collapsed.value = !collapsed.value;
    localStorage.setItem('cm.sideCollapsed', collapsed.value ? '1' : '0');
    // 同步 CSS 变量，全屏层据此避让侧栏
    document.documentElement.style.setProperty('--cm-side-w', collapsed.value ? '64px' : '229px');
    window.dispatchEvent(new CustomEvent('cool:side-collapsed', { detail: collapsed.value }));
};



// 点头像：进入右侧「我的音乐」
const onProfileClick = () => {
    // 未登录直接弹登录窗，已登录进「我的音乐」
    if (!auth.isLogin) return openLogin();
    router.push('/library');
};

const openLike = () => {
    if (!auth.isLogin) return openLogin();
    router.push({ name: 'playlist', query: { like: '1', name: '我的喜欢' } });
};

const openPlaylist = (pl) => {
    router.push({ name: 'playlist', query: { listid: pl.listid, gid: pl.gid, name: pl.name } });
};

// ===== 歌单名输入弹窗（window.prompt 在 Electron 里被禁用，必须自绘）=====
const prompt = ref({
    visible: false,
    title: '',
    desc: '',
    placeholder: '',
    value: '',
    confirmText: '确定',
    loading: false,
    error: '',
    action: null
});

const askName = (options) => {
    prompt.value = {
        visible: true,
        title: options.title,
        desc: options.desc || '',
        placeholder: options.placeholder || '',
        value: options.value || '',
        confirmText: options.confirmText || '确定',
        loading: false,
        error: '',
        action: options.action
    };
};

const onPromptConfirm = async (name) => {
    const p = prompt.value;
    if (!name) {
        p.error = '名称不能为空';
        return;
    }
    p.loading = true;
    p.error = '';
    try {
        await p.action(name);
        p.visible = false;
    } catch (e) {
        p.error = e?.message || '操作失败';
    } finally {
        prompt.value.loading = false;
    }
};

// 新建歌单
const createPlaylist = () => {
    if (!auth.isLogin) return openLogin();
    askName({
        title: '新建歌单',
        placeholder: '请输入歌单名称',
        confirmText: '创建',
        action: async (name) => {
            await api.playlistAdd({ name, list_create_userid: auth.user.userid });
            playlistStore._cache = {};
            await playlistStore.load();
        }
    });
};

// ===== 歌单右键菜单 =====
const menu = ref({ show: false, x: 0, y: 0, playlist: null });

const openMenu = (e, pl) => {
    const menuW = 150, menuH = 150;
    const x = Math.min(e.clientX, window.innerWidth - menuW - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 8);
    menu.value = { show: true, x, y, playlist: pl };
};

const closeMenu = () => { menu.value.show = false; };

const menuPlay = async () => {
    const pl = menu.value.playlist;
    closeMenu();
    if (!pl?.gid) return;
    try {
        const raw = await api.playlistTracksAll(pl.gid);
        const songs = normalize(raw, fromPlaylist);
        if (songs.length) player.playSong(songs[0], songs);
    } catch {
        /* 静默 */
    }
};

const menuDownload = async () => {
    const pl = menu.value.playlist;
    closeMenu();
    window.dispatchEvent(new CustomEvent('cool:vip-result', {
        detail: {
            ok: true,
            kind: 'info',
            title: '下载全部',
            message: `「${pl?.name || '该歌单'}」的批量下载功能尚未开放`
        }
    }));
};

const menuRename = () => {
    const pl = menu.value.playlist;
    closeMenu();
    askName({
        title: '重命名歌单',
        desc: `当前名称：${pl.name}`,
        placeholder: '请输入新名称',
        value: pl.name,
        confirmText: '保存',
        action: async (name) => {
            await api.playlistUpdate({ listid: pl.listid, name });
            playlistStore._cache = {};
            await playlistStore.load();
        }
    });
};

const menuDelete = () => {
    const pl = menu.value.playlist;
    closeMenu();
    askName({
        title: '删除歌单',
        desc: `「${pl.name}」将被删除，此操作不可撤销。输入歌单名确认：`,
        placeholder: pl.name,
        confirmText: '确认删除',
        action: async (text) => {
            if (text !== pl.name) throw new Error('名称不一致，已取消删除');
            await api.playlistDel(pl.listid);
            playlistStore._cache = {};
            await playlistStore.load();
        }
    });
};

const refresh = async () => {
    if (!auth.isLogin) {
        playlistStore.reset();
        return;
    }
    await playlistStore.load();
    await playlistStore.loadLikeHashes();
    await auth.refreshVipDetail();
};

watch(() => auth.isLogin, refresh);

const onLikeChanged = () => { refresh(); };

onMounted(async () => {
    document.documentElement.style.setProperty('--cm-side-w', collapsed.value ? '64px' : '229px');
    if (collapsed.value) window.dispatchEvent(new CustomEvent('cool:side-collapsed', { detail: true }));
    await refresh();
    window.addEventListener('cool:like-changed', onLikeChanged);
    // App 里窗口状态变化后回传，保证按钮高亮一致

    document.addEventListener('cool:set-side-collapsed', onSetSideCollapsed);
});

onUnmounted(() => {
    window.removeEventListener('cool:like-changed', onLikeChanged);

    document.removeEventListener('cool:set-side-collapsed', onSetSideCollapsed);
});
</script>

<style scoped>
.sidenav {
    position: relative;
    width: var(--cm-side-w);
    flex: 0 0 var(--cm-side-w);
    height: calc(100vh - 32px);
    margin: 16px 0 16px 16px;
    display: flex;
    flex-direction: column;
    background: var(--cm-bg-side);
    backdrop-filter: blur(44px) saturate(1.8);
    -webkit-backdrop-filter: blur(44px) saturate(1.8);
    box-shadow: inset 0 0 0 1px var(--cm-side-border);
    border-radius: 22px;
    padding: 0 12px 12px;
    transition: width 0.18s ease, flex-basis 0.18s ease;
    overflow: hidden;
    z-index: 20;
}
.sidenav.collapsed {
    width: 64px;
    flex: 0 0 64px;
    padding: 0 8px 10px;
}

/* 顶部：红绿灯占位，整体可拖动窗口 */
.side-drag {
    height: 44px;
    flex: 0 0 44px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding-right: 4px;
    -webkit-app-region: drag;
}
/* Windows 用系统原生标题栏，这条只剩拖动作用，压到最小 */
html[data-platform='win32'] .side-drag,
html[data-platform='linux'] .side-drag {
    height: 8px;
    flex-basis: 8px;
}
.sidenav.collapsed .side-drag {
    justify-content: center;
}

/* 红绿灯（关闭/最小化/最大化）占位，与主进程 trafficLightPosition 对齐 */
.traffic-space {
    width: 74px;
    flex: 0 0 74px;
    height: 100%;
}
.sidenav.collapsed .traffic-space {
    display: none;
}
html[data-platform='win32'] .traffic-space,
html[data-platform='linux'] .traffic-space {
    display: none;
}

/* 品牌区 */
.side-brand {
    display: flex;
    align-items: center;
    gap: 9px;
    height: 40px;
    flex: 0 0 40px;
    padding: 0 8px;
    margin-bottom: 4px;
    -webkit-app-region: drag;
}
.side-brand.mini {
    justify-content: center;
    padding: 0;
}
.sb-logo {
    width: 22px;
    height: 22px;
    flex: 0 0 22px;
    object-fit: contain;
}
.sb-name {
    font-size: 16px;
    font-weight: 600;
    letter-spacing: 0.2px;
    color: var(--cm-text);
    white-space: nowrap;
}

/* 个人信息 */
.profile {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-top: 2px;
    padding: 8px 6px 10px;
    border-radius: var(--cm-radius);
    cursor: pointer;
    -webkit-app-region: no-drag;
    transition: background 0.15s;
}
.profile:hover {
    background: var(--cm-bg-hover);
}
.sidenav.collapsed .profile {
    justify-content: center;
    padding: 6px 0 10px;
}
.pf-avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
    display: block;
    background: var(--cm-bg-active);
}
.pf-avatar.ph {
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
}
.pf-meta {
    min-width: 0;
    flex: 1;
}
.pf-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--cm-text);
    line-height: 1.3;
}
.pf-sub {
    font-size: 10.5px;
    color: var(--cm-text-3);
    margin-top: 1px;
    /* 到期日期较长，压缩字距避免被省略号截断 */
    letter-spacing: -0.2px;
}
.pf-sub.has-vip {
    color: #c9911f;
}

/* 个人信息右侧：VIP 标识 + 领取按钮竖排，两者同宽同高 */
.pf-right {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 0 0 auto;
}

/* VIP 标识 */
.vip-tag {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: 0 0 auto;
    height: 17px;
    width: 100%;
    justify-content: center;
    padding: 0 4px 0 3px;
    border-radius: var(--cm-radius-sm);
    font-size: var(--type-caption);
    font-weight: 800;
    letter-spacing: 0.3px;
    color: var(--cm-text-3);
    background: var(--cm-bg-hover);
    border: 1px solid var(--cm-line);
}
.vip-tag.active {
    color: #fff;
    background: linear-gradient(135deg, #f4c657, #e0a12c);
    border-color: transparent;
    box-shadow: 0 2px 6px rgba(224, 161, 44, 0.35);
}

/* 领取按钮：与 VIP 标识同高（18px） */
.claim-mini {
    flex: 0 0 auto;
    height: 17px;
    width: 100%;
    border-radius: var(--cm-radius-sm);
    display: grid;
    place-items: center;
    color: #d99a1e;
    background: linear-gradient(135deg, #fff6e0, #ffecc2);
    border: 1px solid #f0dcae;
    transition: transform 0.12s, box-shadow 0.15s, opacity 0.15s;
    padding: 0;
}
.claim-mini:hover:not(:disabled) {
    box-shadow: 0 2px 8px rgba(240, 200, 110, 0.5);
    transform: translateY(-1px);
}
.claim-mini.done {
    color: #35a56e;
    background: linear-gradient(135deg, #eafaf1, #d8f5e5);
    border-color: #bfeacf;
}
.claim-mini:disabled {
    opacity: 0.6;
    cursor: default;
}
[data-theme='dark'] .claim-mini {
    color: #f4c657;
    background: rgba(244, 198, 87, 0.14);
    border-color: rgba(244, 198, 87, 0.32);
}
[data-theme='dark'] .claim-mini.done {
    color: #7ee08f;
    background: rgba(70, 182, 90, 0.16);
    border-color: rgba(70, 182, 90, 0.34);
}
[data-theme='dark'] .vip-tag.active {
    color: #2c2100;
    background: linear-gradient(135deg, #f4c657, #e0a12c);
}
.spin {
    animation: spin 0.9s linear infinite;
}
@keyframes spin {
    to { transform: rotate(360deg); }
}

/* 导航 */
.nav-group {
    display: flex;
    flex-direction: column;
    gap: 1px;
}
.sidenav.collapsed .nav-group {
    align-items: center;
    gap: 2px;
}
.sidenav.collapsed .scroll-area {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--cm-line);
}
.nav-group:not(:first-of-type) {
    margin-top: 12px;
}
.scroll-area {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding-right: 2px;
}
.sidenav.collapsed .scroll-area {
    /* 收起时保留图标，隐藏文字与分组标题 */
    padding-right: 0;
}
.sidenav.collapsed .ni-text,
.sidenav.collapsed .ni-badge,
.sidenav.collapsed .group-title,
.sidenav.collapsed .empty-tip {
    display: none;
}
.sidenav.collapsed .scroll-area .nav-item {
    justify-content: center;
    padding: 0;
}

.group-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 10px 6px;
    font-size: var(--type-callout);
    font-weight: 600;
    color: var(--cm-text-3);
    letter-spacing: 0.2px;
}
.add-btn {
    color: var(--cm-text-3);
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: grid;
    place-items: center;
}
.add-btn:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text-2);
}

.nav-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    padding: 0 10px;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 600;
    color: var(--cm-text-2);
    text-align: left;
    transition: background 0.15s, color 0.15s, transform 0.12s;
}
.nav-item:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.nav-item.active {
    color: var(--cm-text);
    font-weight: 600;
    background: var(--cm-bg-active);
}
/* 目标界面没有右侧竖条，激活态靠背景高亮 */
.nav-item.active::after {
    display: none;
}

.nav-item:hover:not(.active) {
    background: var(--cm-bg-hover);
}
/* 「我的喜欢」图标保持飞牛红 */
.like-item.active .ni-icon.heart,
.like-item.active .ni-icon.heart svg {
    color: var(--cm-accent);
    fill: var(--cm-accent);
}
.nav-item {
    color: var(--cm-text-2);
}
.sidenav.collapsed .nav-item {
    justify-content: center;
    padding: 0;
}
.ni-icon {
    display: grid;
    place-items: center;
    width: 18px;
    flex: 0 0 18px;
}
.ni-icon.heart {
    color: var(--cm-accent);
}
.ni-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.ni-badge {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    flex: 0 0 auto;
    font-weight: 500;
}
.empty-tip {
    padding: 14px 9px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
    text-align: center;
}

/* 底部按钮组 */
.side-bottom {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    padding-top: 10px;
    border-top: 1px solid var(--cm-line);
}
.side-bottom.stacked {
    flex-direction: column;
}
.bottom-btn {
    width: 34px;
    height: 34px;
    border-radius: var(--cm-radius);
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    transition: background 0.15s, color 0.15s;
}
.bottom-btn:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.bottom-btn.active {
    color: var(--cm-accent-text);
    background: var(--cm-green-soft);
}

/* ===== 歌单右键菜单 ===== */
.ctx-mask {
    position: fixed;
    inset: 0;
    z-index: 340;
}
.ctx-menu {
    position: fixed;
    width: 150px;
    padding: 5px;
    border-radius: var(--cm-radius);
    background: var(--cm-menu-bg);
    border: 1px solid var(--cm-line);
    box-shadow: 0 12px 32px rgba(10, 16, 26, 0.22);
    animation: ctxIn 0.12s ease;
}
@keyframes ctxIn {
    from { opacity: 0; transform: scale(0.97); }
}
.ctx-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    height: 32px;
    padding: 0 10px;
    border-radius: var(--cm-radius);
    font-size: var(--type-body);
    color: var(--cm-text);
    text-align: left;
    transition: background 0.12s, color 0.12s;
}
.ctx-item:hover {
    background: var(--cm-bg-hover);
}
.ctx-item svg {
    flex: 0 0 auto;
    color: var(--cm-text-3);
}
.ctx-item:hover svg {
    color: var(--cm-accent-text);
}
.ctx-item.danger {
    color: #e05454;
}
.ctx-item.danger:hover {
    background: rgba(224, 84, 84, 0.1);
}
.ctx-item.danger svg {
    color: #e05454;
}
.ctx-sep {
    height: 1px;
    margin: 4px 6px;
    background: var(--cm-line);
}

</style>
