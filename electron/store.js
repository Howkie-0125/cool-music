// electron/store.js —— 极简配置持久化
// 默认落在 Electron 的 userData 目录；脱离 Electron 运行（单测/CLI）时回落到 ~/.cool-music
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let cache = null;
let filePath = null;

const resolveUserData = () => {
    try {
        const { app } = require('electron');
        if (app?.getPath) return app.getPath('userData');
    } catch {
        /* 非 Electron 环境 */
    }
    return path.join(os.homedir(), '.cool-music');
};

const defaults = () => ({
    windowState: null,
    device: null,
    auth: null,           // { token, userid, nickname, avatar, vipType, dfid }
    vip: {
        enabled: true,        // 每天 00:01 自动领取
        onLogin: true,        // 登录后自动领取
        lastClaimDate: '',    // YYYY-MM-DD
        lastResult: null,     // { ok, message, time, hours }
        history: []           // 最近 30 条记录
    },
    preferQuality: '320',
    volume: 0.66,
    update: {
        source: 'manifest',      // manifest | github
        manifestUrl: '',         // 自定义更新清单地址
        owner: 'howkie',
        repo: 'cool-music',
        lastDownload: null
    }
});

const getPath = () => {
    if (!filePath) filePath = path.join(resolveUserData(), 'coolmusic.json');
    return filePath;
};

const read = () => {
    if (cache) return cache;
    let disk = {};
    try {
        disk = JSON.parse(fs.readFileSync(getPath(), 'utf8'));
    } catch {
        disk = {};
    }
    const base = defaults();
    cache = { ...base, ...disk, vip: { ...base.vip, ...(disk.vip || {}) } };
    return cache;
};

const flush = () => {
    try {
        fs.mkdirSync(path.dirname(getPath()), { recursive: true });
        fs.writeFileSync(getPath(), JSON.stringify(cache, null, 2));
    } catch (e) {
        console.error('[store] 写入失败', e.message);
    }
};

export const store = {
    get(key) {
        const data = read();
        return key ? data[key] : data;
    },
    set(key, value) {
        const data = read();
        data[key] = value;
        flush();
        return value;
    },
    merge(key, patch) {
        const data = read();
        data[key] = { ...(data[key] || {}), ...patch };
        flush();
        return data[key];
    },
    reload() {
        cache = null;
        return read();
    },
    path: getPath
};

export default store;
