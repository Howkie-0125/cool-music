// electron/main.js —— Cool Music 主进程
import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, dialog, powerSaveBlocker, globalShortcut } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import store from './store.js';
import createApiServer from './server/api.js';
import { getDevice, resetDevice } from './server/device.js';
import vip from './services/vipService.js';
import lyric from './services/desktopLyric.js';
import { setupUpdater } from './services/updater.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.env.NODE_ENV === 'development';
const DEV_URL = 'http://127.0.0.1:5173';

let mainWindow = null;
let tray = null;
let blockerId = null;
let apiPort = 6521;
// 托盘菜单展示的播放状态（由渲染进程推送）
let trayPlayer = { name: '', playing: false };
// 真正退出（托盘「退出」/ Cmd+Q / 自动更新）时才置 true，用来区分「关窗 = 收后台」
let isQuitting = false;

const settingOn = (key, fallback = true) => {
    const v = (store.get('settings') || {})[key];
    if (v === undefined) return fallback;
    return v === 'on' || v === true;
};

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

// macOS 上不隐藏 Dock 图标，正常显示
const createWindow = () => {
    const saved = store.get('windowState');
    const win = new BrowserWindow({
        width: saved?.width || 1200,
        height: saved?.height || 780,
        x: saved?.x,
        y: saved?.y,
        minWidth: 980,
        minHeight: 640,
        show: false,
        title: 'Cool Music',
        // QQ音乐同款：左上角红绿黄三灯，标题栏留给自绘
        titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
        trafficLightPosition: process.platform === 'darwin' ? { x: 18, y: 16 } : undefined,
        backgroundColor: '#f7f8fa',
        vibrancy: process.platform === 'darwin' ? 'sidebar' : undefined,
        visualEffectState: 'active',
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            webSecurity: false, // 允许直接播放 CDN 音频流
            backgroundThrottling: false
        }
    });

    win.once('ready-to-show', () => win.show());

    // 自检用：环境变量指定路径时，加载完成后自动截图（无需屏幕录制权限）
    const shotPath = process.env.CM_SHOT;
    if (shotPath) {
        win.webContents.once('did-finish-load', async () => {
            setTimeout(async () => {
                try {
                    const image = await win.webContents.capturePage();
                    const fs = await import('node:fs');
                    fs.writeFileSync(shotPath, image.toPNG());
                    console.log('[cool-music] 已截图', shotPath);
                } catch (e) {
                    console.error('[cool-music] 截图失败', e.message);
                }
            }, Number(process.env.CM_SHOT_DELAY || 3500));
        });
    }

    if (isDev) {
        win.loadURL(DEV_URL);
        win.webContents.once('did-finish-load', () => win.webContents.openDevTools({ mode: 'detach' }));
    } else {
        win.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    const persist = () => {
        if (win.isMaximized()) return;
        const b = win.getBounds();
        store.set('windowState', b);
    };
    win.on('resize', persist);
    win.on('move', persist);

    // 关闭按钮 = 收进托盘后台，音乐继续播；真正退出走托盘菜单
    win.on('close', (e) => {
        if (isQuitting) return;
        if (!settingOn('minimizeToTray', true)) return;
        // 托盘没建起来（极少见）时不能藏，否则用户找不回窗口
        if (!tray || tray.isDestroyed()) return;
        e.preventDefault();
        win.hide();
    });

    win.on('closed', () => { mainWindow = null; });

    // 外链走系统浏览器
    win.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });

    return win;
};

const createTray = () => {
    // 菜单栏模板图标：22pt（@2x=44px）。macOS 会按亮/暗自动反色。
    const dirs = [
        path.join(__dirname, '../build/icons'),
        path.join(process.resourcesPath || '', 'icons'),
        path.join(process.resourcesPath || '', 'build/icons')
    ];

    const loadFrom = (dir, base) => {
        // 优先 @2x，其次 1x，最后 @3x
        for (const suffix of ['@2x', '', '@3x']) {
            const file = path.join(dir, `${base}${suffix}.png`);
            const img = nativeImage.createFromPath(file);
            if (!img.isEmpty()) return { img, scale: suffix === '@2x' ? 2 : suffix === '@3x' ? 3 : 1 };
        }
        return null;
    };

    let picked = null;
    for (const dir of dirs) {
        picked = loadFrom(dir, 'trayTemplate');
        if (picked) break;
    }

    let image = nativeImage.createEmpty();
    if (picked) {
        image = picked.img;
        // 明确告诉系统这是 2x 图，避免被当成 44pt 撑大
        if (picked.scale > 1) {
            image = nativeImage.createEmpty();
            image.addRepresentation({
                scaleFactor: picked.scale,
                buffer: picked.img.toPNG()
            });
        }
    }
    if (process.platform === 'darwin') image.setTemplateImage(true);
    tray = new Tray(image);
    tray.setToolTip('Cool Music');
    refreshTrayMenu();
    // 左键点托盘图标 = 显示窗口（Windows 习惯）
    tray.on('click', () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    });
};

