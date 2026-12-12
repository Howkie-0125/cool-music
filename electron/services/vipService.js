// electron/services/vipService.js —— 每日会员领取（后台自动 + 登录触发 + 手动兜底）
//
// 三条触发路径：
//   1. 定时：每天 00:01 自动领取（跨天计时器，休眠唤醒后补跑）
//   2. 登录：拿到 token 后自动领取一次
//   3. 手动：界面「立即领取」按钮，走 IPC 直接调用
//
// 领取协议（与 MoeKoeMusic 一致，概念版 lite 平台）：
//   POST /youth/day/vip          receive_day=YYYY-MM-DD   → 1 天畅听 VIP
//   POST /youth/day/vip/upgrade                           → 升级概念版 VIP
import store from '../store.js';

const API_BASE = () => global.__COOL_API_BASE__ || 'http://127.0.0.1:6521';

const pad = (n) => String(n).padStart(2, '0');
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

let timer = null;
let retryTimer = null;
let claiming = false;

const log = (...args) => console.log('[vip]', ...args);

const authCookie = () => {
    const auth = store.get('auth');
    if (!auth?.token) return null;
    const dev = store.get('device') || {};
    return {
        token: auth.token,
        userid: auth.userid,
        dfid: auth.dfid || dev.uuid,
        KUGOU_API_GUID: dev.uuid,
        KUGOU_API_MID: dev.mid,
        KUGOU_API_DEV: dev.dev,
        KUGOU_API_MAC: dev.mac
    };
};

const callApi = async (pathname, body = {}) => {
    const cookie = authCookie();
    if (!cookie) throw new Error('未登录');
    const params = new URLSearchParams();
    Object.entries(body).forEach(([k, v]) => params.append(k, v));
    const url = `${API_BASE()}${pathname}?${params.toString()}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `token=${cookie.token};userid=${cookie.userid};dfid=${cookie.dfid}`,
            'X-Device': JSON.stringify(cookie)
        },
        body: JSON.stringify({ ...body, cookie, __noCache: Date.now() })
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    const code = json?.error_code ?? json?.errcode ?? json?.data?.error_code ?? 0;
    return { ok: res.ok && json?.status === 1, status: json?.status, code: Number(code), raw: json };
};

// 记录所在日期（老记录可能没有 date 字段，用 time 反推）
const recordDate = (h) => {
    if (h?.date) return h.date;
    const t = h?.time ? new Date(h.time) : null;
    return t && !isNaN(t.getTime()) ? todayKey(t) : '';
};

// 每天只保留一条记录：成功的那条
//   - 成功：覆盖当天已有记录（不管之前失败几次）
//   - 失败：当天已有成功记录就不再追加，避免重试刷屏
// 顺带把历史里同一天的重复项归并掉（老版本会攒下多条）
const record = (entry) => {
    const vip = store.get('vip');
    const history = Array.isArray(vip.history) ? vip.history : [];
    const date = entry.date || todayKey();
    const now = new Date().toISOString();
    const item = { ...entry, date, time: now };

    // 按日期归并，成功优先
    const byDate = new Map();
    for (const h of history) {
        const d = recordDate(h) || '未知';
        const prev = byDate.get(d);
        if (!prev || (!prev.ok && h.ok)) byDate.set(d, h);
    }

    if (item.ok) {
        byDate.set(date, item);
    } else if (!byDate.get(date)?.ok) {
        // 今天还没成功：留最近一次失败，便于排查
        byDate.set(date, item);
    }

    const next = Array.from(byDate.values())
        .sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))
        .slice(0, 30);

    store.merge('vip', {
        lastResult: item,
        history: next,
        ...(entry.ok ? { lastClaimDate: date } : {})
    });
    return entry;
};

/**
 * 领取当天会员
 * @param {{ source?: 'auto'|'login'|'manual', retry?: boolean }} opts
 */
export const claimVip = async (opts = {}) => {
    const { source = 'manual', retry = true } = opts;
    if (claiming) return { ok: false, message: '正在领取中，请稍候', busy: true };

    if (!authCookie()) {
        return record({ ok: false, source, message: '未登录，无法领取', date: todayKey(), needLogin: true });
    }

    claiming = true;
    const date = todayKey();
    try {
        log(`开始领取 (${source}) ${date}`);
        const res = await callApi('/youth/day/vip', { receive_day: date });

        // 131001: 今天已领过    20028: 账号风控
        if (res.code === 131001) {
            claiming = false;
            return record({ ok: true, source, message: '今天已经领过了', hours: 24, date, already: true });
        }
        if (!res.ok) {
            if (res.code === 20028) {
                claiming = false;
                return record({ ok: false, source, message: '账号被风控，请稍后手动重试', code: res.code, date });
            }
            claiming = false;
            const entry = record({ ok: false, source, message: `领取失败（错误码 ${res.code || '未知'}）`, code: res.code, date });
            if (retry) scheduleRetry(source);
            return entry;
        }

        // 升级概念版 VIP（拿不到就算了，不影响主流程）
        let upgraded = false;
        try {
            const up = await callApi('/youth/day/vip/upgrade');
            upgraded = !!up.ok;
        } catch (e) {
            log('升级失败（忽略）', e?.message);
        }

        claiming = false;
        const hours = res.raw?.data?.award_vip_hour || 24;
        return record({
            ok: true,
            source,
            message: `领取成功，获得 ${hours} 小时畅听 VIP${upgraded ? '，已升级概念版 VIP' : ''}`,
            hours,
            upgraded,
            date
        });
    } catch (e) {
        claiming = false;
        const entry = record({ ok: false, source, message: `网络异常：${e?.message || e}`, date });
        if (retry) scheduleRetry(source);
        return entry;
    }
};

// 失败后自动重试：每 10 分钟一次，当天最多 5 次（保底方案的第一层）
const scheduleRetry = (source) => {
    if (retryTimer) return;
    let attempt = 0;
    const MAX = 5;
    const wait = 10 * 60 * 1000;
    retryTimer = setInterval(async () => {
        attempt += 1;
        const vip = store.get('vip');
        if (vip.lastClaimDate === todayKey() || attempt > MAX) {
            clearInterval(retryTimer);
            retryTimer = null;
            return;
        }
        log(`自动重试第 ${attempt} 次`);
        await claimVip({ source: `retry#${attempt}`, retry: attempt < MAX });
        if (store.get('vip').lastClaimDate === todayKey()) {
            clearInterval(retryTimer);
            retryTimer = null;
        }
    }, wait);
};

