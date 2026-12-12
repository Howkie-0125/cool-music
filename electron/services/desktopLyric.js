// electron/services/desktopLyric.js —— 桌面歌词独立窗口
//
// 特性：
//   - 无边框 + 透明 + 全屏置顶 + 不抢焦点（点击不激活）
//   - 鼠标穿透锁：锁定后鼠标事件直接穿过歌词（可正常操作下面的窗口）
//   - 可拖动 / 可缩放，位置与字号持久化
//   - 主进程收到渲染层的歌词推送后转发给歌词窗
import { BrowserWindow, screen, Menu, app } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import store from '../store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let win = null;
let locked = false;

const DEFAULTS = () => ({
    width: 720,
    height: 108,
    x: null,
    y: null,
    fontSize: 26,
    color: '#ffffff'
});

const getConfig = () => {
    const saved = store.get('desktopLyric') || {};
    return { ...DEFAULTS(), ...saved };
};

const saveBounds = () => {
    if (!win || win.isDestroyed()) return;
    const b = win.getBounds();
    store.set('desktopLyric', { ...getConfig(), x: b.x, y: b.y, width: b.width, height: b.height });
};

export const createDesktopLyric = () => {
    if (win && !win.isDestroyed()) {
        win.show();
        return win;
    }

    const cfg = getConfig();
    const { workArea } = screen.getPrimaryDisplay();

    // 默认停在屏幕底部居中（播放栏上方那一带）
    const x = cfg.x ?? Math.round(workArea.x + (workArea.width - cfg.width) / 2);
    const y = cfg.y ?? Math.round(workArea.y + workArea.height - cfg.height - 96);

    win = new BrowserWindow({
        width: cfg.width,
        height: cfg.height,
        x,
        y,
        minWidth: 320,
        minHeight: 70,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        resizable: true,
        movable: true,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        focusable: true,
        show: false,
        // macOS：不显示在 Dock，也不抢焦点
        acceptFirstMouse: true,
        // Windows：透明窗默认会带白底闪烁，需要显式指定
        ...(process.platform === 'win32' ? { thickFrame: false, roundedCorners: false } : {}),
        webPreferences: {
            // Windows 上 DPI 缩放会让歌词发虚，强制 1:1 渲染
            zoomFactor: 1,
            preload: path.join(__dirname, '../desktop-lyric-preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false
        }
    });

    // 置顶到最前（floating 层），并且跨所有桌面空间
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    if (process.platform === 'darwin') {
        win.setWindowButtonVisibility(false);
    }

    win.loadFile(path.join(__dirname, '../desktop-lyric.html'));
    win.once('ready-to-show', () => {
        win.showInactive(); // 不抢焦点

        // Windows：透明窗 + 系统缩放下文字容易糊，
        // 锁定缩放比例为 1，并关掉子像素抗锯齿（透明背景上会出彩边）
        if (process.platform === 'win32') {
            win.webContents.setZoomFactor(1);
            win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
            win.webContents.insertCSS(`
                :root {
                    text-rendering: geometricPrecision;
                    font-synthesis: none;
                }
            `).catch(() => {});
        }
        // 把字号与颜色推给窗口
        win.webContents.send('lyric:update', {
            current: '',
            next: '',
            playing: false,
            color: getConfig().color
        });
    });

    win.on('moved', saveBounds);
    win.on('resized', saveBounds);
    win.on('close', () => console.log('[lyric] 窗口收到 close 事件'));
    win.on('closed', () => {
        console.log('[lyric] 窗口已关闭');
        win = null;
    });
    win.webContents.on('render-process-gone', (_e, d) => console.log('[lyric] 渲染进程异常', d));
    win.webContents.on('destroyed', () => console.log('[lyric] webContents destroyed'));

    return win;
};

export const closeDesktopLyric = () => {
    if (win && !win.isDestroyed()) {
        saveBounds();
        win.close();
    }
    win = null;
};

export const toggleDesktopLyric = () => {
    if (win && !win.isDestroyed()) {
        closeDesktopLyric();
        return false;
    }
    createDesktopLyric();
    return true;
};

export const isDesktopLyricOpen = () => !!(win && !win.isDestroyed());

export const getDesktopLyric = () => win;

// 渲染层推送来的歌词内容 → 转给歌词窗
export const pushLyric = (payload) => {
    if (win && !win.isDestroyed()) {
        win.webContents.send('lyric:update', { ...payload, color: getConfig().color });
    }
};

// 锁定：鼠标穿透（transparent + ignore mouse events）
export const setLyricLock = (val) => {
    locked = !!val;
    if (win && !win.isDestroyed()) {
        win.setIgnoreMouseEvents(locked, { forward: true });
    }
    store.set('desktopLyric', { ...getConfig(), locked });
    return locked;
};

export const setLyricFontSize = (size) => {
    const cfg = getConfig();
    store.set('desktopLyric', { ...cfg, fontSize: size });
    return size;
};

export const setLyricColor = (color) => {
    const cfg = getConfig();
    store.set('desktopLyric', { ...cfg, color });
    if (win && !win.isDestroyed()) {
        win.webContents.send('lyric:update', { color });
    }
    return color;
};

export const showLyricContextMenu = () => {
    const cfg = getConfig();
    const colors = [
        { label: '白色', value: '#ffffff' },
        { label: '绿色', value: '#4ee08a' },
        { label: '粉色', value: '#ff7fae' },
        { label: '蓝色', value: '#57a6ff' },
        { label: '黄色', value: '#ffd75e' }
    ];
    const menu = Menu.buildFromTemplate([
        { label: '桌面歌词', enabled: false },
        { type: 'separator' },
        ...colors.map((c) => ({
            label: c.label,
            type: 'radio',
            checked: cfg.color === c.value,
            click: () => setLyricColor(c.value)
        })),
        { type: 'separator' },
        { label: '鼠标穿透', type: 'checkbox', checked: locked, click: () => setLyricLock(!locked) },
        { label: '关闭桌面歌词', click: () => closeDesktopLyric() }
    ]);
    menu.popup({ window: win });
};

export default {
    createDesktopLyric,
    closeDesktopLyric,
    toggleDesktopLyric,
    isDesktopLyricOpen,
    getDesktopLyric,
    pushLyric,
    setLyricLock,
    setLyricFontSize,
    setLyricColor,
    showLyricContextMenu
};