// 托盘右键菜单：显示当前播放歌曲 + 上一首 / 暂停播放 / 下一首
const refreshTrayMenu = () => {
    if (!tray || tray.isDestroyed()) return;
    const send = (action) => mainWindow?.webContents.send('player:control', action);
    const hasSong = !!trayPlayer.name;
    const menu = Menu.buildFromTemplate([
        { label: '显示主窗口', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
        { type: 'separator' },
        { label: hasSong ? `正在播放：${trayPlayer.name}` : '未在播放', enabled: false },
        { type: 'separator' },
        { label: '上一首', enabled: hasSong, click: () => send('prev') },
        { label: trayPlayer.playing ? '暂停' : '播放', enabled: hasSong, click: () => send('toggle') },
        { label: '下一首', enabled: hasSong, click: () => send('next') },
        { type: 'separator' },
        { label: '退出 Cool Music', click: () => { isQuitting = true; app.quit(); } }
    ]);
    tray.setContextMenu(menu);
};

// 去掉 File / Edit / View 那一行原生菜单栏
// macOS 仍保留最简应用菜单（否则 Cmd+C/V/Q 这些系统快捷键会失效）
const setupApplicationMenu = () => {
    if (process.platform === 'darwin') {
        Menu.setApplicationMenu(Menu.buildFromTemplate([
            { role: 'appMenu' },
            { role: 'editMenu' },
            { role: 'windowMenu' }
        ]));
    } else {
        Menu.setApplicationMenu(null);
    }
};

// 键盘媒体键（上一首 / 下一首 / 播放暂停 / 停止）
// macOS / Linux 走 globalShortcut；Windows 改用渲染层的 MediaSession（系统 SMTC），
// 因为 Windows 的媒体键常被其他播放器独占，RegisterHotKey 拿不到（实测 register 返回 false）
const MEDIA_KEYS = [
    ['MediaPlayPause', 'toggle'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['MediaStop', 'stop']
];

const registerMediaKeys = () => {
    if (process.platform === 'win32') return;
    for (const [accelerator, action] of MEDIA_KEYS) {
        try {
            const ok = globalShortcut.register(accelerator, () => {
                mainWindow?.webContents.send('player:control', action);
            });
            if (!ok) console.warn('[media] 媒体键被占用，注册失败:', accelerator);
        } catch (e) {
            console.warn('[media] 媒体键注册异常:', accelerator, e?.message || e);
        }
    }
};

// 把设置项真正落到系统层
const applySystemSetting = (key, value) => {
    const on = value === 'on' || value === true;
    try {
        switch (key) {
            case 'autoStart':
                app.setLoginItemSettings({ openAtLogin: on, openAsHidden: false });
                break;
            case 'hideDockIcon':
                if (process.platform === 'darwin' && app.dock) {
                    on ? app.dock.hide() : app.dock.show();
                }
                break;
            case 'preventAppSuspension':
                if (on && !blockerId) {
                    blockerId = powerSaveBlocker.start('prevent-display-sleep');
                } else if (!on && blockerId) {
                    powerSaveBlocker.stop(blockerId);
                    blockerId = null;
                }
                break;
            default:
                break;
        }
    } catch (e) {
        console.warn('[settings] 应用失败', key, e.message);
    }
};

const registerIpc = () => {
    ipcMain.handle('app:info', () => ({
        version: app.getVersion(),
        platform: process.platform,
        apiPort,
        apiBase: `http://127.0.0.1:${apiPort}`,
        userData: app.getPath('userData')
    }));

    ipcMain.handle('device:get', () => getDevice());
    ipcMain.handle('device:reset', () => resetDevice());

    // 登录状态持久化（token 只在主进程落盘，渲染进程只拿展示用的信息）
    ipcMain.handle('auth:save', (_e, payload) => {
        const prev = store.get('auth') || {};
        const auth = {
            token: payload.token || prev.token || '',
            userid: payload.userid || prev.userid || '',
            dfid: payload.dfid || prev.dfid || '',
            nickname: payload.nickname || prev.nickname || '',
            avatar: payload.avatar || prev.avatar || '',
            vipType: payload.vipType ?? prev.vipType ?? 0,
            loggedAt: new Date().toISOString()
        };
        store.set('auth', auth);
        return auth;
    });
    ipcMain.handle('auth:get', () => {
        const a = store.get('auth');
        if (!a) return null;
        const { token, ...safe } = a;
        return { ...safe, hasToken: !!token };
    });
    ipcMain.handle('auth:token', () => store.get('auth')?.token || '');
    ipcMain.handle('auth:clear', () => {
        store.set('auth', null);
        return true;
    });

    // 每日会员领取
    ipcMain.handle('vip:status', () => vip.getVipStatus());
    ipcMain.handle('vip:claim', async (_e, opts = {}) => vip.claimVip({ source: opts.source || 'manual' }));
    ipcMain.handle('vip:setEnabled', (_e, enabled) => vip.setVipEnabled(enabled));

    // 登录成功后触发领取
    ipcMain.handle('vip:onLogin', async () => {
        const cfg = store.get('vip');
        if (cfg.onLogin === false) return { skipped: true, message: '登录自动领取已关闭' };
        return vip.claimVip({ source: 'login' });
    });

    ipcMain.handle('store:get', (_e, key) => store.get(key));
    ipcMain.handle('store:set', (_e, key, value) => {
        // 支持 settings.xxx 这种写法，落到 settings 子对象里
        if (key.startsWith('settings.')) {
            const k = key.slice('settings.'.length);
            const settings = { ...(store.get('settings') || {}), [k]: value };
            store.set('settings', settings);
            applySystemSetting(k, value);
            return value;
        }
        store.set(key, value);
        return value;
    });

    // 桌面歌词
    ipcMain.handle('lyric:open', () => { lyric.createDesktopLyric(); return true; });
    ipcMain.handle('lyric:close', () => { lyric.closeDesktopLyric(); return false; });
    ipcMain.handle('lyric:toggle', (_e, force) => {
        if (typeof force === 'boolean') {
            force ? lyric.createDesktopLyric() : lyric.closeDesktopLyric();
            return force;
        }
        return lyric.toggleDesktopLyric();
    });
    ipcMain.handle('lyric:isOpen', () => lyric.isDesktopLyricOpen());
    ipcMain.handle('lyric:update', (_e, payload) => { lyric.pushLyric(payload); return true; });
    ipcMain.handle('lyric:saveSize', (_e, size) => lyric.setLyricFontSize(size));
    ipcMain.handle('lyric:setColor', (_e, color) => lyric.setLyricColor(color));
    ipcMain.on('lyric:setLock', (_e, locked) => lyric.setLyricLock(locked));
    ipcMain.on('lyric:contextMenu', () => lyric.showLyricContextMenu());
    // 桌面歌词窗的控制按钮 → 转发回主窗口的操作
    ipcMain.on('lyric:control', (_e, { action }) => {
        if (action === 'close') { lyric.closeDesktopLyric(); return; }
        mainWindow?.webContents.send('player:control', action);
    });

    // 渲染进程推送播放状态（托盘菜单显示当前歌曲 / 播放按钮文案）
    ipcMain.on('player:state', (_e, state) => {
        const next = {
            name: String(state?.name || ''),
            playing: !!state?.playing
        };
        if (next.name === trayPlayer.name && next.playing === trayPlayer.playing) return;
        trayPlayer = next;
        refreshTrayMenu();
    });

    ipcMain.handle('window:minimize', () => mainWindow?.minimize());
    ipcMain.handle('window:toggleMaximize', () => {
        if (!mainWindow) return;
        mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    });
    ipcMain.handle('window:close', () => {
        if (!mainWindow) return;
        if (settingOn('minimizeToTray', true)) mainWindow.hide();
        else mainWindow.close();
    });
    ipcMain.handle('app:openExternal', (_e, url) => shell.openExternal(url));
};

app.on('ready', async () => {
    try {
        const res = await createApiServer(6521);
        apiPort = res.port;
        global.__COOL_API_BASE__ = `http://127.0.0.1:${apiPort}`;
    } catch (e) {
        console.error('[cool-music] API 服务启动失败', e);
        dialog.showErrorBox('启动失败', `本地音乐服务无法启动：${e.message}`);
    }

    registerIpc();
    setupApplicationMenu();
    registerMediaKeys();
    mainWindow = createWindow();
    try {
        createTray();
    } catch (e) {
        console.warn('[cool-music] 托盘创建失败（不影响主功能）:', e?.message || e);
    }

    // 在线升级
    try {
        setupUpdater(mainWindow, ipcMain);
    } catch (e) {
        console.warn('[cool-music] 更新模块初始化失败:', e?.message || e);
    }

    // 每日 00:01 自动领取 + 启动补领
    await vip.startVipScheduler();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
    // 窗口被收进后台（隐藏）时，点 Dock 图标要能唤回来
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
        return;
    }
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
});

app.on('before-quit', () => {
    isQuitting = true;
    vip.stopVipScheduler();
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});
