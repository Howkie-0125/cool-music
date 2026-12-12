<template>
    <div v-if="totalPages > 1" class="pager">
        <div class="pg-info">
            共 <b>{{ total }}</b> 条 · 第 {{ current }}/{{ totalPages }} 页
        </div>

        <div class="pg-controls">
            <button class="pg-btn" :disabled="current === 1" @click="go(current - 1)" title="上一页">
                <svg viewBox="0 0 24 24" width="14" height="14">
                    <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            </button>

            <button
                v-for="p in pageList"
                :key="String(p)"
                class="pg-num"
                :class="{ on: p === current, dots: p === '...' }"
                :disabled="p === '...'"
                @click="p !== '...' && go(p)"
            >{{ p }}</button>

            <button class="pg-btn" :disabled="current === totalPages" @click="go(current + 1)" title="下一页">
                <svg viewBox="0 0 24 24" width="14" height="14">
                    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            </button>

            <div class="pg-jump">
                <input
                    v-model="jumpInput"
                    class="pg-input"
                    type="text"
                    inputmode="numeric"
                    :placeholder="String(current)"
                    @keydown.enter="jump"
                />
                <button class="pg-go" @click="jump">跳转</button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
    total: { type: Number, default: 0 },
    pageSize: { type: Number, default: 50 },
    modelValue: { type: Number, default: 1 }
});
const emit = defineEmits(['update:modelValue', 'change']);

const jumpInput = ref('');
const current = computed(() => props.modelValue);
const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));

// 页码序列：首尾固定，当前附近展开，中间用省略号
const pageList = computed(() => {
    const total = totalPages.value;
    const cur = current.value;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

    const out = [1];
    const start = Math.max(2, cur - 1);
    const end = Math.min(total - 1, cur + 1);
    if (start > 2) out.push('...');
    for (let p = start; p <= end; p++) out.push(p);
    if (end < total - 1) out.push('...');
    out.push(total);
    return out;
});

const go = (p) => {
    const target = Math.min(totalPages.value, Math.max(1, Number(p)));
    if (target === current.value) return;
    emit('update:modelValue', target);
    emit('change', target);
};

const jump = () => {
    const n = parseInt(jumpInput.value, 10);
    if (Number.isFinite(n)) go(n);
    jumpInput.value = '';
};

// 总数变化时把当前页拉回有效范围
watch(totalPages, (tp) => {
    if (current.value > tp) go(tp);
});
</script>

<style scoped>
.pager {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    padding: 16px 10px 8px;
    border-top: 1px solid var(--cm-line);
    margin-top: 12px;
}

.pg-info {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.pg-info b {
    color: var(--cm-text-2);
    font-weight: 600;
}

.pg-controls {
    display: flex;
    align-items: center;
    gap: 5px;
}

.pg-btn {
    width: 28px;
    height: 28px;
    border-radius: var(--cm-radius);
    display: grid;
    place-items: center;
    color: var(--cm-text-2);
    border: 1px solid var(--cm-line);
    transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.pg-btn:hover:not(:disabled) {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}
.pg-btn:disabled {
    color: #d3d8de;
    cursor: default;
}

.pg-num {
    min-width: 28px;
    height: 28px;
    padding: 0 7px;
    border-radius: var(--cm-radius);
    font-size: var(--type-callout);
    color: var(--cm-text-2);
    transition: background 0.15s, color 0.15s;
}
.pg-num:hover:not(:disabled):not(.on) {
    background: var(--cm-bg-hover);
}
.pg-num.on {
    color: var(--cm-accent-fg);
    background: var(--cm-green);
    font-weight: 600;
}
.pg-num.dots {
    color: var(--cm-text-3);
    cursor: default;
    min-width: 18px;
    padding: 0 2px;
}

.pg-jump {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-left: 6px;
    padding-left: 10px;
    border-left: 1px solid var(--cm-line);
}
.pg-input {
    width: 44px;
    height: 28px;
    padding: 0 7px;
    border-radius: var(--cm-radius);
    border: 1px solid var(--cm-line);
    background: #fff;
    font-size: var(--type-callout);
    text-align: center;
    color: var(--cm-text);
}
.pg-input:focus {
    border-color: var(--cm-green-line);
    box-shadow: 0 0 0 2px var(--cm-green-soft);
}
.pg-go {
    height: 28px;
    padding: 0 11px;
    border-radius: var(--cm-radius);
    font-size: var(--type-callout);
    color: var(--cm-text-2);
    border: 1px solid var(--cm-line);
}
.pg-go:hover {
    background: var(--cm-bg-hover);
    color: var(--cm-text);
}

[data-theme='dark'] .pg-input {
    background: var(--cm-bg-card);
}
</style>
