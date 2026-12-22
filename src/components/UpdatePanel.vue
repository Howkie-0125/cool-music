<template>
    <div class="upd">
        <!-- 设置页只显示一个按钮，点击弹窗 -->
        <button class="upd-entry" @click="open">
            <span class="ue-left">
                <svg viewBox="0 0 24 24" width="16" height="16">
                    <path d="M12 3.5v10m0 0l-3.5-3.5M12 13.5l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M4.5 17.5h15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
                </svg>
                检查更新
            </span>
            <span class="ue-right">
                <span v-if="state.status === 'available'" class="ue-badge">有新版本</span>
                <svg class="ue-arrow" viewBox="0 0 24 24" width="13" height="13">
                    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            </span>
        </button>

        <!-- 弹窗 -->
        <teleport to="body">
            <transition name="modal">
                <div v-if="visible" class="upd-modal" @click.self="close">
                    <div class="um-box">
                        <div class="um-head">
                            <h3>检查更新</h3>
                            <button class="um-close" @click="close">
                                <svg viewBox="0 0 24 24" width="15" height="15">
                                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            </button>
                        </div>

                        <div class="um-body">
                            <div class="um-version">
                                <span class="um-label">当前版本</span>
                                <span class="um-ver">v{{ version }}</span>
                            </div>

                            <!-- 检查中 -->
                            <div v-if="state.status === 'checking'" class="um-status">
                                <span class="um-spin"></span>
                                正在检查更新…
                            </div>

                            <!-- 已最新 -->
                            <div v-else-if="state.status === 'up-to-date'" class="um-status ok">
                                <svg viewBox="0 0 24 24" width="15" height="15">
                                    <path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                                已是最新版本
                            </div>

                            <!-- 有更新 -->
                            <div v-else-if="state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded'" class="um-new">
                                <div class="un-head">
                                    <span class="un-ver">新版本 v{{ state.info?.version }}</span>
                                    <span v-if="state.info?.size" class="un-size">{{ fmtSize(state.info.size) }}</span>
                                </div>
                                <ol v-if="noteItems.length" class="un-notes-list">
                                    <li v-for="(item, i) in noteItems" :key="i">{{ item }}</li>
                                </ol>

                                <div v-if="state.status === 'downloading'" class="un-progress">
                                    <div class="un-bar"><div class="un-fill" :style="{ width: state.progress + '%' }"></div></div>
                                    <span class="un-pct">{{ state.progress }}%</span>
                                </div>
                            </div>

                            <!-- 出错 -->
                            <div v-else-if="state.status === 'error'" class="um-status err">
                                {{ state.error || '检查更新失败' }}
                            </div>
                        </div>

                        <!-- 底部操作 -->
                        <div class="um-actions">
                            <button
                                v-if="state.status === 'available' && state.info?.external"
                                class="um-btn primary"
                                @click="openReleases"
                            >
                                前往下载页
                            </button>
                            <button
                                v-else-if="state.status === 'available' && state.info?.url"
                                class="um-btn primary"
                                @click="download"
                            >
                                下载更新
                            </button>
                            <button
                                v-else-if="state.status === 'downloaded'"
                                class="um-btn primary"
                                @click="install"
                            >
                                安装并重启
                            </button>
                            <button
                                v-else
                                class="um-btn primary"
                                :disabled="busy || state.status === 'checking'"
                                @click="check"
                            >
                                {{ state.status === 'checking' ? '检查中…' : '重新检查' }}
                            </button>
                            <button class="um-btn" @click="close">关闭</button>
                        </div>

                        <!-- 更新源（收在弹窗底部，折叠） -->
                        <div class="um-src">
                            <button class="us-toggle" @click="showSrc = !showSrc">
                                更新源：{{ sourceName }}
                                <svg :class="{ open: showSrc }" viewBox="0 0 24 24" width="11" height="11">
                                    <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </button>
                            <div v-if="showSrc" class="us-body">
                                <div class="seg">
                                    <button class="seg-btn" :class="{ on: source === 'gitee' }" @click="setSource('gitee')">国内（Gitee）</button>
                                    <button class="seg-btn" :class="{ on: source === 'github' }" @click="setSource('github')">海外（GitHub）</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </transition>
        </teleport>
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';

