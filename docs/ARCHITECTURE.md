# 架构

```
┌──────────────────────────────────────────────────────────────────┐
│ 界面层 components/                                                │
│   TopBar · LeftPanel · ScriptEditor · Timeline · Inspector        │
│   StagePreview · StatusBar · Modals · panels/*                    │
└───────────────┬──────────────────────────────────────────────────┘
                │ 读写（zustand actions / selectors）
┌───────────────▼──────────────────────────────────────────────────┐
│ 状态层 store/useProject.ts                                        │
│   Project（不可变） + UIState + 撤销栈 + IndexedDB 自动存档       │
└───────────────┬──────────────────────────────────────────────────┘
                │ 纯函数调用（只读 Project）
┌───────────────▼──────────────────────────────────────────────────┐
│ 引擎层 engine/                                                    │
│   state.ts    computeState(project, t) → RenderState              │
│   render.ts   renderFrame(ctx, project, RenderState, deps)        │
│   particles.ts 确定性粒子（按 age 求值，可任意跳转）              │
│   audio.ts    Web Audio 排程 / 校时 / 淡入淡出                    │
│   export.ts   MediaRecorder 实时录制（画布 + 混音）               │
│   assets.ts   图片/视频解码缓存 + 加载完成通知                    │
└──────────────────────────────────────────────────────────────────┘
```

## 核心设计：渲染与时间解耦

`computeState(project, t)` 是一个**纯函数**：给定工程与任意时刻，返回该时刻完整的舞台状态
（背景转场进度、每个立绘的位置/表情/透明度、镜头参数、当前台词与打字进度、正在响的声音、粒子、幕布…）。

因此下面三个场景共用同一套逻辑，不需要各自维护动画状态：

- 拖时间轴 / 播放 → 预览每帧调用 `computeState`
- 导出录制 → 每帧 `computeState` + `renderFrame`
- 未来做逐帧离线渲染 → 同上，只是不按实时时钟推进

实现方式是「按时间顺序重放所有指令」：把 blocks 按 `start` 排序，逐条应用到可变的状态对象上；
时间落在某条指令内部时按进度插值（入场、镜头过渡、立绘移动、转场）。持续型指令（声音、粒子、
视频、插图）由后续的停止指令或 `holdDur` 决定何时结束。

## 数据模型

`Project` 是唯一数据源，全部可 JSON 序列化（素材二进制除外）：

- `blocks[]` —— 时间轴上的全部指令，每种类型一个 interface（见 `src/types/project.ts`）
- `characters[]` —— 角色 + `sprites[]` 差分表情（引用 `assets[]`）
- `distances[]` —— 「距离 × 位置」二维布局（远/中/近，每套距离有自己的站位坐标）
- `dialogueStyles[]` —— 对话框样式
- `assets[]` —— 素材元数据（URL 由运行时恢复，不入库）
- `canvas / settings` —— 画布分辨率、帧率、音量、默认节奏

时间单位统一为**秒**；`dur = 0` 表示瞬时指令（声音等持续型指令表示「一直持续」）。

## 状态层

- 所有写操作都经 `mutate()` 产生新 `Project` 并压入撤销栈（上限 120 步）
- 连续拖拽：`beginDrag()` → `transient` 更新（不入历史）→ `commitDrag()` 一次性入栈，`cancelDrag()` 回滚
- 自动存档：变更后 700ms 防抖写入 IndexedDB（`project` 与 `assets` 两个 store）
- 启动：`app/bootstrap.ts` 读取存档 → 恢复素材 objectURL → 没有存档则生成示例工程

## 导出

`exportVideo()` 用 `canvas.captureStream(fps)` + Web Audio 的 `MediaStreamAudioDestinationNode`
合成一路 MediaStream，交给 `MediaRecorder` 实时录制：

1. 预加载图片、解码音频
2. 从导出起点开始播放（音频时钟为主时钟，保证音画同步）
3. 每帧渲染后进度回调；到终点停止录制
4. 输出 `video/mp4`（浏览器原生支持时）或 `video/webm`

## 目录

```
src/
  app/        bootstrap（启动、拖拽导入）、assetImport（文件 → 素材）
  components/ 界面组件；panels/ 是弹窗类面板；inspector/ 是各 Block 的参数表单
  data/       demo.ts：示例工程（运行时生成 SVG 素材与 WAV 音乐）
  engine/     渲染/状态/音频/导出/素材缓存
  store/      zustand 状态与全部写操作
  styles/     设计系统（base.css + 各模块 css）
  types/      project.ts 数据模型、defaults.ts 默认值、blockMeta.ts Block 元数据
  utils/      时间格式化、IndexedDB、媒体解码
docs/         架构说明与截图
```

## 开发

```bash
npm install
npm run dev        # http://localhost:5273
npm run typecheck  # tsc --noEmit
npm run build      # 产出 dist/
```

调试时浏览器控制台可用 `window.__gal`：`__gal.store.getState()`、`__gal.engine.computeState(project, 3.2)` 等。