// 计算到下一次 00:01 的毫秒数
const msUntilNext = (hour = 0, minute = 1) => {
    const now = new Date();
    const target = new Date(now);
    target.setHours(hour, minute, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    return target - now;
};

// 是否已过今天的 00:01（当天可以开始领）
const claimWindowOpen = () => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 1, 0, 0);
    return now >= start;
};

// 定时器：精确的 00:01 触发
const armTimer = () => {
    if (timer) clearTimeout(timer);
    const wait = msUntilNext(0, 1);
    const next = new Date(Date.now() + wait);
    log(`下次自动领取时间：${next.toLocaleString('zh-CN')}`);
    timer = setTimeout(async () => {
        timer = null;
        await maybeClaim('auto');
        armTimer();
    }, wait);
};

// 长定时器在系统休眠后可能不准，用 60 秒看门狗兜底：
// 只要「今天还没领 + 已过 00:01 + 已登录」就补一次
let watchdog = null;
const startWatchdog = () => {
    if (watchdog) return;
    watchdog = setInterval(() => {
        if (!claimWindowOpen()) return;
        const vip = store.get('vip');
        if (vip.enabled === false) return;
        if (vip.lastClaimDate === todayKey()) return;
        if (!authCookie()) return;
        log('看门狗发现今天还没领，触发补领');
        maybeClaim('watchdog');
    }, 60 * 1000);
    if (watchdog.unref) watchdog.unref();
};

const maybeClaim = async (source) => {
    const vip = store.get('vip');
    if (vip.enabled === false) return;
    if (!claimWindowOpen()) return;
    if (vip.lastClaimDate === todayKey()) return;
    if (!authCookie()) return;
    await claimVip({ source });
};

// 应用启动：如果今天还没领且已登录，补一次；然后挂上 00:01 定时器
export const startVipScheduler = async () => {
    const vip = store.get('vip');
    if (vip.enabled === false) return { armed: false, reason: '已关闭自动领取' };
    armTimer();
    startWatchdog();
    if (authCookie() && vip.lastClaimDate !== todayKey() && claimWindowOpen()) {
        log('启动补领今天的会员');
        setTimeout(() => claimVip({ source: 'auto' }), 3000);
    }
    return { armed: true, next: new Date(Date.now() + msUntilNext(0, 1)).toISOString() };
};

export const stopVipScheduler = () => {
    if (timer) clearTimeout(timer);
    if (retryTimer) clearInterval(retryTimer);
    if (watchdog) clearInterval(watchdog);
    timer = null;
    retryTimer = null;
    watchdog = null;
};

export const getVipStatus = () => {
    const vip = store.get('vip');
    const next = new Date(Date.now() + msUntilNext(0, 1));
    return {
        ...vip,
        today: todayKey(),
        claimedToday: vip.lastClaimDate === todayKey(),
        nextRunAt: next.toISOString(),
        nextRunLocal: next.toLocaleString('zh-CN', { hour12: false }),
        loggedIn: !!authCookie()
    };
};

export const setVipEnabled = (enabled) => {
    store.merge('vip', { enabled: !!enabled });
    if (enabled) startVipScheduler();
    else stopVipScheduler();
    return getVipStatus();
};

export default { claimVip, startVipScheduler, stopVipScheduler, getVipStatus, setVipEnabled };
