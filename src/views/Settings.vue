<template>
    <div class="settings">
        <h2 class="page-title">设置</h2>

        <!-- ============ 界面 ============ -->
        <section class="card">
            <div class="card-head"><h3>界面</h3></div>

            <div class="row">
                <div class="row-label">
                    <span>外观</span>
                    <small>浅色 / 深色 / 跟随系统</small>
                </div>
                <div class="seg">
                    <button v-for="o in themeOptions" :key="o.value" class="seg-btn" :class="{ on: s('theme') === o.value }" @click="set('theme', o.value)">{{ o.label }}</button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>主题色</span>
                    <small>界面高亮与按钮的主色</small>
                </div>
                <div class="colors">
                    <button
                        v-for="c in colorOptions"
                        :key="c.value"
                        class="color-dot"
                        :class="{ on: s('themeColor') === c.value }"
                        :style="{ background: c.color }"
                        :title="c.label"
                        @click="set('themeColor', c.value)"
                    ></button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>启动页</span>
                    <small>打开应用时进入的页面</small>
                </div>
                <div class="seg">
                    <button v-for="o in startOptions" :key="o.value" class="seg-btn" :class="{ on: s('startupPage') === o.value }" @click="onStartupPage(o.value)">{{ o.label }}</button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>启动问候语</span>
                    <small>首页显示「早上好」这类问候</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('greetings') === 'on'" @change="set('greetings', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>
        </section>

        <!-- ============ 声音 ============ -->
        <section class="card">
            <div class="card-head"><h3>声音</h3></div>

            <div class="row">
                <div class="row-label">
                    <span>音质选择</span>
                    <small>优先尝试的音质，取流失败自动降级</small>
                </div>
                <div class="seg">
                    <button v-for="q in qualityOptions" :key="q.value" class="seg-btn" :class="{ on: player.quality === q.value }" @click="player.setQuality(q.value)">{{ q.label }}</button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>播放模式</span>
                    <small>列表循环 / 单曲循环 / 随机播放</small>
                </div>
                <div class="seg">
                    <button v-for="m in modeOptions" :key="m.value" class="seg-btn" :class="{ on: player.mode === m.value }" @click="player.setMode(m.value)">{{ m.label }}</button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>全局音量</span>
                    <small>当前 {{ Math.round(player.volume * 100) }}%</small>
                </div>
                <div class="slider">
                    <input type="range" min="0" max="100" :value="Math.round(player.volume * 100)" @input="onVolume" />
                </div>
            </div>
        </section>

        <!-- ============ 歌词 ============ -->
        <section class="card">
            <div class="card-head"><h3>歌词</h3></div>

            <div class="row">
                <div class="row-label">
                    <span>歌词字号</span>
                    <small>全屏歌词的显示大小</small>
                </div>
                <div class="seg">
                    <button v-for="o in lyricSizeOptions" :key="o.value" class="seg-btn" :class="{ on: s('lyricsFontSize') === o.value }" @click="set('lyricsFontSize', o.value)">{{ o.label }}</button>
                </div>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>歌词翻译</span>
                    <small>优先显示翻译行（有翻译的歌曲）</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('lyricsTranslation') === 'on'" @change="set('lyricsTranslation', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>桌面歌词</span>
                    <small>右键播放栏「歌词」按钮开关；可拖动 / 缩放 / 鼠标穿透</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="desktopLyricOn" @change="toggleDesktopLyric($event)" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>

            <div class="row" v-if="desktopLyricOn">
                <div class="row-label">
                    <span>桌面歌词颜色</span>
                    <small>歌词文字的主色</small>
                </div>
                <div class="colors">
                    <button
                        v-for="c in lyricColors"
                        :key="c.value"
                        class="color-dot"
                        :class="{ on: lyricColor === c.value }"
                        :style="{ background: c.color, boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.9)' }"
                        :title="c.label"
                        @click="pickLyricColor(c.value)"
                    ></button>
                </div>
            </div>
        </section>

        <!-- ============ 系统 ============ -->
        <section class="card">
            <div class="card-head"><h3>系统</h3></div>

            <div class="row">
                <div class="row-label">
                    <span>开机自启动</span>
                    <small>登录系统后自动打开 Cool Music</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('autoStart') === 'on'" @change="set('autoStart', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>关闭窗口后隐藏 Dock 图标</span>
                    <small>从 Dock 隐藏，仅保留菜单栏图标</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('hideDockIcon') === 'on'" @change="set('hideDockIcon', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>阻止系统休眠</span>
                    <small>挂机听歌时不让系统睡眠</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('preventAppSuspension') === 'on'" @change="set('preventAppSuspension', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>

            <div class="row">
                <div class="row-label">
                    <span>禁用 GPU 加速</span>
                    <small>界面出现花屏时开启，重启后生效</small>
                </div>
                <label class="sw">
                    <input type="checkbox" :checked="s('gpuAcceleration') === 'on'" @change="set('gpuAcceleration', $event.target.checked ? 'on' : 'off')" />
                    <span class="sw-track"><span class="sw-thumb"></span></span>
                </label>
            </div>
        </section>

        <!-- ============ 关于 ============ -->
        <section class="card">
            <div class="card-head"><h3>关于 Cool Music</h3></div>
            <div class="about">
                <p>桌面音乐播放器，后台协议基于开源项目 MoeKoeMusic（kugoumusicapi），界面参考 QQ 音乐客户端布局。</p>
                <div class="about-update">
                    <UpdatePanel />
                </div>
                <div class="kv"><span>版本</span><span>{{ info.version || '1.1.0' }}</span></div>
                <div class="kv"><span>本地服务</span><span>{{ info.apiBase || '—' }}</span></div>
                <div class="kv"><span>数据目录</span><span class="path">{{ info.userData || '—' }}</span></div>
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { usePlayerStore } from '@/stores/player';
import { useSettingsStore } from '@/stores/settings';
import UpdatePanel from '@/components/UpdatePanel.vue';

const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const settings = useSettingsStore();

const info = ref({});
const desktopLyricOn = ref(false);
const lyricColor = ref('#ffffff');
const lyricColors = [
    { value: '#ffffff', label: '白色', color: '#ffffff' },
    { value: '#4ee08a', label: '绿色', color: '#4ee08a' },
    { value: '#ff7fae', label: '粉色', color: '#ff7fae' },
    { value: '#57a6ff', label: '蓝色', color: '#57a6ff' },
    { value: '#ffd75e', label: '黄色', color: '#ffd75e' }
];

const themeOptions = [
    { value: 'auto', label: '跟随系统' },
    { value: 'light', label: '浅色' },
    { value: 'dark', label: '深色' }
];
const colorOptions = [
    { value: 'green', label: '自然绿', color: '#21c26b' },
    { value: 'pink', label: '少女粉', color: '#ff6b9d' },
    { value: 'blue', label: '晴朗蓝', color: '#4a8cf7' },
    { value: 'orange', label: '暖橙', color: '#ff9a3c' }
];
const startOptions = [
    { value: 'discover', label: '发现音乐' },
    { value: 'library', label: '我的音乐' }
];
const qualityOptions = [
    { value: '128', label: '标准' },
    { value: '320', label: '高品质' },
    { value: 'flac', label: '无损' }
];
const modeOptions = [
    { value: 'loop', label: '列表循环' },
    { value: 'single', label: '单曲' },
    { value: 'shuffle', label: '随机' }
];
const lyricSizeOptions = [
    { value: 'small', label: '小' },
    { value: 'normal', label: '中' },
    { value: 'large', label: '大' }
];

const s = (key) => settings.get(key);
const set = (key, value) => settings.set(key, value);


const onStartupPage = async (v) => {
    await set('startupPage', v);
    router.push(v === 'library' ? '/library' : '/');
};

const onVolume = (e) => {
    player.setVolume(Number(e.target.value) / 100);
    window.cool?.store.set('volume', player.volume);
};

const toggleDesktopLyric = async (e) => {
    const on = e.target.checked;
    window.dispatchEvent(new CustomEvent('cool:desktop-lyric', { detail: on }));
    desktopLyricOn.value = on;
    await set('desktopLyrics', on ? 'on' : 'off');
};

const pickLyricColor = async (color) => {
    lyricColor.value = color;
    await window.cool?.lyric.setColor(color);
};

onMounted(async () => {
    await auth.refreshVip();
    if (window.cool) {
        info.value = await window.cool.info();
        desktopLyricOn.value = await window.cool.lyric.isOpen();
        const cfg = await window.cool.store.get('desktopLyric');
        if (cfg?.color) lyricColor.value = cfg.color;
    }
});
</script>

<style scoped>
.settings {
    padding-top: 16px;
    max-width: 800px;
    display: flex;
    flex-direction: column;
    gap: 16px;
}
.page-title {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 700;
}
.card {
    background: #fff;
    border-radius: var(--cm-radius-lg);
    box-shadow: var(--cm-shadow);
    padding: 18px 20px;
}
.card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
}
.card-head h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
}
.tag {
    font-size: 11px;
    color: #b07c1a;
    background: rgba(224, 161, 44, 0.14);
    border-radius: 10px;
    padding: 2px 9px;
}
.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 12px 0;
    border-top: 1px solid #f4f5f7;
}
.row-label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
}
.row-label span {
    font-size: 13px;
}
.row-label small {
    font-size: 11.5px;
    color: var(--cm-text-3);
    line-height: 1.5;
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
    border-radius: 10px;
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

.seg {
    display: inline-flex;
    background: var(--cm-bg);
    border-radius: 8px;
    padding: 2px;
    flex: 0 0 auto;
}
.seg-btn {
    height: 26px;
    padding: 0 13px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--cm-text-2);
    transition: background 0.15s, color 0.15s;
}
.seg-btn.on {
    background: #fff;
    color: var(--cm-green);
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(20, 30, 45, 0.08);
}

.colors {
    display: flex;
    gap: 9px;
    flex: 0 0 auto;
}
.color-dot {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid transparent;
    box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.9);
    transition: transform 0.12s, box-shadow 0.15s;
}
.color-dot:hover {
    transform: scale(1.1);
}
.color-dot.on {
    box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.9), 0 0 0 2px var(--cm-green);
}

.slider {
    width: 180px;
    flex: 0 0 auto;
}
.slider input {
    width: 100%;
    accent-color: var(--cm-green);
}

.about-update {
    padding: 14px 0 16px;
    border-bottom: 1px solid #f4f5f7;
    margin-bottom: 10px;
}

.about p {
    margin: 8px 0 12px;
    font-size: 12.5px;
    color: var(--cm-text-2);
    line-height: 1.7;
}
.kv {
    display: flex;
    gap: 12px;
    padding: 5px 0;
    font-size: 12px;
}
.kv span:first-child {
    width: 74px;
    color: var(--cm-text-3);
    flex: 0 0 74px;
}
.kv .path {
    word-break: break-all;
    user-select: text;
}
</style>
