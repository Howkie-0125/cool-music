# 设计规范（Apple HIG）

本项目界面遵循 [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)，
参考资料来自 [apple-design-skill](https://github.com/dickwu/apple-design-skill)（123 页 HIG 原文 + 整理指南）。

## 类型阶梯

依据 `typography.md › Specifications`。桌面端在 HIG 尺寸上收一档，正文保持 macOS 默认 13pt。

| Token | 值 | HIG 对应 |
|---|---|---|
| `--type-large-title` | 28px | Large Title 34pt |
| `--type-title1` | 22px | Title 1 28pt |
| `--type-title2` | 17px | Title 2 22pt |
| `--type-title3` | 15px | Title 3 20pt |
| `--type-headline` | 14px | Headline 17pt |
| `--type-body` | 13px | Body（macOS 默认） |
| `--type-callout` | 12px | Callout 16pt |
| `--type-subhead` | 11.5px | Subhead 15pt |
| `--type-footnote` | 11px | Footnote 13pt |
| `--type-caption` | 10px | Caption 12pt（macOS 最小 10pt） |

规则：不新增阶梯之外的字号；最小不低于 10px。

## 颜色

依据 `color.md`：语义化命名、明暗双套、禁用硬编码系统色。

### 主色分两个 token

| Token | 用途 | 值（浅色） | 对比度 |
|---|---|---|---|
| `--cm-accent` | 填充（按钮背景） | `#D600AF` | 配白字 4.69:1 |
| `--cm-accent-text` | 文字/图标 | `#AB008C` | 在浅底上 5.93:1 |

分开的原因：同一个色值用于填充和文字时对比度要求不同。原 `#FF02D0` 配白字仅 3.40:1，不达标。

### 文字三级

| Token | 浅色 | 对比度 | 深色 | 对比度 |
|---|---|---|---|---|
| `--cm-text` | `#1C1C1E` | 15.63:1 | `#FFFFFF` | 18.75:1 |
| `--cm-text-2` | `#55606E` | 5.87:1 | `#A8B2C1` | 8.75:1 |
| `--cm-text-3` | `#64707E` | 4.64:1 | `#93A0B0` | 5.77:1 |

全部 ≥ 4.5:1（`accessibility.md › Vision`）。

## 间距与圆角

| 体系 | 值 |
|---|---|
| 间距阶梯 | 4 / 8 / 12 / 16 / 20 / 24 / 32 |
| 圆角 | 6 / 10 / 14 / 22 / pill（同心圆角，外层更大） |

## 交互

依据 `buttons.md › Best practices`：

- **命中区**：图标按钮视觉 24px，用 `.hit-32` 类扩展到 32×32（HIG 最小 20pt）
- **按下态**：所有按钮 `:active` 有 `scale(0.97)`，禁止无反馈
- **焦点环**：`:focus-visible` 显示 2px 主色描边

## 校验方法

改动颜色后必须复核对比度：

```bash
python3 - <<'PY'
def lum(rgb):
    r,g,b=[c/255 for c in rgb]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def ratio(a,b):
    la,lb=lum(a),lum(b); hi,lo=max(la,lb),min(la,lb)
    return (hi+0.05)/(lo+0.05)
print(ratio((171,0,140),(239,240,245)))  # 应 >= 4.5
PY
```

也可以直接用 skill 自带的 `scripts/contrast.mjs`。
