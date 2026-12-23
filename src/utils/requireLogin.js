// src/utils/requireLogin.js —— 未登录操作统一提示并打开登录弹窗
import { useAuthStore } from '@/stores/auth';

let lastPromptAt = 0;

// 只读判断当前是否已登录（不触发弹窗）
export const isLoggedIn = () => {
    try { return !!useAuthStore().isLogin; } catch { return false; }
};

// 已登录返回 true；未登录时给出 Toast 提示并弹出登录框，返回 false。
// 短时间内的重复触发只提示一次，避免批量点击时 Toast 被刷屏。
export const requireLogin = (message = '登录后才能播放和切换歌曲') => {
    const auth = useAuthStore();
    if (auth.isLogin) return true;
    if (typeof window === 'undefined') return false;
    const now = Date.now();
    if (now - lastPromptAt > 800) {
        lastPromptAt = now;
        window.dispatchEvent(new CustomEvent('cool:vip-result', {
            detail: {
                ok: false,
                kind: 'info',
                title: '请先登录',
                message,
                duration: 2600
            }
        }));
    }
    window.dispatchEvent(new CustomEvent('cool:open-login'));
    return false;
};

export default requireLogin;
