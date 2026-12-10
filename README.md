# Nano Banana Parallax · 4K 2.5D 视差叙事 Demo 展厅

基于 Google 开源 [`nano-banana-parallax`](https://github.com/google-gemini/demolab/tree/main/skills/nano-banana-parallax) 工程规范构建的三套 4K（`3840 × 2160`）多平面 2.5D 滚轮叙事交互 Demo。

## 在线预览（GitHub Pages）

- **总展厅入口**：https://endlessyoung.github.io/nano-banana-parallax-demos/
- **Demo A · 帕米尔 3800 暗夜观测站（高原摄影）**：https://endlessyoung.github.io/nano-banana-parallax-demos/kazan-3800/
- **Demo B · 青窑 景德镇柴烧工坊（35mm 纪实）**：https://endlessyoung.github.io/nano-banana-parallax-demos/qingyao-kiln/
- **Demo C · 深海 10900 马里亚纳图鉴（手工纸雕）**：https://endlessyoung.github.io/nano-banana-parallax-demos/mariana-10900/

## 核心特性

- **三平面纵深与首屏 Z 轴夹心**：统一 `16:9` 共享过扫描容器，封面主标题夹在背景层（`z-scene`）与中/近景透明前景层（`z-mid` / `z-near`）之间。
- **鼠标跟随 2.5D 反向视差**：移动鼠标时远景、标题、中景、近景按不同倍率反向位移，呈现立体景深。
- **单向物理转场**：支持双门对开、门帘掀起、珊瑚礁水平下潜、砖柱单向 `clip-path` 擦除与平滑孔径穿洞缩放（`aperture-zoom`）。
- **零构建纯静态运行**：无需打包或后端服务，所有 4K WebP 分层均经过 RGBA 色溢清理与多视口 WCAG 像素对比度审计（`8/8` 通过）。

## 目录结构

```text
.
├── index.html             # 三套 Demo 总展厅入口
├── parallax-stage.css     # 固定视口舞台与过扫描布局样式
├── parallax-engine.js     # 滚轮阻尼、鼠标视差与单向转场引擎
├── kazan-3800/            # Demo A：帕米尔暗夜天文观测站
├── qingyao-kiln/          # Demo B：景德镇柴烧陶艺工坊
└── mariana-10900/         # Demo C：马里亚纳深海分层纸雕图鉴
```

## 本地运行

直接双击任意目录中的 `index.html` 即可体验，或启动任意静态服务器：

```bash
npx serve .
```
