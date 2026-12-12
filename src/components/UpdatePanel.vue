<template>
    <div class="upd">
        <div class="upd-row">
            <div class="upd-info">
                <span class="upd-label">当前版本</span>
                <span class="upd-ver">v{{ version }}</span>
            </div>
            <button class="upd-btn" :disabled="busy" @click="check">
                {{ checkText }}
            </button>
        </div>

        <!-- 有更新 -->
        <div v-if="state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded'" class="upd-card">
            <div class="uc-head">
                <span class="uc-new">发现新版本 v{{ state.info?.version }}</span>
                <span v-if="state.info?.size" class="uc-size">{{ fmtSize(state.info.size) }}</span>
            </div>
            <p v-if="state.info?.notes" class="uc-notes">{{ state.info.notes }}</p>

            <!-- 进度条 -->
            <div v-if="state.status === 'downloading'" class="uc-progress">
                <div class="uc-bar"><div class="uc-fill" :style="{ width: state.progress + '%' }"></div></div>
                <span class="uc-pct">{{ state.progress }}%</span>
            </div>

            <div class="uc-actions">
                <button
                    v-if="state.status === 'available' && !state.info?.external"
                    class="upd-btn primary"
                    :disabled="!state.info?.url"
                    @click="download"
                >
                    立即下载
                </button>
                <button
                    v-else-if="state.status === 'available' && state.info?.external"
                    class="upd-btn primary"
                    @click="openReleases"
                >
                    前往下载页
                </button>
                <button
                    v-else-if="state.status === 'downloaded'"
                    class="upd-btn primary"
                    @click="install"
                >
                    安装并重启
                </button>
            </div>
        </div>

        <!-- 已是最新 -->
        <div v-else-if="state.status === 'up-to-date'" class="upd-tip ok">
            <svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            已是最新版本
        </div>

        <!-- 出错 -->
        <div v-else-if="state.status === 'error'" class="upd-tip err">
            {{ state.error || '检查更新失败' }}
        </div>

        <!-- 更新源配置 -->
        <div class="upd-src">
            <span class="us-label">更新源</span>
            <div class="seg">
                <button class="seg-btn" :class="{ on: source === 'gitee' }" @click="setSource('gitee')">Gitee</button>
                <button class="seg-btn" :class="{ on: source === 'manifest' }" @click="setSource('manifest')">自定义清单</button>
            </div>
        </div>
        <input
            v-if="source === 'manifest'"
            v-model="manifestUrl"
            class="upd-input"
            placeholder="更新清单 URL，例如 https://example.com/coolmusic-update.json"
            @change="saveManifest"
        />
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';

const version = ref('—');
const state = ref({ status: 'idle', info: null, progress: 0, error: '' });
const source = ref('gitee');
const manifestUrl = ref('');
let offState = null;

const busy = computed(() => ['checking', 'downloading'].includes(state.value.status));
const checkText = computed(() => (state.value.status === 'checking' ? '检查中…' : '检查更新'));

const fmtSize = (n) => {
    if (!n) return '';
    const u = ['B', 'KB', 'MB', 'GB'];
    let v = n, i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
};

const check = async () => {
    await window.cool?.update.check({ source: source.value, manifestUrl: manifestUrl.value });
};

const download = async () => {
    await window.cool?.update.download();
};

const install = async () => {
    await window.cool?.update.install();
};

const openReleases = async () => {
    const url = state.value.info?.url || 'https://gitee.com/Howkie/cool-music/releases';
    await window.cool?.openExternal(url);
};

const setSource = async (s) => {
    source.value = s;
    await window.cool?.update.setConfig({ source: s });
};

const saveManifest = async () => {
    await window.cool?.update.setConfig({ manifestUrl: manifestUrl.value.trim() });
};

onMounted(async () => {
    if (!window.cool?.update) return;
    version.value = await window.cool.update.version();
    state.value = await window.cool.update.state();

    const cfg = await window.cool.update.getConfig();
    if (cfg?.source) source.value = cfg.source;
    if (cfg?.manifestUrl) manifestUrl.value = cfg.manifestUrl;

    offState = window.cool.update.onState((s) => { state.value = s; });
});

onUnmounted(() => { offState?.(); });
</script>

<style scoped>
.upd {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.upd-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
}
.upd-info {
    display: flex;
    align-items: baseline;
    gap: 8px;
}
.upd-label {
    font-size: 12.5px;
    color: var(--cm-text-3);
}
.upd-ver {
    font-size: 14px;
    font-weight: 600;
    color: var(--cm-text);
    font-variant-numeric: tabular-nums;
}

.upd-btn {
    height: 30px;
    padding: 0 16px;
    border-radius: 15px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--cm-text-2);
    border: 1px solid var(--cm-line);
    transition: background 0.15s, color 0.15s;
}
.upd-btn:hover:not(:disabled) {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.upd-btn.primary {
    color: #fff;
    background: var(--cm-green);
    border-color: transparent;
}
.upd-btn.primary:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.upd-btn:disabled {
    opacity: 0.55;
    cursor: default;
}

.upd-card {
    padding: 14px 16px;
    border-radius: 10px;
    background: var(--cm-green-soft);
    border: 1px solid var(--cm-green-line);
}
.uc-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
}
.uc-new {
    font-size: 13.5px;
    font-weight: 650;
    color: var(--cm-text);
}
.uc-size {
    font-size: 11.5px;
    color: var(--cm-text-3);
}
.uc-notes {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--cm-text-2);
    line-height: 1.6;
    max-height: 120px;
    overflow-y: auto;
    white-space: pre-wrap;
}
.uc-progress {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
}
.uc-bar {
    flex: 1;
    height: 6px;
    border-radius: 3px;
    background: rgba(0, 0, 0, 0.08);
    overflow: hidden;
}
.uc-fill {
    height: 100%;
    border-radius: 3px;
    background: var(--cm-green);
    transition: width 0.2s;
}
.uc-pct {
    font-size: 11.5px;
    color: var(--cm-text-2);
    font-variant-numeric: tabular-nums;
    min-width: 34px;
    text-align: right;
}
.uc-actions {
    margin-top: 12px;
    display: flex;
    justify-content: flex-end;
}

.upd-tip {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    padding: 8px 12px;
    border-radius: 8px;
}
.upd-tip.ok {
    color: var(--cm-green);
    background: var(--cm-green-soft);
}
.upd-tip.err {
    color: #e05454;
    background: rgba(224, 84, 84, 0.08);
}

.upd-src {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-top: 4px;
}
.us-label {
    font-size: 12.5px;
    color: var(--cm-text-3);
}
.seg {
    display: inline-flex;
    background: var(--cm-bg);
    border-radius: 8px;
    padding: 2px;
}
.seg-btn {
    height: 26px;
    padding: 0 12px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--cm-text-2);
}
.seg-btn.on {
    background: #fff;
    color: var(--cm-green);
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(20, 30, 45, 0.08);
}

.upd-input {
    height: 34px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--cm-line);
    background: var(--cm-bg);
    font-size: 12.5px;
    color: var(--cm-text);
}
.upd-input:focus {
    outline: none;
    border-color: var(--cm-green-line);
    box-shadow: 0 0 0 3px var(--cm-green-soft);
}

[data-theme='dark'] .seg-btn.on {
    background: var(--cm-bg-card);
}
</style>
