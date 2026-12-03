# Pure Three.js 3D Games Collection（7 款纯代码零外部模型 3D 网页小游戏）

7 款完全由 **原生 JavaScript + Three.js + GLSL 着色器 + WebAudio** 构建的 3D 网页小游戏源码集合：

- **0 外部 3D 模型**（无 `.glb` / `.fbx` / `.obj`，所有建筑、载具、地形、角色均由程序化几何体拼装）
- **0 外部图片贴图**（所有材质纹理、霓虹招牌、水面波纹、湿地反射均由数学着色器 / Canvas 实时生成）
- **0 音频文件**（无 `.mp3` / `.wav`，背景配乐、引擎轰鸣、古筝洞箫与隧道空间混响均由浏览器 WebAudio 实时合成）
- **0 后端服务器 & 0 构建步骤**（无需 `npm install` / Webpack / Vite，启动任意本地静态服务器即可直接游玩）

> 🎮 在线体验地址（打开浏览器即可直接游玩）：https://pure-3d-arcade.vercel.app

---

## 游戏一览（7 款不同画风与题材）

| 游戏名称 | 题材 | 源码目录 | 核心画面与技术亮点 |
|---|---|---|---|
| **《雨夜霓虹 · 极速穿梭》** | 赛博竞速 | [`games/neon-rain-runner/`](games/neon-rain-runner/) | 暴雨高架悬浮摩托、湿地沥青实时倒影、极限擦身连击与 AI 领航 |
| **《水乡浮岛》** | 江南建造 | [`games/water-town-island/`](games/water-town-island/) | 云端六边形江南箱庭、平面镜面水影、三道飞瀑、四时天色切换与代码合成古筝洞箫 |
| **《黄金海岸 · 落日公路》** | 海岸超跑 | [`games/sunset-coast-drive/`](games/sunset-coast-drive/) | 2900m 悬崖海岸公路、12 孔跨海拱桥、第一人称实时仪表驾驶舱与岩壁拱窗隧道空间混响 |
| **《天空蒸汽列车》** | 云海铁道 | [`games/skyline-express/`](games/skyline-express/) | 8 座多层浮空城、跨云钢拱铁桥、复古蒸汽机车粒子白雾与四音铜笛 |
| **《极光防线》** | 策略塔防 | [`games/aurora-bastion/`](games/aurora-bastion/) | 极夜翡翠极光天空、六边形冰原防御、4 类晶塔火力网与天基轨道光柱 |
| **《碧海摩托艇》** | 水上特技 | [`games/azure-jet-rush/`](games/azure-jet-rush/) | Gerstner 实时数学海浪、火山海蚀拱门、飞瀑彩虹与 360° 空中腾空特技 |
| **《星环拦截》** | 太空空战 | [`games/orbital-ring-intercept/`](games/orbital-ring-intercept/) | 土星巨行星冰环、战机六目标追踪导弹齐射、利维坦母舰 Boss 炮塔拆解 |

### 实机画面预览

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/previews/neon-rain-runner.jpg" alt="雨夜霓虹" /><br/>
      <sub><b>《雨夜霓虹 · 极速穿梭》</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/previews/water-town-island.jpg" alt="水乡浮岛" /><br/>
      <sub><b>《水乡浮岛》</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/previews/sunset-coast-drive.jpg" alt="黄金海岸" /><br/>
      <sub><b>《黄金海岸 · 落日公路》</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/previews/skyline-express.jpg" alt="天空蒸汽列车" /><br/>
      <sub><b>《天空蒸汽列车》</b></sub>
    </td>
    <td align="center">
      <img src="docs/previews/aurora-bastion.jpg" alt="极光防线" /><br/>
      <sub><b>《极光防线》</b></sub>
    </td>
    <td align="center">
      <img src="docs/previews/azure-jet-rush.jpg" alt="碧海摩托艇" /><br/>
      <sub><b>《碧海摩托艇》</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="3">
      <img src="docs/previews/orbital-ring-intercept.jpg" width="420" alt="星环拦截" /><br/>
      <sub><b>《星环拦截》</b></sub>
    </td>
  </tr>
</table>

---

## 本地一键运行（零依赖、离线可玩）

因为浏览器 ES Module 需要通过 HTTP 服务加载（不能直接双击 `file://` 打开），在仓库根目录启动任意静态服务器即可：

```bash
# 方式 1：Python（推荐，系统自带）
python -m http.server 8000

# 方式 2：Node.js
npx serve .
```

启动后在浏览器访问任意一款游戏的目录即可直接运行（已内置精简本地 `vendor/three/`，国内网络也能离线秒开）：

- 雨夜霓虹：http://localhost:8000/games/neon-rain-runner/
- 水乡浮岛：http://localhost:8000/games/water-town-island/
- 黄金海岸：http://localhost:8000/games/sunset-coast-drive/
- 天空蒸汽列车：http://localhost:8000/games/skyline-express/
- 极光防线：http://localhost:8000/games/aurora-bastion/
- 碧海摩托艇：http://localhost:8000/games/azure-jet-rush/
- 星环拦截：http://localhost:8000/games/orbital-ring-intercept/

---

## 同款制作 Agent Skill（单 Agent 开箱即用）

仓库已一并开源制作这 7 款纯代码 3D 小游戏的同款工作流 Skill：[`skills/pure-threejs-game/`](skills/pure-threejs-game/)。

- **单 Agent 独立运行**：无需额外桥接其他 CLI 或多工具编排，任何支持读写文件、命令行与浏览器工具的 AI Coding Agent（Claude Code、Antigravity、Cursor、Codex、Windsurf 等）加载即用；
- **完整两步法沉淀**：包含「Phase 1 零外部资产 0→1 可玩原型」→「Phase 2 看真实运行截图做图形学重构（去掉塑料积木感）」→「浏览器 0 报错验收」，以及 `UnrealBloomPass` 防 `NaN` 黑闪、第一人称防穿模、双总线 WebAudio 等实战避坑手册。

### 安装方式

```bash
# 方式 1：使用 skills CLI 一键安装
npx skills add fengshuxuan/pure-3d-games

# 方式 2：手动复制到你所用 Agent 的 skills 目录
# 例如复制到 ~/.claude/skills/pure-threejs-game/ 或 ~/.gemini/config/skills/pure-threejs-game/
```

加载后直接对你的 Agent 说，例如：
> 「用 pure-threejs-game 帮我从零做一款纯代码 3D 网页小游戏，题材是……，先做出可玩原型并截图，再对照截图做一轮画质重构去掉积木感。」

---

## 目录结构

```text
.
├── games/                     # 7 款独立纯代码 3D 游戏源码（每款包含 index.html + src/）
│   ├── neon-rain-runner/
│   ├── water-town-island/
│   ├── sunset-coast-drive/
│   ├── skyline-express/
│   ├── aurora-bastion/
│   ├── azure-jet-rush/
│   └── orbital-ring-intercept/
├── skills/
│   └── pure-threejs-game/     # 同款纯代码 3D 游戏制作 Agent Skill（单 Agent 通用版）
│       ├── SKILL.md
│       └── references/
├── vendor/three/              # 本地精简 Three.js ES 模块（零 CDN 依赖）
├── docs/previews/             # README 预览截图
├── LICENSE                    # MIT 开源协议
└── README.md
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎自由学习、修改与二次创作。
