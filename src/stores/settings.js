import { defineStore } from 'pinia';

// 与 MoeKoeMusic 对齐的设置项（本地持久化，部分项通过 IPC 真正生效）
const DEFAULTS = {
    // 界面
    theme: 'dark',               // light | dark（默认深色：对齐飞牛音乐界面）
    themeAccent: 'red',          // red | pink | purple | blue | green（对齐目标站主题色）
    advancedAnimations: 'on',    // on | off（对齐目标站「启用高级动画」，默认开）
    liquidGlass: 'off',          // on | off（对齐目标站「液态玻璃」，默认关）
    language: 'zh-CN',
    navigationMode: 'side',      // side | top（本应用固定侧栏，保留字段便于对齐）
    playerBarLayout: 'full',     // full | content
    nativeTitleBar: 'off',
    startupPage: 'discover',     // discover | library
    greetings: 'on',
    customTrayMenu: 'native',

    // 声音
    quality: '320',              // 128 | 320 | flac
    loudnessNormalization: 'off',
    pauseOnAudioOutputChange: 'off',
    audioOutputDevice: 'default',

    // 歌词
    lyricsTranslation: 'on',
    lyricsFontSize: 'normal',    // small | normal | large
    desktopLyrics: 'off',
    statusBarLyrics: 'off',

    // 系统
    gpuAcceleration: 'off',
    highDpi: 'off',
    minimizeToTray: 'on',
    hideDockIcon: 'off',
    autoStart: 'off',
    startMinimized: 'off',
    preventAppSuspension: 'off',
    proxy: 'off',
    proxyUrl: ''
};

const STORAGE_KEY = 'cm.settings';
const STYLE_KEY = 'cm.styleVersion';
const STYLE_VER = 'fnmusic-1';

// 一次性迁移：界面改版为「飞牛音乐」风格后，老用户首次启动默认深色 + 展开侧栏。
// 之后用户自己切换的主题/侧栏状态会被正常保留。
try {
    if (localStorage.getItem(STYLE_KEY) !== STYLE_VER) {
        localStorage.setItem(STYLE_KEY, STYLE_VER);
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const saved = JSON.parse(raw);
            if (saved.theme !== 'dark') {
                saved.theme = 'dark';
                localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
            }
        }
        localStorage.setItem('cm.sideCollapsed', '0');
    }
} catch {
    /* localStorage 不可用时忽略 */
}

const readSettings = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
    } catch {
        return { ...DEFAULTS };
    }
};

export const useSettingsStore = defineStore('settings', {
    state: () => ({
        values: readSettings()
    }),
    getters: {
        isDark(s) {
            return s.values.theme === 'dark';
        }
    },
    actions: {
        get(key) {
            return this.values[key];
        },

        async set(key, value) {
            this.values[key] = value;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.values));
            await this.apply(key, value);
            return value;
        },

        async apply(key, value) {
            const root = document.documentElement;
            switch (key) {
                case 'theme': {
                    root.dataset.theme = value === 'dark' ? 'dark' : 'light';
                    root.style.colorScheme = value === 'dark' ? 'dark' : 'light';
                    break;
                }
                case 'themeAccent': {
                    root.dataset.themeAccent = value;
                    document.body.dataset.themeAccent = value;
                    break;
                }
                case 'advancedAnimations': {
                    const on = value === 'on';
                    root.setAttribute('data-advanced-animations', String(on));
                    document.body.setAttribute('data-advanced-animations', String(on));
                    break;
                }
                case 'liquidGlass': {
                    const on = value === 'on';
                    root.setAttribute('data-liquid-glass', String(on));
                    document.body.setAttribute('data-liquid-glass', String(on));
                    break;
                }
                case 'lyricsFontSize':
                    root.dataset.lyricSize = value;
                    break;
                case 'gpuAcceleration':
                case 'highDpi':
                case 'minimizeToTray':
                case 'hideDockIcon':
                case 'autoStart':
                case 'startMinimized':
                case 'preventAppSuspension':
                case 'proxy':
                case 'proxyUrl':
                    // 这些项需要主进程生效
                    await window.cool?.store.set(`settings.${key}`, value);
                    break;
                default:
                    break;
            }
        },

        // 启动时把已保存的主题类生效
        initTheme() {
            this.apply('theme', this.values.theme);
            this.apply('themeAccent', this.values.themeAccent || 'red');
            this.apply('advancedAnimations', this.values.advancedAnimations || 'on');
            this.apply('liquidGlass', this.values.liquidGlass === 'on' ? 'on' : 'off');
            this.apply('lyricsFontSize', this.values.lyricsFontSize);
        },

        reset() {
            this.values = { ...DEFAULTS };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.values));
            this.initTheme();
        }
    }
});

export const SETTING_DEFAULTS = DEFAULTS;
export default useSettingsStore;
