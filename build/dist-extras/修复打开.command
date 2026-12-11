#!/bin/bash
# Cool Music 一键修复脚本
# 双击运行，自动处理 Gatekeeper 拦截

cd "$(dirname "$0")"

APP_PATH="/Applications/Cool Music.app"
if [ ! -d "$APP_PATH" ]; then
    # 脚本和 app 放一起的情况
    if [ -d "./Cool Music.app" ]; then
        APP_PATH="$(pwd)/Cool Music.app"
    else
        echo "❌ 没找到 Cool Music.app"
        echo "请先把 Cool Music.app 拖进「应用程序」文件夹，再运行本脚本。"
        echo ""
        read -n 1 -s -r -p "按任意键关闭..."
        exit 1
    fi
fi

echo "正在修复：$APP_PATH"
echo ""

# 1. 移除隔离属性
echo "[1/3] 移除 quarantine 隔离属性..."
sudo xattr -rd com.apple.quarantine "$APP_PATH" 2>/dev/null
echo "      done"

# 2. 重新 ad-hoc 签名
echo "[2/3] 重新签名应用..."
sudo codesign --force --deep --sign - "$APP_PATH" 2>&1 | grep -v "replacing existing signature" || true
echo "      done"

# 3. 验证
echo "[3/3] 验证签名..."
if codesign --verify --deep "$APP_PATH" 2>/dev/null; then
    echo "      ✅ 签名有效"
else
    echo "      ⚠️  签名验证有警告，但通常仍可运行"
fi

echo ""
echo "================================"
echo "✅ 修复完成，现在可以打开 Cool Music 了"
echo "================================"
echo ""
read -n 1 -s -r -p "按任意键关闭..."
