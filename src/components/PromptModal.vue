<template>
    <teleport to="body">
        <transition name="modal">
            <div v-if="visible" class="prompt-modal" @click.self="cancel">
                <div class="pm-box">
                    <h3 class="pm-title">{{ title }}</h3>
                    <p v-if="desc" class="pm-desc">{{ desc }}</p>
                    <input
                        ref="inputRef"
                        v-model="value"
                        class="pm-input"
                        :placeholder="placeholder"
                        maxlength="40"
                        @keydown.enter="confirm"
                        @keydown.esc="cancel"
                    />
                    <div v-if="error" class="pm-error">{{ error }}</div>
                    <div class="pm-actions">
                        <button class="pm-btn" @click="cancel">取消</button>
                        <button class="pm-btn primary" :disabled="loading" @click="confirm">
                            {{ loading ? '处理中…' : confirmText }}
                        </button>
                    </div>
                </div>
            </div>
        </transition>
    </teleport>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';

const props = defineProps({
    visible: { type: Boolean, default: false },
    title: { type: String, default: '' },
    desc: { type: String, default: '' },
    placeholder: { type: String, default: '' },
    defaultValue: { type: String, default: '' },
    confirmText: { type: String, default: '确定' },
    loading: { type: Boolean, default: false },
    error: { type: String, default: '' }
});
const emit = defineEmits(['update:visible', 'confirm', 'cancel']);

const value = ref('');
const inputRef = ref(null);

watch(() => props.visible, async (v) => {
    if (v) {
        value.value = props.defaultValue || '';
        await nextTick();
        inputRef.value?.focus();
        inputRef.value?.select();
    }
});

const confirm = () => {
    if (props.loading) return;
    emit('confirm', value.value.trim());
};

const cancel = () => emit('cancel');
</script>

<style scoped>
.prompt-modal {
    position: fixed;
    inset: 0;
    z-index: 320;
    display: grid;
    place-items: center;
    background: rgba(12, 16, 22, 0.4);
    backdrop-filter: blur(3px);
}
.pm-box {
    width: 380px;
    max-width: calc(100vw - 48px);
    padding: 22px 24px 18px;
    border-radius: var(--cm-radius-lg);
    background: #fff;
    box-shadow: 0 20px 56px rgba(10, 16, 26, 0.3);
    animation: pop 0.16s ease;
}
@keyframes pop {
    from { transform: scale(0.97); opacity: 0.6; }
}
.pm-title {
    margin: 0 0 6px;
    font-size: var(--type-title3);
    font-weight: 650;
    color: var(--cm-text);
}
.pm-desc {
    margin: 0 0 14px;
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.pm-input {
    width: 100%;
    height: 38px;
    padding: 0 12px;
    border-radius: var(--cm-radius);
    border: 1px solid var(--cm-line);
    background: var(--cm-bg);
    font-size: var(--type-headline);
    color: var(--cm-text);
    box-sizing: border-box;
}
.pm-input:focus {
    outline: none;
    border-color: var(--cm-green-line);
    background: #fff;
    box-shadow: 0 0 0 3px var(--cm-green-soft);
}
.pm-error {
    margin-top: 8px;
    font-size: var(--type-callout);
    color: #e05454;
}
.pm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
}
.pm-btn {
    height: 32px;
    padding: 0 18px;
    border-radius: var(--cm-radius);
    font-size: var(--type-body);
    color: var(--cm-text-2);
    background: var(--cm-bg-hover);
}
.pm-btn:hover:not(:disabled) {
    background: var(--cm-bg-active);
}
.pm-btn.primary {
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    font-weight: 600;
}
.pm-btn.primary:hover:not(:disabled) {
    background: var(--cm-green-hover);
}
.pm-btn:disabled {
    opacity: 0.6;
    cursor: default;
}
.modal-enter-active,
.modal-leave-active {
    transition: opacity 0.16s ease;
}
.modal-enter-from,
.modal-leave-to {
    opacity: 0;
}
[data-theme='dark'] .pm-box {
    background: var(--cm-bg-card);
}
</style>
