# 设计规范（飞牛音乐视觉 + Apple HIG）

1.4.9 起，界面视觉参考 **飞牛音乐（fnMusic）** 的音乐界面：紫黑暗色渐变背景、飞牛红主色、
圆角毛玻璃侧栏与浮动播放胶囊；交互与可访问性继续遵循
[Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)。

## 类型阶梯

| Token | 值 | 说明 |
|---|---|---|
| `--type-large-title` | 28px | 页面主标题 |
| `--type-title1` | 22px | 一级标题 |
| `--type-title2` | 17px | 二级标题 |
| `--type-title3` | 15px | 三级标题 |
| `--type-headline` | 14px | 强调正文 |
| `--type-body` | 13px | 正文（macOS 默认 13pt） |
| `--type-callout` | 12px | 辅助正文 |
| `--type-subhead` | 11.5px | 次级信息 |
| `--type-footnote` | 11px | 脚注 |
| `--type-caption` | 10px | 最小字号（macOS 最小 10pt） |

规则：不新增阶梯之外的字号；最小不低于 10px。

## 字体

```css
--cm-font: 'Montserrat', 'Helvetica Neue', -apple-system, BlinkMacSystemFont,
           'PingFang SC', 'Microsoft YaHei UI', 'Hiragino Sans GB',
           'Segoe UI', sans-serif;
```

- 拉丁文字使用 **Montserrat**（Regular 400 / Medium 500 / SemiBold 600，随应用本地打包，
  放在 `src/assets/fonts/`，不依赖网络）。
- 中文回退到 PingFang SC / 微软雅黑。
- 字体加载用 `@font-face` + `font-display: swap`。

## 颜色

### 主题色（5 套，对齐目标站）

设置里可切换，写在 `html[data-theme-accent]` 上，默认 `red`。
取值来自目标站的 Semi Design 色板：深色下主色 = palette 4、hover = palette 5、active = palette 6。

| 主题色 | palette 4（主色） | palette 5（hover） | palette 6（active） | 主色底文字 | 对比度 |
|---|---|---|---|---|---|
| 红色 red | `#FA637D` | `#F93D63` | `#D52E55` | `#16161A` | 6.14:1 |
| 粉色 pink | `#F05672` | `#EC2F58` | `#C8224C` | `#16161A` | 5.40:1 |
| 紫色 purple | `#AC34B6` | `#C054C5` | `#D279D3` | `#FFFFFF` | 5.36:1 |
| 蓝色 blue | `#147DFD` | `#439AFD` | `#72B5FE` | `#16161A` | 4.62:1 |
| 绿色 green | `#46B65A` | `#64C573` | `#85D391` | `#16161A` | 6.96:1 |

派生 token：

| Token | 浅色 | 深色 |
|---|---|---|
| `--cm-accent` | palette 4 | palette 4 |
| `--cm-accent-hover` | palette 5 | palette 5 |
| `--cm-accent-active` | palette 6 | palette 6 |
| `--cm-accent-text` | palette 6（深底色阶，≥4.8:1） | 各主题色提亮版（≥4.5:1） |
| `--cm-accent-fg` | 见上表 | 见上表 |
| `--cm-accent-soft` | `color-mix(accent 12%)` | `color-mix(accent 16%)` |
| `--cm-accent-line` | `color-mix(accent 35%)` | `color-mix(accent 40%)` |

> 主色底上不硬编码白色：红/粉/蓝/绿用深色文字 `#16161A`，紫色用白色，保证 ≥4.5:1。

### 页面底色

| Token | 浅色 | 深色 |
|---|---|---|
| `--cm-layout-bg` | `linear-gradient(#FFFFFF → #F5F4F9)` | `linear-gradient(#2D293A → #14121B)` |
| `--cm-settings-bg` | `#F5F4F9 → #FFFFFF` | `#14121B → #2E2B39` |
| `--cm-bg` | `#FFFFFF` | `#16161A` |
| `--cm-bg-side` | rgba(243,242,245,.90)（目标站 `#f3f2f5e6`） | rgba(0,0,0,.10)（目标站 `#0000001a`） |
| `--cm-bg-card` | `#FFFFFF` | rgba(255,255,255,.045) |
| `--cm-bg-hover` | `#F5F4F9` | rgba(255,255,255,.08) |
| `--cm-bg-active` | `#ECEAF2` | rgba(255,255,255,.12) |
| `--cm-menu-bg` | rgba(255,255,255,.92) | rgba(18,18,22,.86) |

### 文字三级

| Token | 浅色 | 对比度（白底） | 深色 | 对比度（#16161A 底） |
|---|---|---|---|---|
| `--cm-text` | `#16161A` | 18.0:1 | `#FFFFFF` | 18.0:1 |
| `--cm-text-2` | `#4F5159` | 7.9:1 | rgba(255,255,255,.78) | 11.2:1 |
| `--cm-text-3` | `#6B6F7A` | 5.0:1 | rgba(255,255,255,.56) | 6.3:1 |

