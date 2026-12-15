/** @type {import('electron-builder').Configuration} */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
// 与 devDependencies 里实际安装的 Electron 对齐，避免打包版本和开发版本不一致
const localElectronVersion = require('./node_modules/electron/package.json').version;

export default {
    publish: null,
    appId: 'com.howkie.coolmusic',
    productName: 'Cool Music',
    copyright: '© 2026 Cool Music',
    // 用本地已安装的 Electron，避免打包时联网下载。
    // 两个平台都用 node_modules 里的发行版 —— 之前 macOS 依赖 /tmp/edist，
    // 而 /tmp 会被系统清理（Electron.app 只剩空壳），导致 "corrupted Electron dist"。
    electronDist: process.env.EB_ELECTRON_DIST || path.resolve('node_modules/electron/dist'),
    electronVersion: process.env.EB_ELECTRON_VERSION || localElectronVersion,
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
    dmg: {
        contents: [
            { x: 140, y: 200, type: 'file' },
            { x: 400, y: 200, type: 'link', path: '/Applications' },
            { x: 140, y: 380, type: 'file', path: 'build/dist-extras/首次安装必读.txt' },
            { x: 400, y: 380, type: 'file', path: 'build/dist-extras/修复打开.command' }
        ],
        window: { width: 540, height: 480 }
    },
    extraResources: [
        { from: 'build/icons/trayTemplate.png', to: 'icons/trayTemplate.png' },
        { from: 'build/icons/trayTemplate@2x.png', to: 'icons/trayTemplate@2x.png' },
        { from: 'build/icons/trayTemplate@3x.png', to: 'icons/trayTemplate@3x.png' },
        { from: 'build/icon.icns', to: 'icons/icon.icns' }
    ],
    extraFiles: [],
    afterPack: './scripts/after-pack-sign.cjs',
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
        // 无 Developer ID 证书时 electron-builder 会自动做 ad-hoc 签名
        // （不要设 identity: null，那会完全跳过签名，产物无签名更麻烦）
        hardenedRuntime: false,
        gatekeeperAssess: false,
        entitlements: 'build/entitlements.mac.plist',
        entitlementsInherit: 'build/entitlements.mac.plist'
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
