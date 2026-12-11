// electron-builder afterPack 钩子：强制 ad-hoc 签名
// 无 Developer ID 证书时 electron-builder 会跳过签名，导致产物无签名、Gatekeeper 拦截更严。
// 这里显式做 ad-hoc 签名，保证 CFBundleIdentifier 与资源封存正确。
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function afterPack(context) {
    if (context.electronPlatformName !== 'darwin') return;

    const appName = context.packager.appInfo.productFilename;
    const appPath = path.join(context.appOutDir, `${appName}.app`);

    console.log(`[afterPack] ad-hoc 签名: ${appPath}`);
    try {
        execFileSync('codesign', [
            '--force', '--deep', '--sign', '-',
            '--identifier', 'com.howkie.coolmusic',
            appPath
        ], { stdio: 'inherit' });

        execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' });
        console.log('[afterPack] 签名验证通过');
    } catch (e) {
        console.warn('[afterPack] 签名失败或验证警告:', e?.message);
    }
};
