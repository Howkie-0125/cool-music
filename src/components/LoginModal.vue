<template>
    <teleport to="body">
        <transition name="modal">
            <div v-if="visible" class="login-modal" @click.self="close">
                <div class="lm-box">
                    <!-- 关闭 -->
                    <button class="lm-close" title="关闭" @click="close">
                        <svg viewBox="0 0 24 24" width="16" height="16">
                            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                        </svg>
                    </button>

                    <!-- 左：品牌侧 -->
                    <div class="lm-side">
                        <img class="lm-logo" :src="logoSrc" alt="Cool Music" />
                        <h2>登录 Cool Music</h2>
                        <p>登录后自动领取每日会员</p>
                        <ul class="lm-list">
                            <li>每天 00:01 自动领取 1 天 VIP</li>
                            <li>登录即刻到账，无需手动操作</li>
                            <li>无损音质与更高码率</li>
                        </ul>
                    </div>

                    <!-- 右：登录方式 -->
                    <div class="lm-main">
                        <div class="login-tabs">
                            <button class="tab" :class="{ on: mode === 'phone' }" @click="switchMode('phone')">手机号登录</button>
                            <button class="tab" :class="{ on: mode === 'qr' }" @click="switchMode('qr')">扫码登录</button>
                        </div>

                        <!-- 扫码 -->
                        <div v-if="mode === 'qr'" class="qr-pane">
                            <div class="qr-box">
                                <img v-if="auth.qr.image" :src="auth.qr.image" class="qr-img" alt="扫码登录" />
                                <div v-else-if="auth.qr.loading" class="qr-empty">
                                    <span class="qr-loading">二维码加载中…</span>
                                </div>
                                <div v-else class="qr-empty">
                                    <button class="qr-start" @click="startQr">获取二维码</button>
                                </div>
                                <div v-if="auth.qr.tip" class="qr-tip">{{ auth.qr.tip }}</div>
                            </div>
                            <button v-if="auth.qr.image" class="qr-refresh" @click="startQr">刷新二维码</button>
                        </div>

                        <!-- 手机号验证码 -->
                        <div v-else class="phone-pane">
                            <!-- 手机号绑定多个酷狗账号：让用户选择要登录的账号 -->
                            <div v-if="auth.phone.accounts.length" class="account-select">
                                <p class="as-tip">该手机号绑定了多个酷狗账号，请选择要登录的账号</p>
                                <button
                                    v-for="acc in auth.phone.accounts"
                                    :key="acc.userid"
                                    class="as-item"
                                    :disabled="auth.phone.loading"
                                    @click="pickAccount(acc)"
                                >
                                    <img v-if="acc.avatar" :src="proxyImage(acc.avatar)" class="as-avatar" alt="" />
                                    <span v-else class="as-avatar ph">{{ (acc.nickname || '?').slice(0, 1) }}</span>
                                    <span class="as-meta">
                                        <span class="as-name ellipsis">{{ acc.nickname || '未命名用户' }}</span>
                                        <span class="as-sub ellipsis">UID {{ acc.userid }}<template v-if="acc.grade"> · Lv {{ acc.grade }}</template></span>
                                    </span>
                                    <svg viewBox="0 0 24 24" width="14" height="14" class="as-arrow"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                                </button>
                                <button class="as-back" :disabled="auth.phone.loading" @click="auth.clearPhoneAccounts()">返回重填手机号</button>
                            </div>

                            <template v-else>
                            <div class="ph-field">
                                <span class="ph-prefix">+86</span>
                                <input
                                    ref="phoneInput"
                                    v-model="phoneMobile"
                                    class="ph-input"
                                    type="tel"
                                    maxlength="11"
                                    placeholder="请输入手机号"
                                    @keydown.enter="sendCode"
                                />
                            </div>

                            <div class="ph-field">
                                <input
                                    v-model="phoneCode"
                                    class="ph-input"
                                    type="text"
                                    maxlength="6"
                                    placeholder="短信验证码"
                                    @keydown.enter="loginPhone"
                                />
                                <button class="ph-send" :disabled="auth.phone.countdown > 0 || auth.phone.sending" @click="sendCode">
                                    {{ codeBtnText }}
                                </button>
                            </div>

                            <div v-if="auth.phone.error" class="ph-error">{{ auth.phone.error }}</div>
                            <div v-else-if="auth.phone.tip" class="ph-tip">{{ auth.phone.tip }}</div>

                            <button class="ph-login" :disabled="auth.phone.loading" @click="loginPhone">
                                {{ auth.phone.loading ? '登录中…' : '登录' }}
                            </button>
                            </template>
                        </div>
                    </div>
                </div>
            </div>
        </transition>
    </teleport>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useAuthStore } from '@/stores/auth';
import { usePlaylistStore } from '@/stores/playlist';
import { proxyImage } from '@/utils/api';
import logoWhite from '@/assets/mark-white.svg';

const props = defineProps({ visible: { type: Boolean, default: false } });
const emit = defineEmits(['close', 'logged-in']);

const auth = useAuthStore();
const playlistStore = usePlaylistStore();

