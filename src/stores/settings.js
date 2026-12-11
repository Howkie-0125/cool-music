import { defineStore } from 'pinia';

// 与 MoeKoeMusic 对齐的设置项（本地持久化，部分项通过 IPC 真正生效）
const DEFAULTS = {
    // 界面
    theme: 'light',              // light | dark | auto
    themeColor: 'green',         // green | pink | blue | orange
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
            if (s.values.theme === 'dark') return true;
            if (s.values.theme === 'light') return false;
            return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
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
                    const dark = value === 'dark' || (value === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                    root.dataset.theme = dark ? 'dark' : 'light';
                    break;
                }
                case 'themeColor':
                    root.dataset.color = value;
                    break;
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
            this.apply('themeColor', this.values.themeColor);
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
