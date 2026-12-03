---
name: pure-threejs-game
description: >-
  单 Agent 全链路制作纯代码零外部模型 Three.js 3D 网页小游戏的通用工作流（自由立项 → Phase 1 0→1 可玩原型与实机截图 → Phase 2 看图图形学重构去积木感 → 浏览器 0 报错验收）。
  当用户想用纯代码 Three.js + GLSL + WebAudio 从零做一款 3D 网页小游戏、或对现有 Three.js 3D 小游戏进行「去塑料积木感」画质升级与性能排坑时使用。
---

# Pure Three.js Game Studio（纯代码 3D 网页小游戏单 Agent 工作流）

> **核心原则：底座固化，创意彻底自由**
> - **固定不变的只有工程主干**：纯代码零外部 3D 模型/贴图/音频文件、**两阶段迭代法（先跑通玩法，再看实机截图做图形学重构去掉塑料积木感）**、真浏览器 0 报错验收。
> - **绝不写死创意表达**：游戏题材、核心玩法、视角与运镜、美术画风（写实、赛博、国风、低多边形、黏土、科幻、治愈箱庭等）、UI 风格与配乐氛围，**全部按具体作品自由发挥**，严禁套模板做换皮游戏。
> - **单 Agent 开箱即用**：不依赖额外的外部 CLI、多模型桥接或复杂构建链；任何支持读写文件、运行命令与浏览器的 AI Coding Agent（Claude Code、Cursor、Antigravity、Codex、Windsurf 等）加载本 Skill 即可独立完成全部流程。

---

## 一、标准单 Agent 四阶段流程

### 阶段 1：自由创意立项与差异化设计
1. 与用户对齐游戏的核心体验、独特视觉亮点与操作方式（不局限于竞速/射击，可探索沙盒建造、立体塔防、空中特技、机关解谜、第一人称微缩探索、流体/重力交互等任何有趣方向）。
2. 在开始写代码前，明确本次项目的轻量目录结构（无需打包器，纯静态 ES Module，打开本地 HTTP 服务即可运行）：
   ```text
   <game-slug>/
   ├── index.html          # importmap 映射 Three.js（本地 vendor 或 CDN）+ 极简 HUD 容器
   └── src/
       ├── main.js         # 渲染器、主循环、相机、输入控制与状态机
       ├── world.js        # 程序化场景、地形、建筑与光照环境
       ├── shaders.js      # 自定义 GLSL 着色器、材质与后处理
       ├── entities.js     # 主角/载具/敌人/可交互对象的程序化几何组装
       ├── audio.js        # WebAudio 实时合成器（BGM 与 SFX 双总线独立开关）
       └── styles.css      # 贴合游戏画风的 HUD 与覆盖层样式
   ```
   （模块文件可按游戏实际复杂度自由增减拆分，核心是按职责解耦，便于阶段 3 定点重构。）

---

### 阶段 2：Phase 1 —— `0→1` 可玩原型与首轮实机体检
> 这一步**先不纠结极致画质**，重点把物理手感、核心玩法循环、双轨音频与零报错底座跑通。详细工程红线见 [references/architecture-and-pitfalls.md](./references/architecture-and-pitfalls.md)。

1. **纯代码零外部资产实现**：
   - 不引入外部 `.glb` / `.fbx` / `.obj` 模型，全部用程序化几何体（`BufferGeometry`、`LatheGeometry`、`ExtrudeGeometry`、`InstancedMesh` 等）组合造型；
   - 不引入外部图片贴图，全部用自定义 GLSL 着色器与运行时 `CanvasTexture` 生成细节；
   - 不引入外部 `.mp3` / `.wav`，用浏览器原生 WebAudio API 实时合成背景音乐与交互音效，并分离 **`bgmBus`（音乐）** 与 **`sfxBus`（音效）** 两个独立开关，确保首次交互异步 `AudioContext.resume()` 可靠发声。
2. **可选：内置 AI 领航 / 自动演示模式**：
   - 推荐为游戏提供一个轻量的 `AI 领航 / 自动演示` 开关，方便玩家点开先欣赏，也极利于后续在浏览器里自动跑出多角度高光截图。
3. **首轮语法与浏览器实机体检**：
   - 对 `src/*.js` 全部执行 `node --check`，确认零语法错误；
   - 启动本地静态 HTTP 服务（如 `python -m http.server` 或 `npx serve .`），用浏览器工具打开真实页面；
   - 验证 **0 Console Error / 0 Page Error / 0 WebGL Error / 0 网络 404**，跑通核心操作；
   - **截取 2–3 张真实运行画面截图**（开场主视角、动态交互中、近景材质/环境细节），供阶段 3 看图诊断。

---

### 阶段 3：Phase 2 —— 看图图形学重构（去掉塑料积木感）
> 很多时候纯代码 3D 的「塑料积木感」并不是代码上限，只是停在了 Phase 1。详细诊断与重构方法见 [references/visual-overhaul-playbook.md](./references/visual-overhaul-playbook.md)。

1. **客观审视自己的 Phase 1 截图**：
   - 亲自查看阶段 2 截出的真实运行图片，用挑剔的图形学眼光列出当前最破坏观感的 **3–5 个具体短板**（例如：地面像干塑料缺乏湿地/镜面反射、几何体全是直角方盒缺少倒角与次级结构、天空与远景过于单调、灯光平淡缺少冷暖明暗对比、运动反馈和粒子层次太弱等）。
2. **对照截图做定向图形学升级**：
   - **地表与水面质感**：补充湿地/水面实时倒影、菲涅尔高光、动态波纹或粗糙度贴图变化；
   - **自定义着色器与大气层次**：写入自定义 GLSL 解决天空渐变、体积雾、霓虹/极光/浪花或边缘轮廓光；
   - **程序化造型精度**：为关键主体补充倒角、分层结构、发光细节、动态部件与粒子拖尾；
   - **灯光层次与后处理**：拉开主光/轮廓光/环境光的冷暖反差，合理控制 `UnrealBloomPass` 阈值并严格防 `NaN` 黑闪。
3. **重构红线**：
   - 保持纯代码零外部资产架构，不引入复杂构建器；
   - 完整保留阶段 2 已跑通的核心玩法、按键操作、DOM 绑定与双总线音频接口；
   - 控制 Draw Call 与面数（大量重复物体使用 `InstancedMesh`），保证 60fps 流畅运行。

---

### 阶段 4：终轮浏览器实机验收与交付
1. 再次对全部 `src/*.js` 执行 `node --check`，静态核对 GLSL `uniform` / `varying`、Three.js 导入路径与 DOM ID 绑定无遗漏。
2. 在真实浏览器中复测并截取终轮实机图，逐项确认：
   - **0 Console / Page / WebGL / 404 报错**；
   - 开启 Bloom 后无全屏/局部 `NaN` 黑块闪烁；
   - 急转弯或切换第一人称/近景视角时无镜头穿模黑屏；
   - 核心玩法循环、暂停/重开、音乐与音效独立开关均可正常工作；
   - 对比 Phase 1 与 Phase 2 截图，确认视觉质感已明显脱离塑料积木感。
3. 清理临时调试脚本，向用户说明本地启动命令、操作键位以及本次画面重构的核心改动。

---

## 二、按需查阅的参考手册

- 纯代码 Three.js 工程红线与常见深坑：[references/architecture-and-pitfalls.md](./references/architecture-and-pitfalls.md)
- 看图诊断与「去塑料积木感」图形学重构指南：[references/visual-overhaul-playbook.md](./references/visual-overhaul-playbook.md)