const mode = ref('phone');
const phoneMobile = ref('');
const phoneCode = ref('');
const phoneInput = ref(null);

// 左侧品牌面板固定深色（对齐飞牛音乐登录页），因此始终用白色 logo
const logoSrc = computed(() => logoWhite);

const codeBtnText = computed(() => {
    if (auth.phone.sending) return '发送中';
    if (auth.phone.countdown > 0) return `${auth.phone.countdown}s`;
    return '获取验证码';
});

const close = () => emit('close');

const switchMode = (m) => {
    mode.value = m;
    if (m === 'qr') {
        auth.resetPhone();
        // 首次点二维码页签自动加载；只在失败/超时或过期后才需要手动点「获取二维码」
        if (!auth.qr.image && !auth.qr.loading) startQr();
    } else {
        auth.stopQr();
    }
};

const startQr = () => {
    auth.startQrLogin().catch(() => {});
};

const sendCode = async () => {
    await auth.sendCode(phoneMobile.value);
};

const loginPhone = async () => {
    const r = await auth.loginByPhone(phoneMobile.value, phoneCode.value);
    if (r.ok) {
        await playlistStore.load();
        await auth.refreshVip();
        emit('logged-in');
        close();
    }
};

// 多账号选择：用选中的 userid 重新发起手机号登录
const pickAccount = async (acc) => {
    const r = await auth.loginByPhone(phoneMobile.value || auth.phone.mobile, phoneCode.value, acc.userid);
    if (r.ok) {
        await playlistStore.load();
        await auth.refreshVip();
        emit('logged-in');
        close();
    }
};

// 扫码成功也自动关弹窗
watch(() => auth.isLogin, async (v) => {
    if (v) {
        await playlistStore.load();
        await auth.refreshVip();
        emit('logged-in');
        close();
    }
});

const onKey = (e) => {
    if (e.key === 'Escape' && props.visible) close();
};

// 每次打开登录弹窗都先回到手机号输入，避免残留上次的扫码页
watch(() => props.visible, (v) => {
    if (v) {
        mode.value = 'phone';
        auth.resetPhone();
        auth.stopQr();
        nextTick(() => phoneInput.value?.focus());
    }
});

onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => {
    window.removeEventListener('keydown', onKey);
    auth.stopQr();
    auth.resetPhone();
});
</script>

<style scoped>
.login-modal {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    place-items: center;
    background: rgba(12, 16, 22, 0.42);
    backdrop-filter: blur(3px);
}

.lm-box {
    position: relative;
    width: 720px;
    max-width: calc(100vw - 64px);
    display: flex;
    border-radius: var(--cm-radius-lg);
    /* 使用不透明底色：半透明会让右侧输入区的背景内容透出来，影响输入体验 */
    background: var(--cm-login-bg, #ffffff);
    border: 1px solid var(--cm-login-line, rgba(22, 22, 26, 0.08));
    box-shadow: 0 24px 64px rgba(10, 16, 26, 0.28);
    overflow: hidden;
    animation: pop 0.18s ease;
}
@keyframes pop {
    from { transform: scale(0.97); opacity: 0.6; }
}

.lm-close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    z-index: 2;
}
.lm-close:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}

