<template>
    <div class="queue-drawer" @click.self="$emit('close')">
        <div class="panel">
            <div class="panel-head">
                <h3>播放队列 <span class="count">{{ player.queue.length }}</span></h3>
                <div class="head-actions">
                    <button class="text-btn" @click="player.clearQueue()">清空</button>
                    <button class="close-btn" @click="$emit('close')">✕</button>
                </div>
            </div>

            <div class="panel-body" v-if="player.queue.length">
                <div
                    v-for="(song, i) in player.queue"
                    :key="song.hash + i"
                    class="q-item"
                    :class="{ active: i === player.index }"
                    @dblclick="playAt(i)"
                >
                    <span class="q-idx">{{ i === player.index && player.playing ? '▶' : i + 1 }}</span>
                    <img v-if="song.cover" :src="song.cover" class="q-cover" alt="" />
                    <div class="q-info">
                        <div class="q-name ellipsis">{{ song.name }}</div>
                        <div class="q-artist ellipsis">{{ song.author }}</div>
                    </div>
                    <span class="q-time">{{ msToTime(song.duration) }}</span>
                    <button class="q-del" @click.stop="player.removeAt(i)">✕</button>
                </div>
            </div>

            <div v-else class="empty">
                <p>队列是空的</p>
                <span>去发现音乐里挑几首吧</span>
            </div>
        </div>
    </div>
</template>

<script setup>
import { msToTime } from '@/utils/api';
import { usePlayerStore } from '@/stores/player';

defineEmits(['close']);
const player = usePlayerStore();

const playAt = (i) => {
    player.index = i;
    player.play();
};
</script>

<style scoped>
.queue-drawer {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    justify-content: flex-end;
    background: transparent;
}
.panel {
    width: 360px;
    height: calc(100vh - var(--cm-player-h));
    margin-top: var(--cm-rail-h);
    background: #fff;
    border-left: 1px solid var(--cm-line);
    box-shadow: -8px 0 30px rgba(20, 30, 45, 0.08);
    display: flex;
    flex-direction: column;
    animation: slideIn 0.18s ease;
}
@keyframes slideIn {
    from { transform: translateX(20px); opacity: 0.6; }
}
.panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 18px 12px;
    border-bottom: 1px solid var(--cm-line);
}
.panel-head h3 {
    margin: 0;
    font-size: var(--type-headline);
    font-weight: 600;
}
.count {
    font-size: var(--type-subhead);
    color: var(--cm-text-3);
    font-weight: 400;
    margin-left: 4px;
}
.head-actions {
    display: flex;
    align-items: center;
    gap: 10px;
}
.text-btn {
    font-size: var(--type-callout);
    color: var(--cm-text-3);
}
.text-btn:hover {
    color: var(--cm-text);
}
.close-btn {
    color: var(--cm-text-3);
    font-size: var(--type-headline);
}
.panel-body {
    flex: 1;
    overflow-y: auto;
    padding: 6px;
}
.q-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--cm-radius);
    cursor: pointer;
}
.q-item:hover {
    background: var(--cm-bg-hover);
}
.q-item.active {
    background: var(--cm-green-soft);
}
.q-item.active .q-name {
    color: var(--cm-accent-text);
    font-weight: 600;
}
.q-idx {
    width: 16px;
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    text-align: center;
    font-variant-numeric: tabular-nums;
}
.q-cover {
    width: 34px;
    height: 34px;
    border-radius: var(--cm-radius-sm);
    object-fit: cover;
}
.q-info {
    flex: 1;
    min-width: 0;
}
.q-name {
    font-size: var(--type-callout);
}
.q-artist {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    margin-top: 2px;
}
.q-time {
    font-size: var(--type-footnote);
    color: var(--cm-text-3);
    font-variant-numeric: tabular-nums;
}
.q-del {
    color: #cfd4da;
    font-size: var(--type-footnote);
    opacity: 0;
}
.q-item:hover .q-del {
    opacity: 1;
}
.q-del:hover {
    color: var(--cm-text-2);
}
.empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--cm-text-3);
}
.empty p {
    margin: 0;
    font-size: var(--type-body);
    color: var(--cm-text-2);
}
.empty span {
    font-size: var(--type-subhead);
}
</style>
