# Gitee 发布与在线升级

## 仓库

- 地址：https://gitee.com/Howkie/cool-music
- 默认分支：`master`
- 可见性：公开

## 在线升级原理

应用启动后（延迟 8 秒）静默检查更新，走 Gitee：

1. 读 `update/manifest.json`（主清单）
2. 若读不到，退化为读 `package.json` 的 `version`
3. 版本比对 → 有新版本则提示
4. 清单里配了直链就应用内下载；没配则跳转 Releases 页

### 清单格式

```json
{
  "version": "1.5.0",
  "notes": "版本说明文字",
  "size": 102000000,
  "publishedAt": "2026-12-20",
  "files": {
    "darwin-arm64": "https://.../Cool Music-1.5.0-arm64.dmg",
    "win32-x64": "https://.../Cool Music Setup 1.5.0.exe"
  }
}
```

`files` 留空 `{}` 时，应用会显示「前往下载页」按钮，跳到 Gitee Releases。

平台 key 规则：`{darwin|win32|linux}-{arm64|x64}`

## 发布流程

```bash
# 1. 查看当前状态
./scripts/bump-and-release.sh check

# 2. 升版本并打包（patch / minor / major）
./scripts/bump-and-release.sh patch

# 3. 手动上传安装包到 Gitee Releases
#    https://gitee.com/Howkie/cool-music/releases/new
#    上传 release/ 下的 .dmg 和 .exe

# 4. 把下载地址填回清单（可选，填了就能应用内直接下载）
#    编辑 update/manifest.json 的 files 字段，然后：
git add update/manifest.json && git commit -m "chore: 更新下载地址" && git push
```

## 版本号规则

| 位 | 何时递增 |
|---|---|
| 第一位 | 大版本更新（架构级改动） |
| 第二位 | 大的 UI / 功能升级 |
| 第三位 | 每次有更新就 +1 |

## 为什么不做全自动

Gitee 的 OpenAPI 需要 access token 才能创建 release 和上传附件。当前流程选择「脚本打包 + 手动上传」，原因是：

- token 存在本地钥匙串里读不出来（系统权限限制）
- 手动上传只有一步，比维护 token 更可靠

如果以后要全自动，把 Gitee 私人令牌（勾选 `projects` 权限）配到环境变量 `GITEE_TOKEN`，可以扩展脚本自动调 API 上传。