/* 左侧品牌区 */
.lm-side {
    width: 280px;
    flex: 0 0 280px;
    padding: 34px 28px;
    background: linear-gradient(160deg, #241f36 0%, #14121b 100%);
    display: flex;
    flex-direction: column;
    justify-content: center;
}
.lm-logo {
    width: 42px;
    height: 42px;
    object-fit: contain;
    margin-bottom: 16px;
}
.lm-side h2 {
    margin: 0 0 6px;
    font-size: var(--type-title2);
    font-weight: 700;
    color: #fff;
}
.lm-side p {
    margin: 0 0 18px;
    font-size: var(--type-callout);
    color: rgba(255, 255, 255, 0.72);
}
.lm-list {
    margin: 0;
    padding-left: 16px;
    font-size: var(--type-callout);
    color: rgba(255, 255, 255, 0.72);
    line-height: 2;
}

/* 右侧登录区 */
.lm-main {
    flex: 1;
    min-width: 0;
    padding: 30px 32px 32px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    background: var(--cm-login-bg, #ffffff);
}

.login-tabs {
    display: flex;
    background: var(--cm-login-tabs-bg, #f1f0f5);
    border-radius: var(--cm-radius);
    padding: 3px;
}
.login-tabs .tab {
    flex: 1;
    height: 30px;
    border-radius: var(--cm-radius);
    font-size: var(--type-body);
    color: var(--cm-text-2);
    transition: background 0.15s, color 0.15s;
}
.login-tabs .tab.on {
    background: var(--cm-login-tab-on, #ffffff);
    color: var(--cm-accent-text);
    font-weight: 600;
    box-shadow: 0 1px 5px rgba(20, 30, 45, 0.1);
}

.qr-pane {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding-top: 6px;
}
.qr-box {
    width: 190px;
    height: 190px;
    border-radius: var(--cm-radius-lg);
    background: var(--cm-bg);
    border: 1px solid var(--cm-line);
    display: grid;
    place-items: center;
    overflow: hidden;
}
.qr-img {
    width: 168px;
    height: 168px;
}
.qr-empty {
    text-align: center;
}
.qr-loading {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.qr-start {
    height: 34px;
    padding: 0 18px;
    border-radius: 17px;
    font-size: var(--type-body);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
}
.qr-start:hover {
    background: var(--cm-green-hover);
}
.qr-tip {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    margin-top: 6px;
    text-align: center;
    padding: 0 6px;
}
.qr-refresh {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.qr-refresh:hover {
    color: var(--cm-accent-text);
}

.phone-pane {
    display: flex;
    flex-direction: column;
    gap: 11px;
    padding-top: 4px;
}
.ph-field {
    display: flex;
    align-items: center;
    height: 40px;
    padding: 0 13px;
    border-radius: var(--cm-radius);
    /* 输入框始终不透明，聚焦时只改边框与阴影 */
    background: var(--cm-login-field-bg, #f5f4f9);
    border: 1px solid var(--cm-login-line, rgba(22, 22, 26, 0.08));
    transition: border-color 0.15s, box-shadow 0.15s;
}
.ph-field:focus-within {
    background: var(--cm-login-field-focus-bg, #ffffff);
    border-color: var(--cm-green);
    box-shadow: 0 0 0 3px var(--cm-green-soft);
}
.ph-prefix {
    font-size: var(--type-body);
    color: var(--cm-text-3);
    padding-right: 9px;
    margin-right: 9px;
    border-right: 1px solid var(--cm-line);
    height: 17px;
    line-height: 17px;
}
.ph-input {
    flex: 1;
    min-width: 0;
    font-size: var(--type-headline);
    color: var(--cm-text);
}
.ph-input::placeholder {
    color: var(--cm-text-3);
}
.ph-send {
    flex: 0 0 auto;
    font-size: var(--type-callout);
    color: var(--cm-accent-text);
    padding: 2px 4px;
}
.ph-send:hover:not(:disabled) {
    text-decoration: underline;
}
.ph-send:disabled {
    color: var(--cm-text-3);
    cursor: default;
}
.ph-error {
    font-size: var(--type-callout);
    color: #e05454;
    padding-left: 2px;
}
.ph-tip {
    font-size: var(--type-callout);
    color: var(--cm-accent-text);
    padding-left: 2px;
}
.ph-login {
    height: 40px;
    border-radius: var(--cm-radius);
    font-size: var(--type-headline);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    margin-top: 4px;
}
.ph-login:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.ph-login:disabled {
    background: #d5dae0;
    cursor: default;
}

/* 多账号选择 */
.account-select {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 2px;
}
.as-tip {
    margin: 0 0 2px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
    line-height: 1.5;
}
.as-item {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    padding: 9px 11px;
    border-radius: var(--cm-radius);
    background: var(--cm-login-field-bg, #f5f4f9);
    border: 1px solid var(--cm-login-line, rgba(22, 22, 26, 0.08));
    text-align: left;
    transition: border-color 0.15s, background 0.15s;
}
.as-item:hover:not(:disabled) {
    background: var(--cm-login-field-focus-bg, #ffffff);
    border-color: var(--cm-green);
}
.as-item:disabled {
    opacity: 0.6;
    cursor: default;
}
.as-avatar {
    width: 34px;
    height: 34px;
    flex: 0 0 34px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--cm-bg-active);
}
.as-avatar.ph {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: var(--type-body);
    font-weight: 600;
    color: var(--cm-text-2);
}
.as-meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.as-name {
    font-size: var(--type-headline);
    font-weight: 600;
    color: var(--cm-text);
}
.as-sub {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
}
.as-arrow {
    flex: 0 0 auto;
    color: var(--cm-text-3);
}
.as-back {
    height: 34px;
    margin-top: 2px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
    text-align: center;
}
.as-back:hover:not(:disabled) {
    color: var(--cm-text);
}

.modal-enter-active,
.modal-leave-active {
    transition: opacity 0.18s ease;
}
.modal-enter-from,
.modal-leave-to {
    opacity: 0;
}

/* 深色主题：登录弹窗与输入框使用不透明深色面，避免透出底层页面文字 */
[data-theme='dark'] .lm-box,
[data-theme='dark'] .lm-main {
    --cm-login-bg: #1c1b22;
    --cm-login-line: rgba(255, 255, 255, 0.10);
}
[data-theme='dark'] .lm-main {
    --cm-login-tabs-bg: #14131a;
    --cm-login-tab-on: #2a2833;
    --cm-login-field-bg: #24222c;
    --cm-login-field-focus-bg: #2c2a36;
}
[data-theme='dark'] .login-tabs {
    background: #14131a;
}
[data-theme='dark'] .login-tabs .tab.on {
    background: #2a2833;
}
[data-theme='dark'] .ph-field {
    background: #24222c;
    border-color: rgba(255, 255, 255, 0.10);
}
[data-theme='dark'] .ph-field:focus-within {
    background: #2c2a36;
    border-color: var(--cm-green);
}
</style>
