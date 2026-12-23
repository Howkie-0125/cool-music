import { defineStore } from 'pinia';
import api from '@/utils/api';
import { usePlayerStore } from './player';
import { usePlaylistStore } from './playlist';

const bridge = typeof window !== 'undefined' ? window.cool : null;
// 扫码请求序号：关闭弹窗/切回手机号后，让仍在途中的二维码请求结果作废
let qrSeq = 0;

// 后端错误字段可能是 string / object / array，统一转成可读文案，避免出现 [object Object]
const pickError = (payload, fallback = '操作失败') => {
    if (!payload || typeof payload !== 'object') return String(payload || fallback);

    const candidates = [
        payload.error_msg,
        payload.error,
        payload.msg,
        payload.message,
        payload.data?.error_msg,
        payload.data?.error,
        payload.data?.msg,
        payload.data
    ];

    for (const c of candidates) {
        if (!c) continue;
        if (typeof c === 'string' && c.trim() && c !== '[object Object]') return c.trim();
        if (typeof c === 'number') return `错误码 ${c}`;
        if (typeof c === 'object') {
            // 对象里再挑一层可读字段
            const inner = c.error_msg || c.error || c.msg || c.message || c.desc || c.tip;
            if (typeof inner === 'string' && inner.trim()) return inner.trim();
            // 实在没有再 JSON 化，至少不是 [object Object]
            try {
                const str = JSON.stringify(c);
                if (str && str !== '{}' && str.length < 200) return str;
            } catch { /* ignore */ }
        }
    }

    // 有错误码时给出可定位的提示
    const code = payload.error_code ?? payload.errcode ?? payload.code;
    if (code) return `${fallback}（错误码 ${code}）`;
    return fallback;
};

// 常见登录错误码 → 友好文案
const LOGIN_ERROR_HINTS = {
    20010: '验证码错误或已过期，请重新获取',
    20011: '验证码错误，请检查后重试',
    20012: '验证码已过期，请重新获取',
    20013: '手机号未注册或未绑定酷狗账号',
    20020: '验证码已过期，请重新获取',
    20021: '验证码错误，请检查后重试',
    20028: '账号存在安全风险，请稍后重试或在官方客户端登录',
    30001: '手机号格式不正确',
    34182: '验证码错误或已失效，请重新获取',
    34175: '该手机号绑定了多个酷狗账号，请选择要登录的账号',
    30799: '手机号当天操作次数达到上限，请明天再试',
    131001: '该账号今天已领取过会员'
};

const friendlyLoginError = (payload, fallback = '登录失败') => {
    const code = payload?.error_code ?? payload?.errcode ?? payload?.code ?? payload?.data?.error_code;
    if (code && LOGIN_ERROR_HINTS[code]) return LOGIN_ERROR_HINTS[code];
    return pickError(payload, fallback);
};

// 手机号绑定多个酷狗账号时，接口会返回 data.info_list，需要用户选择其中一个 userid 再登录
const extractAccountList = (payload) => {
    const raw = payload?.data?.info_list || payload?.data?.infoList
        || payload?.info_list || payload?.infoList || [];
    if (!Array.isArray(raw)) return [];
    return raw
        .map((a) => ({
            userid: a?.userid ?? a?.user_id ?? a?.uid ?? '',
            nickname: a?.nickname || a?.user_name || a?.name || '',
            avatar: a?.pic || a?.avatar || '',
            grade: a?.p_grade ?? a?.grade ?? ''
        }))
        .filter((a) => a.userid);
};

// 将多账号登录返回的扁平数据规整为统一的用户信息
const normalizeLoginUser = (res) => {
    const cookieStr = (res?.cookie || []).join(';');
    const pick = (key) => new RegExp(`${key}=([^;]+)`).exec(cookieStr)?.[1] || '';
    const d = res?.data || {};
    return {
        token: pick('token') || d.token || '',
        userid: pick('userid') || d.userid || '',
        dfid: pick('dfid') || d.dfid || '',
        nickname: d.nickname || d.username || '',
        avatar: d.pic || d.avatar || '',
        vip_type: d.vip_type || 0
    };
};

