// electron/desktop-lyric-preload.cjs —— 桌面歌词窗的桥接
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopLyric', {
    onUpdate: (cb) => {
        const handler = (_e, payload) => cb(payload);
        ipcRenderer.on('lyric:update', handler);
        return () => ipcRenderer.removeListener('lyric:update', handler);
    },
    prev: () => ipcRenderer.send('lyric:control', { action: 'prev' }),
    next: () => ipcRenderer.send('lyric:control', { action: 'next' }),
    toggle: () => ipcRenderer.send('lyric:control', { action: 'toggle' }),
    close: () => ipcRenderer.send('lyric:control', { action: 'close' }),
    saveSize: (size) => ipcRenderer.invoke('lyric:saveSize', size),
    setLock: (locked) => ipcRenderer.send('lyric:setLock', locked),
    showContextMenu: () => ipcRenderer.send('lyric:contextMenu')
});
