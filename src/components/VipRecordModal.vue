<template>
    <teleport to="body">
        <transition name="modal">
            <div v-if="visible" class="record-modal" @click.self="close">
                <div class="rm-box">
                    <div class="rm-head">
                        <div class="rm-title">
                            <h2>会员签到记录</h2>
                            <p>每天 00:01 自动领取，每天只保留一条成功记录</p>
                        </div>
                        <button class="rm-close" title="关闭" @click="close">
                            <svg viewBox="0 0 24 24" width="16" height="16">
                                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                        </button>
                    </div>

                    <!-- 概要 -->
                    <div class="rm-summary">
                        <div class="rs-item">
                            <span class="rs-k">今日状态</span>
                            <span class="rs-v" :class="{ ok: auth.vip?.claimedToday }">
                                {{ auth.vip?.claimedToday ? '已领取' : '未领取' }}
                            </span>
                        </div>
                        <div class="rs-item">
                            <span class="rs-k">下次自动领取</span>
                            <span class="rs-v">{{ shortNext }}</span>
                        </div>
                        <div class="rs-item">
                            <span class="rs-k">签到天数</span>
                            <span class="rs-v">{{ records.length }} 天</span>
                        </div>
                        <button class="rs-claim" :disabled="auth.claiming || !auth.isLogin" @click="claim">
                            {{ auth.claiming ? '领取中…' : (auth.vip?.claimedToday ? '已领取' : '立即领取') }}
                        </button>
                    </div>

                    <!-- 自动领取开关 -->
                    <div class="rm-switches">
                        <div class="rsw-item">
                            <div class="rsw-label">
                                <span>每天 00:01 自动领取</span>
                                <small>每天凌晨自动领 1 天 VIP，休眠唤醒后补领</small>
                            </div>
                            <label class="sw">
                                <input type="checkbox" :checked="autoEnabled" @change="toggle('enabled', $event)" />
                                <span class="sw-track"><span class="sw-thumb"></span></span>
                            </label>
                        </div>
                        <div class="rsw-item">
                            <div class="rsw-label">
                                <span>登录时自动领取</span>
                                <small>登录成功后立即尝试领取今天的会员</small>
                            </div>
                            <label class="sw">
                                <input type="checkbox" :checked="onLoginEnabled" @change="toggle('onLogin', $event)" />
                                <span class="sw-track"><span class="sw-thumb"></span></span>
                            </label>
                        </div>
                    </div>

                    <!-- 记录列表 -->
                    <div class="rm-body">
                        <div v-if="!records.length" class="rm-empty">
                            <svg viewBox="0 0 24 24" width="28" height="28">
                                <rect x="3.5" y="5" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
                                <path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                            </svg>
                            <p>还没有签到记录</p>
                            <span>登录后每天会自动领取一次会员</span>
                        </div>

                        <div v-else class="rm-list">
                            <div v-for="(r, i) in records" :key="i" class="rl-item">
                                <span class="rl-dot" :class="r.ok ? 'ok' : 'fail'"></span>
                                <div class="rl-main">
                                    <div class="rl-date">{{ formatDate(r.time) }}</div>
                                    <div class="rl-msg">{{ r.message }}</div>
                                </div>
                                <span class="rl-src">{{ sourceLabel(r.source) }}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </transition>
    </teleport>
</template>

<script setup>
import { computed } from 'vue';
import { useAuthStore } from '@/stores/auth';

const props = defineProps({ visible: { type: Boolean, default: false } });
const emit = defineEmits(['close']);

const auth = useAuthStore();

const records = computed(() => auth.vip?.history || []);
const autoEnabled = computed(() => auth.vip?.enabled !== false);
const onLoginEnabled = computed(() => auth.vip?.onLogin !== false);

const toggle = async (key, e) => {
    if (!window.cool) return;
    const on = e.target.checked;
    if (key === 'enabled') {
        await auth.toggleVipAuto(on);
    } else {
        const vip = await window.cool.store.get('vip');
        await window.cool.store.set('vip', { ...vip, onLogin: on });
        await auth.refreshVip();
    }
};

const shortNext = computed(() => {
    const t = auth.vip?.nextRunLocal || '';
    const m = /(\d{1,2}):(\d{2})/.exec(t);
    return m ? `每天 ${m[1]}:${m[2]}` : '每天 00:01';
});

const formatDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const sourceLabel = (src) => {
    if (!src) return '';
    if (src.startsWith('retry')) return '自动重试';
    return { auto: '自动', login: '登录', watchdog: '补领', manual: '手动' }[src] || src;
};

const close = () => emit('close');

const claim = async () => {
    const r = await auth.claimVip('manual');
    window.dispatchEvent(new CustomEvent('cool:vip-result', { detail: r }));
    await auth.refreshVip();
};
</script>

<style scoped>
.record-modal {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    place-items: center;
    background: rgba(12, 16, 22, 0.42);
    backdrop-filter: blur(3px);
}

.rm-box {
    width: 560px;
    max-width: calc(100vw - 64px);
    max-height: calc(100vh - 120px);
    display: flex;
    flex-direction: column;
    border-radius: var(--cm-radius-lg);
    background: #fff;
    box-shadow: 0 24px 64px rgba(10, 16, 26, 0.28);
    overflow: hidden;
    animation: pop 0.18s ease;
}
@keyframes pop {
    from { transform: scale(0.97); opacity: 0.6; }
}

.rm-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 22px 24px 14px;
}
.rm-title h2 {
    margin: 0 0 4px;
    font-size: 17px;
    font-weight: 700;
    color: var(--cm-text);
}
.rm-title p {
    margin: 0;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.rm-close {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
    flex: 0 0 26px;
}
.rm-close:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}

.rm-summary {
    display: flex;
    align-items: center;
    gap: 20px;
    margin: 0 24px;
    padding: 14px 16px;
    border-radius: var(--cm-radius);
    background: var(--cm-bg);
    flex-wrap: wrap;
}
.rs-item {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.rs-k {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
}
.rs-v {
    font-size: var(--type-body);
    font-weight: 600;
    color: var(--cm-text);
}
.rs-v.ok {
    color: var(--cm-accent-text);
}
.rs-claim {
    margin-left: auto;
    height: 30px;
    padding: 0 16px;
    border-radius: var(--cm-radius-lg);
    font-size: var(--type-callout);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
}
.rs-claim:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.rs-claim:disabled {
    background: #d5dae0;
    cursor: default;
}

.rm-switches {
    margin: 12px 24px 0;
    border-radius: var(--cm-radius);
    border: 1px solid var(--cm-line);
}
.rsw-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 16px;
}
.rsw-item + .rsw-item {
    border-top: 1px solid var(--cm-line);
}
.rsw-label {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.rsw-label span {
    font-size: var(--type-body);
    color: var(--cm-text);
}
.rsw-label small {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}

.sw {
    display: inline-flex;
    cursor: pointer;
    flex: 0 0 auto;
}
.sw input {
    display: none;
}
.sw-track {
    width: 36px;
    height: 20px;
    border-radius: var(--cm-radius);
    background: #dfe3e8;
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
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.18s;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
}
.sw input:checked + .sw-track .sw-thumb {
    transform: translateX(16px);
}

.rm-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 14px 24px 22px;
}

.rm-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    padding: 46px 0;
    color: var(--cm-text-3);
}
.rm-empty p {
    margin: 0;
    font-size: var(--type-body);
    color: var(--cm-text-2);
}
.rm-empty span {
    font-size: var(--type-subhead);
}

.rm-list {
    display: flex;
    flex-direction: column;
}
.rl-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 6px;
    border-bottom: 1px solid #f4f5f7;
}
.rl-item:last-child {
    border-bottom: none;
}
.rl-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: 0 0 7px;
}
.rl-dot.ok {
    background: var(--cm-green);
}
.rl-dot.fail {
    background: #f0a03a;
}
.rl-main {
    flex: 1;
    min-width: 0;
}
.rl-date {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
}
.rl-msg {
    font-size: var(--type-body);
    color: var(--cm-text);
    margin-top: 2px;
}
.rl-src {
    flex: 0 0 auto;
    font-size: var(--type-caption);
    color: var(--cm-text-3);
    background: var(--cm-bg);
    border-radius: var(--cm-radius);
    padding: 2px 8px;
}

.modal-enter-active,
.modal-leave-active {
    transition: opacity 0.18s ease;
}
.modal-enter-from,
.modal-leave-to {
    opacity: 0;
}

[data-theme='dark'] .rm-box {
    background: var(--cm-bg-card);
}
[data-theme='dark'] .rl-item {
    border-bottom-color: var(--cm-line);
}
</style>