export const useAuthStore = defineStore('auth', {
    state: () => ({
        user: null,        // { userid, nickname, avatar, vipType }
        token: '',
        dfid: '',
        vip: null,         // { claimedToday, lastResult, nextRunLocal, ... }
        claiming: false,
        qr: { key: '', image: '', status: 0, tip: '', loading: false },
        qrTimer: null,
        // 手机号登录
        phone: { mobile: '', code: '', sending: false, countdown: 0, tip: '', error: '', loading: false, accounts: [] },
        phoneTimer: null
    }),
    getters: {
        isLogin: (s) => !!s.token,
        vipText: (s) => {
            if (!s.vip) return '';
            if (s.vip.claimedToday) return '今日会员已领取';
            return '今日会员未领取';
        }
    },
    actions: {
        async init() {
            // token 只保存在主进程，这里通过 IPC 取回来做展示与请求头
            if (!bridge) return;
            const saved = await bridge.auth.get();
            if (saved?.hasToken) {
                this.token = await bridge.auth.token();
                this.user = {
                    userid: saved.userid,
                    nickname: saved.nickname,
                    avatar: saved.avatar,
                    vipType: saved.vipType || 0
                };
                this.dfid = saved.dfid || '';
                this.syncToStorage();
                this.refreshVip();
            }
        },

        syncToStorage() {
            localStorage.setItem('cm.auth', JSON.stringify({
                token: this.token,
                userid: this.user?.userid || '',
                dfid: this.dfid
            }));
        },

        async loginSuccess(data) {
            this.token = data.token || '';
            this.dfid = data.dfid || '';
            this.user = {
                userid: data.userid,
                nickname: data.nickname || 'Cool 用户',
                avatar: data.avatar || '',
                vipType: data.vip_type || data.vipType || 0
            };
            this.syncToStorage();

            if (bridge) {
                await bridge.auth.save({
                    token: this.token,
                    userid: this.user.userid,
                    dfid: this.dfid,
                    nickname: this.user.nickname,
                    avatar: this.user.avatar,
                    vipType: this.user.vipType
                });
                // 登录后自动领取今日会员
                const result = await bridge.auth.onLoginClaim();
                this.$patch({ vip: await bridge.vip.status() });
                this.lastLoginClaim = result;
            }
            return this.user;
        },

        async logout() {
            this.token = '';
            this.user = null;
            localStorage.removeItem('cm.auth');
            // 清空播放栏、播放队列与歌单缓存，避免退出后还显示/播放上一个账号的歌曲。
            // 同步执行，避免 await 之后被其他保存逻辑把记录写回去。
            try { usePlayerStore().resetPlayback(); } catch { /* 播放器未初始化时忽略 */ }
            try { usePlaylistStore().reset(); } catch { /* ignore */ }
            if (bridge) await bridge.auth.clear();
        },

        async refreshVip() {
            if (!bridge) return;
            const status = await bridge.vip.status();
            // 保留已算出的到期时间，避免被 status 覆盖掉
            this.vip = { ...status, endTime: this.vip?.endTime || '' };
            await this.refreshVipDetail();
        },

        // 拉会员到期时间（/user/vip/detail 的 busi_vip[].vip_end_time）
        async refreshVipDetail() {
            if (!this.isLogin) return;
            try {
                const res = await api.vipDetail();
                const busi = res?.data?.busi_vip || [];
                const active = busi.filter((b) => Number(b.is_vip) === 1 && b.vip_end_time);
                // 取最晚的到期时间
                const latest = active
                    .map((b) => new Date(String(b.vip_end_time).replace(/-/g, '/')))
                    .filter((d) => !isNaN(d.getTime()) && d > new Date())
                    .sort((a, b) => b - a)[0];

                this.vip = { ...(this.vip || {}), endTime: latest ? latest.toISOString() : '' };
                if (this.user) {
                    this.user = {
                        ...this.user,
                        vipType: active.length > 0 ? 1 : Number(res?.data?.vip_type || 0),
                        vipEndTime: latest ? latest.toISOString() : ''
                    };
                }
            } catch {
                /* 静默：到期时间拿不到不影响主流程 */
            }
        },

        async claimVip(source = 'manual') {
            if (!bridge) return { ok: false, message: '仅桌面端可领取' };
            if (!this.isLogin) return { ok: false, message: '请先登录' };
            this.claiming = true;
            try {
                const result = await bridge.vip.claim({ source });
                this.vip = await bridge.vip.status();
                return result;
            } finally {
                this.claiming = false;
            }
        },

        async toggleVipAuto(enabled) {
            if (!bridge) return;
            this.vip = await bridge.vip.setEnabled(enabled);
        },

        // 扫码登录
        async startQrLogin() {
            clearInterval(this.qrTimer);
            const seq = ++qrSeq;
            this.qr = { key: '', image: '', status: 0, tip: '', loading: true };
            const timeout = (ms) => new Promise((_, reject) => {
                setTimeout(() => reject(new Error('timeout')), ms);
            });
            try {
                const [keyRes, created] = await Promise.race([
                    (async () => {
                        const k = await api.qrKey();
                        if (k?.status !== 1) throw new Error(pickError(k, '二维码获取失败'));
                        const c = await api.qrCreate(k.data.qrcode);
                        return [k, c];
                    })(),
                    timeout(12000)
                ]);
                const key = keyRes?.data?.qrcode || '';
                const image = created?.data?.base64 || '';
                if (!key || !image) throw new Error('二维码生成失败');
                if (seq !== qrSeq) return;
                this.qr = { key, image, status: 0, tip: '', loading: false };
                this.pollQr();
            } catch (e) {
                if (seq !== qrSeq) return;
                // 加载失败或超时：清空二维码，由界面显示「获取二维码」按钮
                const msg = e?.message === 'timeout'
                    ? '二维码加载超时，请点击下方按钮重试'
                    : pickError(e, '二维码加载失败，请点击下方按钮重试');
                this.qr = { key: '', image: '', status: 0, tip: msg, loading: false };
            }
        },

        pollQr() {
            clearInterval(this.qrTimer);
            this.qrTimer = setInterval(async () => {
                try {
                    const res = await api.qrCheck(this.qr.key);
                    if (res?.status !== 1) return;
                    const st = res.data?.status;
                    this.qr.status = st;
                    if (st === 2) this.qr.tip = `已扫码，请在手机上确认（${res.data.nickname || ''}）`;
                    if (st === 0) {
                        // 过期后清掉二维码图，界面回退到「获取二维码」按钮
                        this.qr.image = '';
                        this.qr.key = '';
                        this.qr.tip = '二维码已过期，请重新获取';
                        clearInterval(this.qrTimer);
                    }
                    if (st === 4) {
                        clearInterval(this.qrTimer);
                        const cookieStr = (res.cookie || []).join(';');
                        const token = /token=([^;]+)/.exec(cookieStr)?.[1] || res.data?.token || '';
                        const userid = /userid=([^;]+)/.exec(cookieStr)?.[1] || res.data?.userid || '';
                        const dfid = /dfid=([^;]+)/.exec(cookieStr)?.[1] || '';
                        await this.loginSuccess({
                            token,
                            userid,
                            nickname: res.data?.nickname,
                            avatar: res.data?.pic,
                            vip_type: res.data?.vip_type,
                            dfid
                        });
                    }
                } catch {
                    /* 静默重试 */
                }
            }, 1500);
        },

        stopQr() {
            qrSeq += 1;
            clearInterval(this.qrTimer);
            this.qr = { key: '', image: '', status: 0, tip: '', loading: false };
        },

        // ===== 手机号验证码登录 =====
        async sendCode(mobile) {
            const m = String(mobile || this.phone.mobile || '').trim();
            if (!/^1\d{10}$/.test(m)) {
                this.phone.error = '请输入正确的 11 位手机号';
                return { ok: false };
            }
            if (this.phone.countdown > 0 || this.phone.sending) return { ok: false };

            this.phone.sending = true;
            this.phone.error = '';
            try {
                const res = await api.sendCaptcha(m);
                if (res?.status !== 1) {
                    const code = res?.error_code ?? res?.errcode ?? res?.code;
                    const msg = (code && LOGIN_ERROR_HINTS[code]) || pickError(res, '验证码发送失败');
                    const err = new Error(msg);
                    err.code = code;
                    throw err;
                }

                this.phone.mobile = m;
                this.phone.tip = '验证码已发送，请查看短信';
                this.phone.countdown = 60;
                clearInterval(this.phoneTimer);
                this.phoneTimer = setInterval(() => {
                    this.phone.countdown -= 1;
                    if (this.phone.countdown <= 0) {
                        clearInterval(this.phoneTimer);
                        this.phoneTimer = null;
                    }
                }, 1000);
                return { ok: true };
            } catch (e) {
                let msg = e?.message || pickError(e, '验证码发送失败，请稍后重试');
                // 未注册的酷狗账号无法获取登录验证码：给出明确提示，不发送短信
                if (e?.code === 20013 || /未注册|未绑定|手机号不存在|账号不存在|用户不存在/.test(msg)) {
                    msg = '该手机号尚未注册酷狗账号，无法获取验证码，请先在酷狗音乐 App 注册后再登录';
                }
                this.phone.error = msg;
                this.phone.error = this.phone.error === '[object Object]' ? '验证码发送失败，请稍后重试' : this.phone.error;
                return { ok: false, message: this.phone.error };
            } finally {
                this.phone.sending = false;
            }
        },

        async loginByPhone(mobile, code, userid = '') {
            const m = String(mobile || this.phone.mobile || '').trim();
            const c = String(code || this.phone.code || '').trim();
            const uid = String(userid || '').trim();
            if (!/^1\d{10}$/.test(m)) {
                this.phone.error = '请输入正确的手机号';
                return { ok: false };
            }
            if (!c) {
                this.phone.error = '请输入短信验证码';
                return { ok: false };
            }

            this.phone.loading = true;
            this.phone.error = '';
            try {
                const res = await api.loginCellphone(m, c, uid || undefined);
                if (res?.status !== 1) {
                    const code = res?.error_code ?? res?.errcode ?? res?.code ?? res?.data?.error_code;
                    const accounts = extractAccountList(res);
                    // 一个手机号绑定了多个酷狗账号：返回账号列表让用户选择后再登录
                    if (Number(code) === 34175 && accounts.length) {
                        this.phone.accounts = accounts;
                        this.phone.tip = '';
                        this.phone.error = '';
                        return { ok: false, needSelect: true, accounts };
                    }
                    const err = new Error(friendlyLoginError(res, '登录失败'));
                    err.code = code;
                    err.payload = res;
                    throw err;
                }

                // 从 Set-Cookie 或响应体里取 token / userid
                const info = normalizeLoginUser(res);
                const token = info.token;
                const userid = info.userid;
                const dfid = info.dfid;

                if (!token) throw new Error('登录成功但未拿到 token，请重试');

                await this.loginSuccess({
                    token,
                    userid,
                    nickname: info.nickname || m,
                    avatar: info.avatar,
                    vip_type: info.vip_type,
                    dfid
                });
                this.phone.tip = '';
                this.phone.accounts = [];
                this.phone.countdown = 0;
                clearInterval(this.phoneTimer);
                return { ok: true };
            } catch (e) {
                const code = e?.code ?? e?.payload?.error_code ?? e?.payload?.errcode ?? e?.payload?.code;
                let msg = friendlyLoginError(e?.payload || e, '登录失败，请检查验证码');
                if (e?.message && !e?.payload) msg = e.message || msg;
                // 34175 但没有拿到账号列表：提示改用扫码登录，避免只显示一个错误码
                if (Number(code) === 34175) {
                    msg = '该手机号绑定了多个酷狗账号，未获取到账号列表，请改用扫码登录';
                }
                this.phone.error = msg === '[object Object]' ? '登录失败，请检查验证码' : msg;
                return { ok: false, message: this.phone.error };
            } finally {
                this.phone.loading = false;
            }
        },

        resetPhone() {
            clearInterval(this.phoneTimer);
            this.phone = { mobile: '', code: '', sending: false, countdown: 0, tip: '', error: '', loading: false, accounts: [] };
        },

        // 从多账号选择界面返回手机号表单
        clearPhoneAccounts() {
            this.phone.accounts = [];
            this.phone.error = '';
        }
    }
});

export default useAuthStore;
