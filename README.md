# Cool Music

一个干净、克制的桌面音乐播放器。后台基于 [MoeKoeMusic](https://github.com/MoeKoeMusic/MoeKoeMusic) 的 `kugoumusicapi`，界面参考 **飞牛音乐（fnMusic）** 的视觉语言，交互规范遵循 [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/)。

![主界面](docs/screenshot-main.png)

| 深色主题 | 桌面歌词 |
|---|---|
| ![](docs/screenshot-dark.png) | ![](docs/screenshot-desktop-lyric.png) |

| 全屏播放 | 登录弹窗 |
|---|---|
| ![](docs/screenshot-fullscreen.png) | ![](docs/screenshot-login-modal.png) |

| 侧栏收起 | 音乐云盘 |
|---|---|
| ![](docs/screenshot-collapsed.png) | ![](docs/screenshot-cloud.png) |

---

## 下载

| 平台 | 安装包 |
|---|---|
| macOS (Apple Silicon) | [Cool Music-arm64.dmg](https://gitee.com/Howkie/cool-music/releases) |
| Windows (x64) | [Cool Music Setup.exe](https://gitee.com/Howkie/cool-music/releases) |

全部版本见 [Gitee Releases](https://gitee.com/Howkie/cool-music/releases) / [GitHub Releases](https://github.com/Howkie-0125/cool-music/releases)。

代码仓库：[Gitee](https://gitee.com/Howkie/cool-music) · [GitHub](https://github.com/Howkie-0125/cool-music)

**macOS 首次打开被拦截**属正常现象（无 Apple 开发者证书），三选一：

1. 右键点击图标 → **打开** → 弹窗里再点「打开」
2. 系统设置 → 隐私与安全性 → 页面下方点「仍要打开」
3. 终端执行：
   ```bash
   sudo xattr -rd com.apple.quarantine "/Applications/Cool Music.app"
   ```

**Windows** 遇到 SmartScreen：点「更多信息」→「仍要运行」。

---

## 功能

### 音乐

- 每日推荐、排行榜（TOP500 / 内地榜等 30 个榜单）、搜索、歌单广场
- 推荐歌单点击进详情页，封面悬停出现播放按钮可直接连播
- 音质自选（标准 / 高品质 / 无损），切换时从当前进度续播不中断
- 播放队列、列表循环 / 单曲 / 随机、进度拖动、音量
- **首播提速**：音频代理采用流式转发，点击到出声约 **100ms**（不是等整首下载完）

### 歌词

- KRC 逐字时间轴 + LRC 双格式解析
- 点击歌词跳转，跟随高亮滚动
- **桌面歌词**：独立置顶窗，支持 KTV 逐字填充、鼠标穿透、拖动缩放
- 桌面歌词颜色可自定义（6 个预设 + 系统取色器），深色壁纸下自动加亮色发光

### 账号与会员

- 扫码登录 / 手机号验证码登录
- **每日会员自动领取**：每天 00:01 自动领 + 登录时领一次 + 手动入口兜底
- 失败自动重试（每 10 分钟，当天最多 5 次）

### 其他

- 全屏播放（左海报右歌词，底部控制条展开为整宽毛玻璃）
- 音乐云盘查看与播放
- 媒体键支持、关闭收后台、托盘菜单、窗口状态记忆
- 浅色 / 深色双主题，跟随 Apple HIG 的对比度与命中区规范
- **在线升级**：应用内检查 → 下载 → 安装；更新源可选 **Gitee / GitHub / 自定义清单**

---

## 开发

```bash
npm install          # 首次
npm run dev          # 开发模式（vite + electron 热更新）
npm run build:mac    # 打 macOS 安装包
```

发布新版本：

```bash
./scripts/bump-and-release.sh check    # 查看当前版本与状态
./scripts/bump-and-release.sh patch    # 升版本 + 打包 mac/win + 更新清单 + 推送
```

打包后的安装包需手动上传到 [Gitee Releases](https://gitee.com/Howkie/cool-music/releases/new)，再把下载地址填进 `update/manifest.json`。详见 [docs/gitee-release.md](docs/gitee-release.md)。

### 更新源

设置 → 关于 → 检查更新 → 展开「更新源」可选：

| 源 | 读取地址 | 说明 |
|---|---|---|
| Gitee（默认） | `gitee.com/Howkie/cool-music/raw/master/...` | 国内访问稳定 |
| GitHub | `api.github.com/repos/Howkie-0125/cool-music/contents/...` | 优先走 API（raw.githubusercontent 常不可达），失败回退 raw |
| 自定义 | 自己填的清单 URL | 内网分发用 |

---

## 项目结构

```
cool-music/
├── electron/
│   ├── main.js                     主进程（窗口 / 托盘 / IPC）
│   ├── preload.cjs                 渲染进程桥接
│   ├── desktop-lyric.html          桌面歌词窗页面
│   ├── store.js                    配置持久化（userData/coolmusic.json）
│   ├── server/
│   │   ├── api.js                  本地 HTTP 服务（246 个接口）+ 音视频代理
│   │   └── device.js               设备标识（dev / uuid / mid / mac / webgl）
│   └── services/
│       ├── vipService.js           每日会员领取（定时 + 登录 + 手动 + 重试）
│       ├── desktopLyric.js         桌面歌词窗口管理
│       └── updater.js              在线升级（Gitee 清单 / 自定义清单）
├── src/
│   ├── styles/main.scss            设计系统（HIG token / 明暗主题 / 毛玻璃）
│   ├── components/                 侧栏 / 顶栏 / 播放栏 / 全屏播放 / 各类弹窗
│   ├── views/                      发现 / 排行榜 / 搜索 / 我的音乐 / 歌单 / 设置
│   ├── stores/                     player / auth / playlist / settings
│   ├── composables/                useNavHistory（前进后退栈）
│   └── utils/                      api（请求与代理）/ song（字段归一化 + 歌词解析）
├── vendor/kugoumusicapi/           内置后端（来自 MoeKoeMusic）
├── build/icons/                    应用与托盘图标
├── docs/                           截图与文档
└── scripts/                        发布脚本
```

---

## 设计规范

配色与尺寸参考飞牛音乐界面，并保留 Apple HIG 的可访问性约束。完整规范见 **[docs/design-guidelines.md](docs/design-guidelines.md)**。

| 项目 | 值 |
|---|---|
| 主色 | 5 套主题色：红 `#FA637D` / 粉 `#F05672` / 紫 `#AC34B6` / 蓝 `#147DFD` / 绿 `#46B65A`（Semi palette 4，hover 5 / active 6），主色底文字按色阶取深色或白色，全部 ≥4.5:1 |
| 浅色底 | `#FFFFFF`，页面渐变 `#FFFFFF → #F5F4F9` |
| 深色底 | `#16161A`，页面渐变 `#2D293A → #14121B`，卡片 `rgba(255,255,255,.045)` |
| 文字三级 | `#16161A` / `#4F5159` / `#6B6F7A`（深色 `#FFFFFF` / rgba(255,255,255,.78) / rgba(255,255,255,.56)） |
| 字体 | Montserrat（本地打包）+ 系统中文回退，正文 13px = macOS 默认 13pt |
| 字号阶梯 | 8 档，最小 10px |
| 圆角 | 8 / 12 / 16 / 24 / pill |
| 布局 | 侧栏 229px 浮动毛玻璃 · 顶栏 76px · 播放栏 72px 底部浮动胶囊 · macOS 顶部预留 28px 红绿灯区 |
| 对比度 | 全部文字 ≥ 4.5:1（HIG `accessibility.md`） |

---

## 声明

- 音频与封面全部走本地代理（`/__proxy`、`/__img`），规避渲染进程的跨域限制。
- 部分歌曲需要会员才能取流，未登录时会降级试听或提示无版权。
- 本项目仅用于个人学习与本地使用，音乐版权归各版权方所有。

---

## 更新日志

每个版本的具体改动、踩过的坑、实测数据都记录在 **[CHANGELOG.md](CHANGELOG.md)**。

最近几个版本：

| 版本 | 内容 |
|---|---|
| 1.4.21 | 多账号手机号登录选择（34175）与错误提示优化 · 未登录播放/切歌拦截并弹登录窗 · 退出登录清空播放栏与队列 · 未登录不记录播放 · 登录弹窗输入区不透明 |
| 1.4.20 | 云盘上传 · 云盘歌词海报适配 · 云盘容量/大小/删除确认/批量操作 · 排行榜透明顶栏与过渡 · 侧栏 VIP 移到昵称后并移除领取按钮 |
| 1.4.19 | 启动恢复上次播放不再自动出声，需手动点播放 · 更新说明改为 1. 2. 3. 有序列表 |
| 1.4.18 | 记住上次播放（队列/歌曲/进度自动续播） · 随机播放上一首可回退到之前听过的歌 |
| 1.4.17 | 托盘右键菜单显示当前歌曲与上一首/暂停/下一首 · 去掉 VIP 皇冠图标 · 每日推荐播放按钮切换暂停/继续 |
| 1.4.16 | 登录默认手机号 · 扫码自动加载 · 更新源国内/海外双源 · 未注册明确提示 · 喜欢状态实时同步 · 队列抽屉底色/层级修复 · 私人推荐直达歌词页 |
| 1.4.15 | 搜索栏背后完全透明，滚动内容原样穿透（不模糊、不变色） |
| 1.4.14 | 顶栏背景与页面完全一致并支持滚动穿透 · 侧栏背景按飞牛音乐 Semi token 对齐 |
| 1.4.13 | 侧栏 VIP/领取按钮移到名字下方 · 顶栏滚动穿透 · 设置分类两栏布局 · 随机播放改用飞牛音乐图标 |
| 1.4.12 | 设置新增「启用高级动画」与「液态玻璃」开关（对齐目标站外观设置） |
| 1.4.11 | 侧栏展开 / 收起按钮对齐飞牛音乐（图标 + 文字） |
| 1.4.10 | 主题色 5 套配色（红/粉/紫/蓝/绿）+ 会员到期移入我的音乐 + macOS 顶部红绿灯留白 |
| 1.4.9 | 界面按飞牛音乐重做（深色渐变 + 飞牛红 + 毛玻璃侧栏/浮动播放栏 + Montserrat） |
| 1.4.8 | 更新源新增 GitHub 选项；修复打包配置 |
| 1.4.7 | UI 调整为 AlgerMusicPlayer 风格（Alger 绿 + 纯黑深色 + 毛玻璃） |
| 1.4.6 | 按 Apple HIG 重构设计系统（对比度全部达标、字号收敛为 8 档） |
| 1.4.5 | 修复前进 / 后退按钮无效 |
| 1.4.4 | 桌面歌词暗色可读性 + 颜色自定义 + 更新弹窗 |
| 1.4.0 | 媒体键、KTV 逐字歌词、每日推荐详情页 |

### 版本号规则

`主.次.修订`

| 位 | 何时递增 |
|---|---|
| 第一位 | 大版本更新（架构级重构 / 重大里程碑） |
| 第二位 | 大的 UI 或功能升级 |
| 第三位 | **每次有更新就 +1** |
