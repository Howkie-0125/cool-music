#!/bin/bash
# Cool Music 发布脚本
# 用法：
#   ./scripts/bump-and-release.sh check     # 只检查环境
#   ./scripts/bump-and-release.sh patch     # 升修订号（1.4.0 → 1.4.1）
#   ./scripts/bump-and-release.sh minor     # 升次版本号（1.4.x → 1.5.0）
#   ./scripts/bump-and-release.sh major     # 升主版本号（1.x.x → 2.0.0）

set -e
cd "$(dirname "$0")/.."

MODE="${1:-patch}"

bump_version() {
    local mode="$1"
    node -e "
    const fs = require('fs');
    const p = 'package.json';
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    const v = d.version.split('.').map(Number);
    if ('$mode' === 'major') { v[0]++; v[1] = 0; v[2] = 0; }
    else if ('$mode' === 'minor') { v[1]++; v[2] = 0; }
    else { v[2]++; }
    d.version = v.join('.');
    fs.writeFileSync(p, JSON.stringify(d, null, 2) + '\n');
    console.log(d.version);
    "
}

if [ "$MODE" = "check" ]; then
    echo "当前版本: $(node -p "require('./package.json').version")"
    echo "分支: $(git branch --show-current)"
    echo "远端: $(git remote get-url origin 2>/dev/null || echo '未配置')"
    echo "工作区: $(git status --porcelain | wc -l | tr -d ' ') 个未提交改动"
    exit 0
fi

echo "==> 升级版本 ($MODE)"
NEW_VER=$(bump_version "$MODE")
echo "    新版本: $NEW_VER"

echo "==> 构建前端"
npx vite build

echo "==> 打包 macOS"
npx electron-builder --mac --config electron-builder.config.js --publish never

echo "==> 打包 Windows"
if [ -d /tmp/ewin/dist ]; then
    EB_ELECTRON_DIST=/tmp/ewin/dist npx electron-builder --win --x64 --config electron-builder.config.js --publish never
else
    echo "    跳过：需要先准备 Windows 版 Electron 到 /tmp/ewin/dist"
fi

echo "==> 更新清单"
node -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const m = {
    version: pkg.version,
    notes: process.env.RELEASE_NOTES || '',
    publishedAt: new Date().toISOString().slice(0, 10),
    files: {}
};
fs.mkdirSync('update', { recursive: true });
fs.writeFileSync('update/manifest.json', JSON.stringify(m, null, 2) + '\n');
console.log('    update/manifest.json ->', pkg.version);
"

echo "==> 提交并推送"
git add -A
git commit -m "chore: release v$NEW_VER" || echo "    无改动可提交"
git push origin master

echo ""
echo "✅ 版本 $NEW_VER 已发布"
echo ""
echo "安装包在 release/ 目录，需要手动上传到 Gitee Releases："
ls -1 release/*.dmg release/*.exe 2>/dev/null || true
echo ""
echo "上传后，把下载地址填进 update/manifest.json 的 files 字段，再提交一次即可启用应用内直接下载。"
