// electron/services/updater.js —— 在线升级
//
// 支持两种来源：
//   1. Gitee 仓库（读 release/manifest.json 或 package.json 的 version）
//   2. 自建 JSON 清单（可控、可在内网分发）：
//      { "version": "1.3.5", "notes": "...", "files": { "darwin-arm64": "https://.../Cool Music-1.3.5-arm64.dmg", "win32-x64": "https://.../Cool Music Setup 1.3.5.exe" } }
//
// 流程：检查更新 → 下载到临时目录 → 提示用户 → 打开安装包（macOS 挂载 dmg / Windows 启动 exe）
import { app, shell, dialog, BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import store from '../store.js';

let mainWindowRef = null;
let state = {
    status: 'idle',        // idle | checking | available | downloading | downloaded | up-to-date | error
    info: null,
    progress: 0,
    error: ''
};

const log = (...a) => console.log('[updater]', ...a);

const platformKey = () => {
    const p = process.platform === 'darwin' ? 'darwin' : process.platform === 'win32' ? 'win32' : 'linux';
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
    return `${p}-${arch}`;
};

// 版本比较：a > b 返回 1
const compareVersion = (a, b) => {
    const pa = String(a).replace(/^v/, '').split('.').map(Number);
    const pb = String(b).replace(/^v/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        const x = pa[i] || 0, y = pb[i] || 0;
        if (x > y) return 1;
        if (x < y) return -1;
    }
    return 0;
};

const emit = (patch) => {
    state = { ...state, ...patch };
    mainWindowRef?.webContents.send('update:state', state);
};

/**
 * 检查清单式更新
 */
const checkManifest = async (url) => {
    const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) throw new Error(`清单请求失败: ${res.status}`);
    const data = await res.json();
    const current = app.getVersion();
    const latest = String(data.version || '').replace(/^v/, '');
    if (!latest) throw new Error('清单缺少 version 字段');

    if (compareVersion(latest, current) <= 0) {
        emit({ status: 'up-to-date', info: null, progress: 0 });
        return { available: false, current, latest };
    }

    const fileUrl = data.files?.[platformKey()] || '';
    emit({
        status: 'available',
        info: {
            version: latest,
            current,
            notes: data.notes || '',
            url: fileUrl,
            size: data.size || 0,
            publishedAt: data.publishedAt || ''
        },
        progress: 0
    });
    return { available: true, current, latest, url: fileUrl };
};

/**
 * 更新源站点配置
 *
 * 两个源都读仓库里的同一份 update/manifest.json：
 *   - Gitee:  https://gitee.com/{owner}/{repo}/raw/master/<path>（302 到 CDN）
 *   - GitHub: https://raw.githubusercontent.com/{owner}/{repo}/main/<path>
 * 读不到清单时退化为读 package.json 的 version，只做版本提示。
 */
const SITES = {
    gitee: {
        name: 'Gitee',
        owner: 'Howkie',
        repo: 'cool-music',
        branch: 'master',
        rawBase: () => 'https://gitee.com/Howkie/cool-music/raw/master',
        releasesUrl: () => 'https://gitee.com/Howkie/cool-music/releases'
    },
    github: {
        name: 'GitHub',
        owner: 'Howkie-0125',
        repo: 'cool-music',
        branch: 'main',
        rawBase: () => 'https://raw.githubusercontent.com/Howkie-0125/cool-music/main',
        releasesUrl: () => 'https://github.com/Howkie-0125/cool-music/releases',
        // raw.githubusercontent.com 在部分网络环境不可达，改用 GitHub API 读文件内容
        // （api.github.com 通常能通；未认证有 60 次/小时的限额，足够启动检查）
        apiBase: () => 'https://api.github.com/repos/Howkie-0125/cool-music/contents'
    }
};

const fetchRawFrom = async (site, pathname) => {
    const url = `${site.rawBase()}/${pathname}?t=${Date.now()}`;
    const res = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'cool-music', 'Cache-Control': 'no-cache' }
    });
    if (!res.ok) throw new Error(`${site.name} 请求失败: ${res.status}`);
    return res;
};

// GitHub：raw 域名不可达时走 API（返回的 body 就是文件原文，配合 Accept 头）
const fetchGithubApi = async (site, pathname) => {
    const url = `${site.apiBase()}/${pathname}`;
    const res = await fetch(url, {
        headers: {
            Accept: 'application/vnd.github.raw+json',
            'User-Agent': 'cool-music'
        }
    });
    if (!res.ok) throw new Error(`${site.name} 请求失败: ${res.status}`);
    return res;
};

// 统一入口：github 先试 API（更稳），失败再回退 raw
const fetchSiteFile = async (siteKey, site, pathname) => {
    if (siteKey === 'github') {
        try {
            return await fetchGithubApi(site, pathname);
        } catch (e) {
            log('github api 读取失败，回退 raw:', e.message);
        }
    }
    return fetchRawFrom(site, pathname);
};