const version = ref('—');
const state = ref({ status: 'idle', info: null, progress: 0, error: '' });
const source = ref('gitee');
const visible = ref(false);
const showSrc = ref(false);
let offState = null;

const busy = computed(() => ['checking', 'downloading'].includes(state.value.status));
// 更新说明：按分号 / 换行拆成 1. 2. 3. 的条目展示
const noteItems = computed(() => {
    const raw = String(state.value.info?.notes || '').trim();
    if (!raw) return [];
    return raw
        .split(/\r?\n|；|;/)
        .map((s) => s.replace(/^\s*(?:\d+[.、)）]|[-*•])\s*/, '').trim())
        .filter(Boolean);
});
const sourceName = computed(() => ({
    gitee: '国内（Gitee）',
    github: '海外（GitHub）'
}[source.value] || source.value));

const fmtSize = (n) => {
    if (!n) return '';
    const u = ['B', 'KB', 'MB', 'GB'];
    let v = n, i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
};

const open = async () => {
    visible.value = true;
    // 打开时如果还没检查过就自动检查一次
    if (state.value.status === 'idle' || state.value.status === 'error') {
        await check();
    }
};

const close = () => { visible.value = false; showSrc.value = false; };

const check = async () => {
    await window.cool?.update.check({ source: source.value });
};

const download = async () => {
    await window.cool?.update.download();
};

const install = async () => {
    await window.cool?.update.install();
};

const openReleases = async () => {
    const url = state.value.info?.url || (source.value === 'github'
        ? 'https://github.com/Howkie-0125/cool-music/releases'
        : 'https://gitee.com/Howkie/cool-music/releases');
    await window.cool?.openExternal(url);
};

const setSource = async (s) => {
    source.value = s;
    await window.cool?.update.setConfig({ source: s });
    // 切换源后立刻用新源重新检查，避免继续显示旧源的结果
    await check();
};

const onKey = (e) => { if (e.key === 'Escape' && visible.value) close(); };

onMounted(async () => {
    if (!window.cool?.update) return;
    version.value = await window.cool.update.version();
    state.value = await window.cool.update.state();

    const cfg = await window.cool.update.getConfig();
    // 只保留国内 / 海外两个源；旧版本的自定义清单统一回落到国内
    if (cfg?.source === 'github') source.value = 'github';
    else source.value = 'gitee';

    offState = window.cool.update.onState((s) => { state.value = s; });
    window.addEventListener('keydown', onKey);
});

onUnmounted(() => {
    offState?.();
    window.removeEventListener('keydown', onKey);
});
</script>

<style scoped>
.upd {
    display: flex;
    flex-direction: column;
}

/* 设置页里的入口按钮 */
.upd-entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 42px;
    padding: 0 14px;
    border-radius: var(--cm-radius);
    background: var(--cm-bg);
    transition: background 0.15s;
}
.upd-entry:hover {
    background: var(--cm-bg-hover);
}
.ue-left {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: var(--type-body);
    color: var(--cm-text);
}
.ue-left svg {
    color: var(--cm-text-2);
}
.ue-right {
    display: flex;
    align-items: center;
    gap: 8px;
}
.ue-badge {
    font-size: var(--type-caption);
    font-weight: 600;
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    border-radius: var(--cm-radius);
    padding: 2px 8px;
}
.ue-arrow {
    color: var(--cm-text-3);
}

/* 弹窗 */
.upd-modal {
    position: fixed;
    inset: 0;
    z-index: 330;
    display: grid;
    place-items: center;
    background: rgba(12, 16, 22, 0.42);
    backdrop-filter: blur(3px);
}
.um-box {
    width: 420px;
    max-width: calc(100vw - 48px);
    border-radius: var(--cm-radius-lg);
    background: #fff;
    box-shadow: 0 24px 64px rgba(10, 16, 26, 0.28);
    overflow: hidden;
    animation: pop 0.17s ease;
}
@keyframes pop {
    from { transform: scale(0.97); opacity: 0.6; }
}
.um-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 20px 12px;
}
.um-head h3 {
    margin: 0;
    font-size: var(--type-title3);
    font-weight: 650;
    color: var(--cm-text);
}
.um-close {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--cm-text-3);
}
.um-close:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}

