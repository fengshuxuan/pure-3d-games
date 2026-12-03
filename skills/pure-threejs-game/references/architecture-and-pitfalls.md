# 纯代码 Three.js 工程守则与实战避坑手册

> 本手册只记录**防 Bug、稳帧率、保体验**的底层工程经验；游戏题材、玩法、视角设计、美术风格与 UI 形态全部自由发挥，不做模板限制。

---

## 一、纯代码零外部资产原则

1. **零外部模型与图片贴图**：
   - 全部使用程序化几何体（`BufferGeometry`、`LatheGeometry`、`ExtrudeGeometry`、`TubeGeometry`、`InstancedMesh` 等）、自定义 GLSL 着色器与运行时 `CanvasTexture` 生成视觉细节，无外部模型加载卡顿与跨域风险。
2. **零构建直跑 & 职责模块化**：
   - 推荐原生 ES Module + `<script type="importmap">` 映射 Three.js，不强依赖 Vite / Webpack；
   - 将 `index.html` 与 `src/` 下的场景、着色器、主体造型、音频与主循环按职责拆分，便于在 Phase 2 看图重构时精准修改单个模块而不破坏主逻辑。

---

## 二、已踩过的图形学与物理深坑（务必避开）

### 1. `UnrealBloomPass` 触发 `NaN` 全屏黑闪
开启辉光后处理时，画面里**哪怕只有一个像素**算出 `NaN` 或 `Infinity`，都会在 Bloom 多级模糊阶段扩散成整片黑斑闪烁。
- **防护要点**：
  - GLSL 中所有 `pow(x, p)` 必须保护底数为正：`pow(max(x, 0.0001), p)`；
  - 所有可能遇到零向量的 `normalize(v)` 必须先判长度或加极小偏移（如 `normalize(v + vec3(1e-5))`）；
  - 除法分母必须防零（`max(denom, 1e-4)`）；
  - 粒子系统死亡粒子直接移出裁剪空间或缩放为 `0`，避免位置/速度算成 `0/0`；
  - 手动拼装 `BufferGeometry` 时检查退化三角形与零法线，必要时调用 `computeVertexNormals()` 后做兜底。

### 2. 第一人称 / 贴身镜头穿模黑屏
若游戏包含贴近载具或角色的第一人称、机鼻或低空追尾视角，相机位置应避免过强的惯性阻尼滞后——否则高速急转弯时，相机会落后并穿进自家车身/角色模型内部，导致画面瞬间被背面遮挡黑屏。

### 3. 曲线路径运动忽快忽慢
沿 `CatmullRomCurve3` 等样条曲线行驶或飞行时，优先使用弧长均匀采样 `getPointAt(t)` / `getTangentAt(t)` 替代非均匀的 `getPoint(t)`；转弯倾侧与加减速使用平滑阻尼过渡，避免生硬顿挫。

### 4. 面数与 Draw Call 控制（稳跑 60fps）
- 单个网页 3D 场景尽量将实时面数控制在合理预算内（常规 5 万–10 万面以内）；
- 树木、建筑窗户、霓虹灯牌、路标、漂浮碎石、粒子等大量重复物体，**一律使用 `THREE.InstancedMesh` 合并为 1 次 Draw Call**；
- `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` 限制高分屏像素比上限，避免 4K/Retina 屏显存与填充率暴涨。

---

## 三、WebAudio 纯代码音频规范

1. **音乐与音效双总线分离**：
   - 在 `src/audio.js` 中独立维护 `bgmBus`（背景音乐）与 `sfxBus`（交互与环境音效）两个 `GainNode`，并在 HUD 提供各自独立的开关按钮。
2. **可靠解锁与清晰听感**：
   - 浏览器默认挂起 `AudioContext`，播放任何声音前先异步 `audioCtx.resume()`，不要在挂起瞬间直接静默丢弃关键音效；
   - 合成滤波器（`BiquadFilterNode`）带宽留足余量，避免过窄带通滤掉主频导致碰撞、击中、鸣笛、交互反馈音过小；
   - 主输出端建议挂接柔和 `DynamicsCompressorNode`，防止多音轨同时叠加时爆音削波。

---

## 四、浏览器实机验收清单

每次完成 Phase 1 原型或 Phase 2 图形学重构后，务必逐项检查：
1. **语法自检**：对 `src/*.js` 逐文件执行 `node --check <file>`；
2. **真浏览器实测**（不要用自造的假无头 EGL/Mock 脚本糊弄，必须真实加载 WebGL）：
   - Console 报错数 = `0`，Page Error = `0`，WebGL Shader 编译报错 = `0`，网络 404 = `0`；
   - 实操核心玩法、视角/模式切换以及 BGM / SFX 独立开关；
   - 目视审阅实机截图，确认无黑闪、无穿模、文字与 HUD 可读性良好。
