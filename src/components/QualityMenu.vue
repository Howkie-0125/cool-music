<template>
    <div class="pop" ref="rootRef">
        <!-- 触发按钮 -->
        <button class="quality-btn" :class="{ open }" @click.stop="open = !open" :title="'音质：' + currentLabel">
            {{ currentLabel }}
            <svg class="chev" :class="{ up: open }" viewBox="0 0 24 24" width="10" height="10">
                <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </button>

        <!-- 展开的音质菜单 -->
        <transition name="fade">
            <div v-if="open" class="menu">
                <div class="menu-title">选择音质</div>
                <button
                    v-for="q in options"
                    :key="q.value"
                    class="menu-item"
                    :class="{ on: player.quality === q.value }"
                    @click="pick(q.value)"
                >
                    <span class="mi-left">
                        <span class="mi-name">{{ q.label }}</span>
                        <span class="mi-desc">{{ q.desc }}</span>
                    </span>
                    <span class="mi-tag" :class="q.cls">{{ q.tag }}</span>
                </button>
            </div>
        </transition>
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { usePlayerStore } from '@/stores/player';

const player = usePlayerStore();
const open = ref(false);
const rootRef = ref(null);

const options = [
    { value: '128', label: '标准', desc: '128Kbps · 省流量', tag: '流畅', cls: 'std' },
    { value: '320', label: '高品质', desc: '320Kbps · 推荐', tag: '推荐', cls: 'hq' },
    { value: 'flac', label: '无损', desc: 'FLAC · 需会员', tag: 'VIP', cls: 'loss' }
];

const currentLabel = computed(() => options.find((o) => o.value === player.quality)?.label || '标准');

const pick = (v) => {
    player.setQuality(v);
    open.value = false;
};

const onDocClick = (e) => {
    if (!rootRef.value?.contains(e.target)) open.value = false;
};

onMounted(() => document.addEventListener('click', onDocClick));
onUnmounted(() => document.removeEventListener('click', onDocClick));
</script>

<style scoped>
.pop {
    position: relative;
}
.quality-btn {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: var(--type-caption);
    font-weight: 600;
    color: var(--cm-accent-text);
    border: 1px solid var(--cm-green-line);
    border-radius: var(--cm-radius-sm);
    padding: 2px 5px 2px 6px;
    transition: background 0.15s;
}
.quality-btn:hover,
.quality-btn.open {
    background: var(--cm-green-soft);
}
.chev {
    transition: transform 0.16s;
}
.chev.up {
    transform: rotate(180deg);
}

.menu {
    position: absolute;
    bottom: calc(100% + 8px);
    right: 0;
    width: 208px;
    background: var(--cm-menu-bg);
    color: var(--cm-text);
    border: 1px solid var(--cm-line);
    border-radius: var(--cm-radius);
    box-shadow: var(--cm-shadow-lg);
    padding: 6px;
    z-index: 60;
}
.menu-title {
    font-size: var(--type-caption);
    color: var(--cm-text-3);
    padding: 5px 8px 6px;
}
.menu-item {
    color: var(--cm-text);
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 8px;
    border-radius: var(--cm-radius);
    text-align: left;
    transition: background 0.12s;
}
.menu-item:hover {
    background: var(--cm-bg-hover);
}
.menu-item.on {
    background: var(--cm-green-soft);
}
.mi-left {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}
.mi-name {
    font-size: var(--type-callout);
    font-weight: 550;
    color: var(--cm-text);
}
.menu-item.on .mi-name {
    color: var(--cm-accent-text);
}
.mi-desc {
    font-size: var(--type-caption);
    color: var(--cm-text-3);
}
.mi-tag {
    flex: 0 0 auto;
    font-size: var(--type-caption);
    font-weight: 600;
    padding: 1px 5px;
    border-radius: 3px;
}
.mi-tag.std {
    color: var(--cm-text-2);
    background: var(--cm-bg-hover);
}
.mi-tag.hq {
    color: #2f9e63;
    background: rgba(47, 158, 99, 0.12);
}
.mi-tag.loss {
    color: #b07c1a;
    background: rgba(224, 161, 44, 0.14);
}
[data-theme='dark'] .mi-tag.std {
    color: var(--cm-text-2);
    background: rgba(255, 255, 255, 0.10);
}
[data-theme='dark'] .mi-tag.hq {
    color: #7ee08f;
    background: rgba(70, 182, 90, 0.18);
}
[data-theme='dark'] .mi-tag.loss {
    color: #f4c657;
    background: rgba(244, 198, 87, 0.16);
}
</style>