全部 ≥ 4.5:1。

### 入口卡渐变（首页三卡）

| 变量 | 值 | 白字对比度（最浅端） |
|---|---|---|
| `--cm-gradient-red` | `#D52E55 → #A81C3E` | 4.83:1 |
| `--cm-gradient-purple` | `#6D4BD8 → #4A35C2` | 5.76:1 |
| `--cm-gradient-blue` | `#2F6FD6 → #234FB0` | 4.81:1 |

## 布局

| 项目 | 值 |
|---|---|
| 侧栏（展开） | 229px，外边距 16px，圆角 22px，`backdrop-filter: blur(44px)`，内描边 1px |
| 侧栏（收起） | 64px |
| 顶栏 | 76px（`--cm-toolbar-h`），绝对定位浮层（z-index 60），透明背景 + `blur(22px)` + 底部 mask 渐隐；搜索框 44px 高胶囊；内容从下方穿透 |
| 播放栏 | 72px（`--cm-player-h`），底部 16px 浮动胶囊，圆角 44px，毛玻璃 |
| 内容区 | 顶部 76px（顶栏浮层高度），左右 40px，底部 112px（给浮动播放栏留位） |
| macOS 标题栏留白 | 顶部 28px（`--cm-titlebar-inset`，目标站 `--desktop-window-titlebar-inset`），侧栏从 44px 开始，预留区可拖动 |
| 间距阶梯 | 4 / 8 / 12 / 16 / 20 / 24 / 32 |
| 圆角 | 8 / 12 / 16 / 24 / pill（`--cm-radius-sm/--cm-radius/--cm-radius-lg/--cm-radius-xl`） |

### 毛玻璃

- 侧栏：`background: var(--cm-bg-side); backdrop-filter: blur(44px);`；浅色内描边 `#ffffff`，深色 `rgba(255,255,255,.12)`（对齐目标站 `sidebar-bg` / `sidebar-border`）
- 播放栏：`background: var(--cm-player-bg-raw); backdrop-filter: blur(28px);`
- 菜单 / 弹窗：`background: var(--cm-menu-bg); backdrop-filter: blur(28px);`

## 交互

- **命中区**：图标按钮视觉 24px 时用 `.hit-32` 伪元素扩到 32×32。
- **按下态**：所有按钮 `:active` 有 `scale(0.97)`。
- **焦点环**：`:focus-visible` 2px 主色描边、offset 2px。
- **右键菜单**：`.ctx-mask` 透明遮罩 + `.ctx-menu` 固定定位（`z-index: 340`）。
- **侧栏展开 / 收起**：40px 高、圆角 12px 的整行按钮，图标 16px + 14px 文字（收起 / 展开）；
  收起态仅显示右箭头图标，文字淡出并左移，悬停给出「展开」提示。
- **侧栏个人信息**：昵称在上，VIP 徽标 + 领取按钮横排在名字下方（`.pf-tags`）。
- **设置页**：左栏分类导航（界面 / 声音 / 歌词 / 系统 / 关于），右栏只展示当前分类的 Panel。
- **顶栏滚动穿透**：`.topbar` 浮层 + `::before` 纯透明 `backdrop-filter: blur(22px)`（底部 mask 渐隐），颜色与页面背景完全一致，滚动内容从顶栏下方透出。
- **空状态**：列表为空时给一句引导文案。

## 动画与玻璃效果

对齐目标站设置项，由 `data-advanced-animations` / `data-liquid-glass` 两个属性控制：

| 开关 | 默认 | 效果 |
|---|---|---|
| 启用高级动画 | 开 | 关闭时（`data-advanced-animations="false"`）全局 `transition-duration: 0s`、`animation-duration: .01ms`、`animation-iteration-count: 1` |
| 液态玻璃 | 关 | 开启时（`data-liquid-glass="true"`）侧栏、播放栏、搜索框、弹窗与菜单使用 `blur(46–48px) saturate(2.2)` 玻璃材质、玻璃着色与 1px 高光描边 |

开启液态玻璃时的材质变量：

| Token | 浅色 | 深色 |
|---|---|---|
| `--cm-glass-tint` | rgba(255,255,255,.42) | rgba(18,18,20,.16) |
| `--cm-glass-filter` | blur(46px) saturate(2.2) contrast(1.06) brightness(1.04) | blur(48px) saturate(2.2) brightness(1.1) contrast(.95) |

## 校验方法

改动颜色后复核对比度：

```bash
python3 - <<'PY'
def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def ratio(a,b):
    la,lb=lum(a),lum(b); hi,lo=max(la,lb),min(la,lb)
    return (hi+0.05)/(lo+0.05)
for fg,bg in [('#FFFFFF','#F93D63'),('#16161A','#F93D63'),('#6B6F7A','#FFFFFF')]:
    print(fg,bg,round(ratio(fg,bg),2))
PY
```