const checkSite = async (siteKey) => {
    const current = app.getVersion();
    const site = SITES[siteKey];
    if (!site) throw new Error(`未知更新源: ${siteKey}`);
    const fetchRaw = (p) => fetchSiteFile(siteKey, site, p);

    // 优先读专门的更新清单
    let manifest = null;
    try {
        const res = await fetchRaw('update/manifest.json');
        manifest = await res.json();
    } catch {
        manifest = null;
    }

    // 没有清单就退化为读 package.json 的版本号
    if (!manifest) {
        const res = await fetchRaw('package.json');
        const pkg = await res.json();
        const latest = String(pkg.version || '').replace(/^v/, '');
        if (!latest) throw new Error('未找到版本号');

        if (compareVersion(latest, current) <= 0) {
            emit({ status: 'up-to-date', info: null, progress: 0 });
            return { available: false, current, latest };
        }
        emit({
            status: 'available',
            info: {
                version: latest,
                current,
                notes: `请前往 ${site.name} Releases 页面下载新版本`,
                url: site.releasesUrl(),
                size: 0,
                external: true
            },
            progress: 0
        });
        return { available: true, current, latest, external: true };
    }

    const latest = String(manifest.version || '').replace(/^v/, '');
    if (!latest) throw new Error('清单缺少 version 字段');

    if (compareVersion(latest, current) <= 0) {
        emit({ status: 'up-to-date', info: null, progress: 0 });
        return { available: false, current, latest };
    }

    const key = platformKey();
    const fileUrl = manifest.files?.[key] || '';
    emit({
        status: 'available',
        info: {
            version: latest,
            current,
            notes: manifest.notes || '',
            url: fileUrl,
            size: fileUrl ? (manifest.size || 0) : 0,
            publishedAt: manifest.publishedAt || '',
            external: !fileUrl || fileUrl === ''   // 没配直链就引导去 releases 页
        },
        progress: 0
    });
    return { available: true, current, latest, url: fileUrl };
};

/**
 * 对外：检查更新
 * @param {{ source?: 'gitee'|'github'|'manifest', manifestUrl?: string }} opts
 */
export const checkUpdate = async (opts = {}) => {
    emit({ status: 'checking', progress: 0, error: '' });
    try {
        const cfg = store.get('update') || {};
        const raw = opts.source || cfg.source || 'gitee';
        // 更新源只保留两个：国内 = Gitee，海外 = GitHub；旧版本的自定义清单源统一回落到国内
        const source = raw === 'github' ? 'github' : 'gitee';
        if (source === 'gitee' || source === 'github') {
            const r = await checkSite(source);
            log(`${source} 检查结果`, r);
            return r;
        }
        const url = opts.manifestUrl || cfg.manifestUrl || '';
        if (!url) {
            emit({ status: 'error', error: '未配置更新清单地址', progress: 0 });
            return { available: false, error: '未配置更新清单地址' };
        }
        const r = await checkManifest(url);
        log('manifest 检查结果', r);
        return r;
    } catch (e) {
        log('检查失败', e.message);
        emit({ status: 'error', error: e.message || '检查更新失败', progress: 0 });
        return { available: false, error: e.message };
    }
};

/**
 * 下载更新包（清单模式：流式下载到临时目录）
 */
export const downloadUpdate = async () => {
    const info = state.info;
    if (!info?.url) {
        emit({ status: 'error', error: '没有可下载的安装包', progress: 0 });
        return { ok: false, error: '没有可下载的安装包' };
    }

    emit({ status: 'downloading', progress: 0 });

    const cfg = store.get('update') || {};
    const platform = process.platform;
    const ext = info.url.split('.').pop()?.split('?')[0] || (platform === 'win32' ? 'exe' : 'dmg');
    const dir = path.join(os.tmpdir(), 'cool-music-update');
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `CoolMusic-${info.version}.${ext}`);

    try {
        const res = await fetch(info.url);
        if (!res.ok) throw new Error(`下载失败: ${res.status}`);

        const total = Number(res.headers.get('content-length') || info.size || 0);
        const file = fs.createWriteStream(filePath);
        const reader = res.body.getReader();
        let received = 0;
        let lastTick = 0;

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            file.write(Buffer.from(value));
            received += value.length;
            const now = Date.now();
            if (now - lastTick > 200) {
                lastTick = now;
                emit({ progress: total ? Math.round((received / total) * 100) : 0 });
            }
        }
        await new Promise((r) => file.end(r));

        store.merge('update', { lastDownload: { version: info.version, path: filePath, time: new Date().toISOString() } });
        emit({ status: 'downloaded', progress: 100, info: { ...info, path: filePath } });
        log('下载完成', filePath);
        return { ok: true, path: filePath };
    } catch (e) {
        log('下载失败', e.message);
        emit({ status: 'error', error: e.message || '下载失败' });
        return { ok: false, error: e.message };
    }
};

/**
 * 打开已下载的安装包并退出应用
 */
export const installUpdate = async () => {
    const p = state.info?.path || store.get('update')?.lastDownload?.path;
    if (!p || !fs.existsSync(p)) {
        return { ok: false, error: '安装包不存在，请重新下载' };
    }
    try {
        await shell.openPath(p);
        // 给系统一点时间接管，然后退出，让用户完成安装
        setTimeout(() => {
            BrowserWindow.getAllWindows().forEach((w) => w.destroy());
            app.quit();
        }, 1200);
        return { ok: true };
    } catch (e) {
        return { ok: false, error: e.message };
    }
};

export const getUpdateState = () => state;
export const getAppVersion = () => app.getVersion();

/**
 * 注册 IPC
 */
export const setupUpdater = (mainWindow, ipcMain) => {
    mainWindowRef = mainWindow;
    emit({ status: 'idle' });

    ipcMain.handle('update:check', (_e, opts) => checkUpdate(opts));
    ipcMain.handle('update:state', () => state);
    ipcMain.handle('update:download', () => downloadUpdate());
    ipcMain.handle('update:install', () => installUpdate());
    ipcMain.handle('update:version', () => app.getVersion());
    ipcMain.handle('update:config', (_e, cfg) => {
        store.merge('update', cfg);
        return store.get('update');
    });
    ipcMain.handle('update:getConfig', () => store.get('update') || {});

    // 启动后延迟检查一次（不打扰用户，静默检查）
    setTimeout(() => { checkUpdate({ source: store.get('update')?.source || 'gitee' }); }, 8000);
};

export default { setupUpdater, checkUpdate, downloadUpdate, installUpdate, getUpdateState, getAppVersion };
