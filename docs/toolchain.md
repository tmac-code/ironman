# 《小小机甲师》开发工具

运行游戏只需要现代浏览器和 WebGL 2。仓库直接提供可加载的 GLB，日常前端开发不用启动 Blender。

## 前端与浏览器

使用 Node.js 22.12 以上的 22.x 版本和 npm。在仓库根目录安装锁文件中的依赖与 Playwright 对应的浏览器。

```sh
npm ci
npx playwright install chromium
npm run dev
```

- `npm run format:check` 使用锁定的 Prettier 检查界面、逻辑、测试及工具脚本。
- `npm run typecheck` 检查 TypeScript 和 Vue 模板。
- `npm test` 运行 Vitest 规则测试。
- `npm run build` 检查类型并输出静态网站至 `dist/`。
- `npm run preview` 本机预览构建产物。预览地址后加 `?preview=core` 可独立测试闪电涡轮。
- `npm run test:e2e` 以浏览器测试已构建的网站，自动启动和关闭 4173 端口的预览进程。也可传入环境变量 `GAME_URL` 测试已运行的本机站点。

无窗口的 Linux 机器需要 Chromium 动态库和中文字体。Ubuntu 可按缺失项补齐，已有安装不必重复。系统包安装需要管理员权限。

```sh
apt-get install --no-install-recommends --no-upgrade fonts-noto-cjk libnss3 libnspr4 libasound2t64 libcups2t64 libx11-xcb1 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libxkbcommon0 libgbm1 libdrm2 libvulkan1
```

## 建模与媒体

在 Ubuntu 的 Blender 环境中安装 NumPy 供 glTF 导出器使用。FFmpeg 负责视频与音频检查。glTF Transform 和 Meshoptimizer 使用项目锁定的 npm 版本。

```sh
apt-get install --no-install-recommends --no-upgrade blender python3-numpy ffmpeg
npm run models:core -- --render
npm run tools:check
```

建模命令从五个独立组件生成闪电核心，保留涡轮、盖板、左扣和右扣的独立变换。临时 GLB 在 `.local/models/` 中，Meshopt 压缩版写入 `public/models/equipment/flame/lightning.glb`。`--render` 同时生成 Blender 参考图。

`tools:check` 将重建的测试模型和图片写入 `.local/verification/`，不替换游戏资源。它检查工具版本、离屏渲染、GLB 导出与编码、H.264 视频和关键帧、构建、单元测试及 Chromium 交互。浏览器测试使用 SwiftShader 以便在无独显的环境复现，不能据此判断真机帧率。

### 人物与机甲导入

[投放区](../design/incoming/README.md) · [建模与交付规范](model-import.md) · [模板说明](../design/templates/README.md)

- `npm run models:scan` 清点待接入文件。可用 `-- --only 编号` 选择一件，或用 `-- --source 路径` 在其他同结构目录中工作。空目录不修改游戏资源。
- `npm run models:import` 只生成本地暂存文件。GLB 和 glTF 使用 glTF Transform，FBX、OBJ 及 BLEND 由 Blender 后台转换，ZIP 使用 Python 3 解包，图片交由 Chromium 和 Sharp 生成。已在 Blender 5.0.1 上测试。
- 检查 `.local/model-library/staged/编号/fit.webp` 和 `inspection.json` 后使用 `npm run models:install -- --only 编号` 写入游戏库。原文件变更或同名冲突将中止安装，替换规则见建模规范。
- `npm run models:test` 在隔离副本上生成格式用例、执行导入、安装保护检查及 Chromium 穿戴测试。需要 Blender、Python、Playwright Chromium 和本机回环访问权限。
- `npm run models:templates` 从项目造型生成参考人台、骨架、试装工程和可编辑 GLB，覆盖 `design/templates/` 中的标准样例。修改模板前先另存副本。`npm run models:examples` 在 `.local/model-library/examples/` 重建示例驾驶员和霜翼的源文件，两条命令均不安装新模型。
- `npm run models:guide` 从原生人物和挂点表生成[四页图文手册](../design/templates/model-guide.pdf)，核对坐标、图片和版面。
- 重新出图、规则测试、生产构建与本机离线检查后再交付。投放区和本机报告不进入网页包。

### 资源再生成

`public/` 已含运行所需的全部模型、图标及机械音效。下列生成命令会改写相应资源。制作新模型时先更新 [Blender 脚本](../tools/models/)与[装备配置](../src/config/equipment.ts)，再依次执行分件生成、缩略图和检查。生成物变化后再执行一次生产构建。

| 命令 | 操作 |
|---|---|
| `npm run models:core` | 重建五件式闪电核心 |
| `npm run models:figures` | 建模并压缩十八件基础装备 |
| `npm run models:photos` | 从实际模型生成装备和零件 WebP 图 |
| `npm run models:verify` | 在 WebGL 中加载、着色、试用和卸下每一件，验证跨套挂点及释放 |
| `npm run models:compare` | 重绘[模型对照](verification/model-comparison.md)里的观察视角 |
| `npm run models:export` | 导出三份独立 GLB、检查格式，并由 Blender 回读和渲染同框图 |
| `npm run icons` | 生成 PWA 图标 |

