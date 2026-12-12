<template>
    <transition name="toast">
        <div v-if="visible" class="vip-toast" :class="kind">
            <div class="vt-icon">{{ icon }}</div>
            <div class="vt-body">
                <div class="vt-title">{{ title }}</div>
                <div class="vt-msg">{{ message }}</div>
            </div>
            <button class="vt-close" @click="visible = false">✕</button>
        </div>
    </transition>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue';

const visible = ref(false);
const title = ref('');
const message = ref('');
const kind = ref('ok');
const icon = ref('✓');
let timer = null;

const show = (detail) => {
    if (!detail) return;
    kind.value = detail.kind || (detail.ok ? 'ok' : 'warn');
    // 有自定义标题就直接用，否则按会员语义兜底
    title.value = detail.title
        || (detail.ok ? (detail.already ? '今天已领过' : '会员领取成功') : '会员领取提示');
    message.value = detail.message || '';
    icon.value = detail.kind === 'info' ? 'i' : (detail.ok ? '✓' : '!');
    visible.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => { visible.value = false; }, detail.duration || 4200);
};

const onResult = (e) => show(e.detail);

onMounted(() => window.addEventListener('cool:vip-result', onResult));
onUnmounted(() => {
    window.removeEventListener('cool:vip-result', onResult);
    clearTimeout(timer);
});
</script>

<style scoped>
.vip-toast {
    position: fixed;
    right: 22px;
    bottom: calc(var(--cm-player-h) + 18px);
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 320px;
    padding: 13px 14px;
    border-radius: var(--cm-radius-lg);
    background: #fff;
    border: 1px solid var(--cm-line);
    box-shadow: var(--cm-shadow-lg);
    z-index: 80;
}
.vip-toast.ok {
    border-left: 3px solid var(--cm-green);
}
.vip-toast.warn {
    border-left: 3px solid #f0a03a;
}
.vip-toast.info {
    border-left: 3px solid var(--cm-green);
}
.vt-icon {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: var(--type-callout);
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    flex: 0 0 20px;
    margin-top: 1px;
}
.vip-toast.warn .vt-icon {
    background: #f0a03a;
}
.vip-toast.info .vt-icon {
    background: var(--cm-green);
}
.vt-body {
    flex: 1;
    min-width: 0;
}
.vt-title {
    font-size: var(--type-callout);
    font-weight: 600;
    margin-bottom: 3px;
}
.vt-msg {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    line-height: 1.5;
}
.vt-close {
    color: var(--cm-text-3);
    font-size: var(--type-footnote);
    padding: 2px;
}
.toast-enter-active,
.toast-leave-active {
    transition: opacity 0.2s, transform 0.2s;
}
.toast-enter-from,
.toast-leave-to {
    opacity: 0;
    transform: translateY(8px);
}
</style>