.um-body {
    padding: 0 20px;
}
.um-version {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 10px 14px;
    border-radius: var(--cm-radius);
    background: var(--cm-bg);
}
.um-label {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.um-ver {
    font-size: var(--type-headline);
    font-weight: 600;
    color: var(--cm-text);
    font-variant-numeric: tabular-nums;
}

.um-status {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 14px;
    padding: 12px 14px;
    border-radius: var(--cm-radius);
    font-size: var(--type-body);
    color: var(--cm-text-2);
    background: var(--cm-bg);
}
.um-status.ok {
    color: var(--cm-accent-text);
    background: var(--cm-green-soft);
}
.um-status.err {
    color: #e05454;
    background: rgba(224, 84, 84, 0.08);
}
.um-spin {
    width: 13px;
    height: 13px;
    border: 2px solid var(--cm-line);
    border-top-color: var(--cm-accent-text);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
}
@keyframes spin {
    to { transform: rotate(360deg); }
}

.um-new {
    margin-top: 14px;
    padding: 14px;
    border-radius: var(--cm-radius);
    background: var(--cm-green-soft);
    border: 1px solid var(--cm-green-line);
}
.un-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
}
.un-ver {
    font-size: var(--type-headline);
    font-weight: 650;
    color: var(--cm-text);
}
.un-size {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}
.un-notes-list {
    margin: 10px 0 0;
    padding-left: 20px;
    font-size: var(--type-callout);
    line-height: 1.65;
    color: var(--cm-text-2);
    max-height: 120px;
    overflow-y: auto;
}
.un-notes-list li {
    margin-bottom: 4px;
    padding-left: 2px;
}
.un-notes-list li:last-child {
    margin-bottom: 0;
}
.un-notes-list li::marker {
    color: var(--cm-accent-text);
    font-weight: 600;
}
.un-progress {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
}
.un-bar {
    flex: 1;
    height: 6px;
    border-radius: 3px;
    background: rgba(0, 0, 0, 0.08);
    overflow: hidden;
}
.un-fill {
    height: 100%;
    border-radius: 3px;
    background: var(--cm-green);
    transition: width 0.2s;
}
.un-pct {
    font-size: var(--type-subhead);
    color: var(--cm-text-2);
    font-variant-numeric: tabular-nums;
    min-width: 34px;
    text-align: right;
}

.um-actions {
    display: flex;
    justify-content: flex-end;
    gap: 9px;
    padding: 18px 20px;
}
.um-btn {
    height: 34px;
    padding: 0 18px;
    border-radius: var(--cm-radius-pill);
    font-size: var(--type-body);
    font-weight: 500;
    color: var(--cm-text-2);
    background: var(--cm-bg-hover);
    transition: background 0.15s, color 0.15s;
}
.um-btn:hover:not(:disabled) {
    background: var(--cm-bg-active);
    color: var(--cm-text);
}
.um-btn.primary {
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    font-weight: 600;
}
.um-btn.primary:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.um-btn:disabled {
    opacity: 0.6;
    cursor: default;
}

.um-src {
    padding: 0 20px 16px;
}
.us-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
}
.us-toggle:hover {
    color: var(--cm-text-2);
}
.us-toggle svg {
    transition: transform 0.16s;
}
.us-toggle svg.open {
    transform: rotate(180deg);
}
.us-body {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.seg {
    display: inline-flex;
    align-self: flex-start;
    background: var(--cm-bg);
    border-radius: var(--cm-radius);
    padding: 2px;
}
.seg-btn {
    height: 26px;
    padding: 0 13px;
    border-radius: var(--cm-radius-sm);
    font-size: var(--type-callout);
    color: var(--cm-text-2);
}
.seg-btn.on {
    background: var(--cm-green-soft);
    color: var(--cm-accent-text);
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(20, 30, 45, 0.08);
}
.us-input {
    height: 32px;
    padding: 0 11px;
    border-radius: var(--cm-radius);
    border: 1px solid var(--cm-line);
    background: var(--cm-bg);
    font-size: var(--type-callout);
    color: var(--cm-text);
}
.us-input:focus {
    outline: none;
    border-color: var(--cm-green-line);
}

.modal-enter-active,
.modal-leave-active {
    transition: opacity 0.17s ease;
}
.modal-enter-from,
.modal-leave-to {
    opacity: 0;
}

[data-theme='dark'] .um-box {
    background: var(--cm-bg-card);
}
[data-theme='dark'] .seg-btn.on {
    background: var(--cm-bg-hover);
}
</style>
