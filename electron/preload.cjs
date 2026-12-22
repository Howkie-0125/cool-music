// electron/preload.cjs —— 暴露给渲染进程的桥接 API
const { contextBridge, ipcRenderer } = require('electron');

const api = {
    info: () => ipcRenderer.invoke('app:info'),
    device: {
        get: () => ipcRenderer.invoke('device:get'),
        reset: () => ipcRenderer.invoke('device:reset')
    },
    auth: {
        save: (payload) => ipcRenderer.invoke('auth:save', payload),
        get: () => ipcRenderer.invoke('auth:get'),
        token: () => ipcRenderer.invoke('auth:token'),
        clear: () => ipcRenderer.invoke('auth:clear'),
        onLoginClaim: () => ipcRenderer.invoke('vip:onLogin')
    },
    vip: {
        status: () => ipcRenderer.invoke('vip:status'),
        claim: (opts) => ipcRenderer.invoke('vip:claim', opts),
        setEnabled: (enabled) => ipcRenderer.invoke('vip:setEnabled', enabled),
        onResult: (cb) => {
            const handler = (_e, payload) => cb(payload);
            ipcRenderer.on('vip-result', handler);
            return () => ipcRenderer.removeListener('vip-result', handler);
        }
    },
    store: {
        get: (key) => ipcRenderer.invoke('store:get', key),
        set: (key, value) => ipcRenderer.invoke('store:set', key, value)
    },
    // 桌面歌词
    lyric: {
        open: () => ipcRenderer.invoke('lyric:open'),
        close: () => ipcRenderer.invoke('lyric:close'),
        toggle: (force) => ipcRenderer.invoke('lyric:toggle', force),
        isOpen: () => ipcRenderer.invoke('lyric:isOpen'),
        update: (payload) => ipcRenderer.invoke('lyric:update', payload),
        saveSize: (size) => ipcRenderer.invoke('lyric:saveSize', size),
        setColor: (color) => ipcRenderer.invoke('lyric:setColor', color),
        // 来自桌面歌词窗的控制（上一首/下一首/播放暂停）
        onControl: (cb) => {
            const handler = (_e, action) => cb(action);
            ipcRenderer.on('player:control', handler);
            return () => ipcRenderer.removeListener('player:control', handler);
        }
    },
    window: {
        minimize: () => ipcRenderer.invoke('window:minimize'),
        toggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
        close: () => ipcRenderer.invoke('window:close')
    },
    openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
    // 推送播放状态给主进程（托盘菜单用）
    player: {
        setState: (state) => ipcRenderer.send('player:state', state)
    },
    // 在线升级
    update: {
        check: (opts) => ipcRenderer.invoke('update:check', opts),
        state: () => ipcRenderer.invoke('update:state'),
        download: () => ipcRenderer.invoke('update:download'),
        install: () => ipcRenderer.invoke('update:install'),
        version: () => ipcRenderer.invoke('update:version'),
        setConfig: (cfg) => ipcRenderer.invoke('update:config', cfg),
        getConfig: () => ipcRenderer.invoke('update:getConfig'),
        onState: (cb) => {
            const handler = (_e, payload) => cb(payload);
            ipcRenderer.on('update:state', handler);
            return () => ipcRenderer.removeListener('update:state', handler);
        }
    }
};

contextBridge.exposeInMainWorld('cool', api);