[音效](../public/audio/workshop.mp3)由原始机械拟音素材混音编码而成。替换素材时可使用 `sh tools/mix-sound.sh 原始音效.wav`，同步调整 [Feedback.ts](../src/game/audio/Feedback.ts) 里的毫秒片段范围。中文播报走设备的离线普通话语音，设备缺少对应语音时保留画面提示和机械音效。

## 发布验证

请先构建并运行[独立 Nginx](../deploy/README.md)。默认检查本机 4180 端口。Linux 上的桌面安装测试需要完整的 Chromium、Xvfb 与 xauth。跨浏览器测试另需 WebKit，使用 Playwright 安装相应浏览器，按环境需要补齐依赖。

```sh
apt-get install --no-install-recommends --no-upgrade xvfb xauth
npx playwright install webkit
npm run release:check
GAME_URL=http://127.0.0.1:4180 npm run test:e2e
npm run pwa:check
npm run webkit:check
npm run perf
```

- `release:check` 核对生产目录、HTTP 缓存策略和资源完整性。
- `npm run release:pack` 使用 Python 3 将游戏、分件模型与建模师模板分别写入 `.local/releases/`，逐项回读并保存校验文件。
- `test:e2e` 可指定环境变量 `EVIDENCE_DIR=.local/evidence` 留存交互截图。测试会使用自己的浏览器配置。若运行环境限制单次进程时长，可按文件执行，例如 `npm run test:e2e -- tests/e2e/assembly.spec.ts`。指定 `文件名:测试起始行` 可以仅复跑一个场景。
- `pwa:check` 在独立的临时用户目录和虚拟显示器里用 Chromium 安装应用，指定独立窗口，断网启动并检查刷新后的存档，然后卸载并清理临时目录。
- `webkit:check` 在 WebKit 的 375 × 812 触摸视口中验证 3D、胸甲拼装和断网恢复。标准环境使用 Playwright 自带启动器。如需补齐系统库，先用 `npx playwright install-deps --dry-run webkit` 查看缺少的包。本机额外的 WPE 图形、音频及触控运行库解压在 `.local/webkit/runtime/usr`，只有该项测试读取，未升级系统组件。
- WSL 中如果 WebKit 在第一次轻触时等待本机音频服务，可用 `PULSE_SERVER=unix:/dev/null GST_PLUGIN_FEATURE_RANK=pulsesink:NONE npm run webkit:check` 单独复核画面、触摸和离线存档。这次运行不验证音频输出。
- `perf` 默认冷启动三次，设置 `COLD_RUNS` 可改变次数。结果写入 `.local/verification/performance.json`。请单独执行以减少同机其他任务对时间的影响。

## 故障排查

- 若本机旧版 npm 在解析依赖时出现 `edgesOut` 内部错误，可在 Node.js 22 下用 `npx --yes npm@11 ci` 按锁文件安装。无需替换系统 npm。
- 浏览器提示缺库时，检查 Playwright 安装输出并按缺失的共享库补装软件包。无显示服务时优先运行默认的无头测试。
- 检查中文时执行 `fc-match 'sans-serif:lang=zh-cn'`，确保能选到支持简体中文的字体。

## 本机验收记录

2026-12-30 在 WSL2 Ubuntu 26.04.1 中完成安装与检查。系统命令位于 `/usr/bin`，项目命令位于 `node_modules/.bin`。项目锁文件在独立目录用系统 npm 重新安装、启动、构建与测试通过。

| 工具 | 实测版本与结果 |
|---|---|
| Node / npm | 22.22.1 / 9.2.0。首次解析依赖时用临时 npm 11.21.3 生成锁文件 |
| Vite / TypeScript | 7.3.8 / 5.9.3，类型检查、开发服务与生产构建通过 |
| Blender / NumPy | 5.0.1 / 2.3.5，Cycles 离屏渲染与分件 GLB 导出通过 |
| glTF Transform / Meshoptimizer | CLI 4.5.1，网页解码器 0.24.0，七个核心活动节点可读取 |
| FFmpeg / FFprobe | 8.0.1，H.264 320×240 共 24 帧，关键帧转 PNG 通过 |
| Playwright / Chromium | 1.66.1 / 161.0.8219.4，完整及无头版本能运行 WebGL 2，缓存位于 `~/.cache/ms-playwright/` |
| 字体 | Noto Sans CJK SC，简体中文正常显示 |
| WebKit | 27.2，Playwright WPE 2413，Linux 软件渲染与离线交互通过 |
| Xvfb | 21.1.22，独立桌面 Chromium 安装与离线启动通过 |
| Nginx | 1.30.9，独立站点静态资源及 GLB 类型验证通过 |

构建后用 `sh tools/preview.sh start` 启动独立 Nginx，访问 <http://127.0.0.1:4180/>。使用 `sh tools/preview.sh stop` 停止该实例。项目配置不会修改其他站点。
