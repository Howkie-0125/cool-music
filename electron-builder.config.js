/** @type {import('electron-builder').Configuration} */
export default {
    publish: null,
    appId: 'com.howkie.coolmusic',
    productName: 'Cool Music',
    copyright: '© 2026 Cool Music',
    // 使用本地已下载的 Electron，避免打包时联网下载
    electronDist: process.env.EB_ELECTRON_DIST || '/tmp/edist',
    electronVersion: '31.7.7',
    directories: {
        output: 'release',
        buildResources: 'build'
    },
    files: [
        'dist/**/*',
        'electron/**/*',
        'vendor/**/*',
        'package.json'
    ],
    // vendor 里的后端依赖需要一起打包
    asarUnpack: [
        'vendor/**/*',
        'node_modules/**/*'
    ],
    extraResources: [
        { from: 'build/icons/trayTemplate.png', to: 'icons/trayTemplate.png' },
        { from: 'build/icons/trayTemplate@2x.png', to: 'icons/trayTemplate@2x.png' },
        { from: 'build/icons/trayTemplate@3x.png', to: 'icons/trayTemplate@3x.png' },
        { from: 'build/icon.icns', to: 'icons/icon.icns' }
    ],
    extraMetadata: {
        main: 'electron/main.js'
    },
    mac: {
        category: 'public.app-category.music',
        icon: 'build/icon.icns',
        target: [
            { target: 'dmg', arch: ['arm64'] },
            { target: 'zip', arch: ['arm64'] }
        ],
        darkModeSupport: true,
        hardenedRuntime: false,
        gatekeeperAssess: false
    },
    win: {
        icon: 'build/icons/icon.png',
        target: [{ target: 'nsis', arch: ['x64'] }]
    },
    linux: {
        icon: 'build/icons',
        category: 'AudioVideo',
        target: ['AppImage']
    }
};
