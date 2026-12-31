# 小小机甲师

一款面向 4～10 岁儿童的竖屏 3D 拼装游戏。孩子可以在实验室给小小机甲师穿戴装备，拆开组件研究机械结构，再亲手控制飞行、潜水和搬运。

[本机试玩](http://127.0.0.1:4180/) · [演示分段说明](docs/verification/README.md#游戏画面) · [开发清单](docs/progress.md) · [测试与画面](docs/verification/README.md) · [三套分件 GLB](design/models-v1/README.md) · [部署说明](deploy/README.md)

<img src="docs/verification/library/acan-pilot.png" width="215" alt="默认驾驶员阿灿"> <img src="docs/verification/library/acan-suit.png" width="215" alt="试穿烈焰先锋"> <img src="docs/verification/library/acan-flight.png" width="215" alt="阿灿试飞">

## 增加人物与机甲

把作品放入[模型投放区](design/incoming/README.md)后，在项目对话里说「模型已放好，帮我接入」。人物放 [characters](design/incoming/characters/)，整套放 [suits](design/incoming/suits/)，单件放 [equipment](design/incoming/equipment/) 的对应部位。优先使用自带贴图的 GLB，配套文件放同一目录或 ZIP。复制文件不会自动上架。

[四页图解](design/templates/model-guide.pdf) · [建模规范](docs/model-import.md) · [人物骨架](design/templates/pilot.blend) · [六部位试装工程](design/templates/fitting.blend) · [参考文件与用法](design/templates/README.md) · [新增系统验收](docs/verification/library/README.md)

## 开始玩

- 点左侧头像「换装」打开人物与机甲。默认驾驶员是[阿灿](docs/verification/library/acan-fit.webp)，可一键穿整套或从单件库混搭。旧作品、收藏和恢复备份会自动换成阿灿，保留装备和配色。
- 在「背包」选择霜翼，接好左右翼并扣紧卡扣，可以展开、悬浮和冰冻训练箱。配双涡轮喷射战靴可以飞行与冲刺。

- 点人物或底部分类切换部位。点装备图穿上，再点一次取下。拖动场景旋转，双指捏合缩放。
- 在「胸甲」下点第一张卡的「拼装」。按顺序把零件拖到接口，也可以点零件再点加号。核心入槽后扣紧左右两边，按住试转。「帮我装」会补齐缺少的功能件。
- 点「试穿」回到全身视角。选择「启动机甲」进入测试区。只戴一只手套就能握拳，双筒背包配喷射战靴可以飞行，鲨鱼头盔配水下推进器可以潜水，左右机械拳锁好就能搬运。
- 调色板可为整套、单件、零件或灯光换色。用相机保存照片，点右下角保存按钮收藏独立副本。当前装配进度自动保存在这个浏览器的 IndexedDB 中。
- 设置里的「离线资源」显示下载进度。等到「基础内容可离线」即可断网玩烈焰先锋。点「下载全部资源」，等到「全部内容可离线」即可离线使用全部装备。清理浏览器的全部站点数据会同时清除存档和收藏。

## 本地开发

使用 Node.js 22.12+、npm 和支持 WebGL 2 的浏览器。运行已有模型只需前端依赖。

```sh
npm ci
npm run dev
```

打开 Vite 提示的地址。附加 `?preview=core` 单独查看闪电核心，附加 `?stats=1` 让正式游戏在画布的 `data-*` 属性中记录渲染数据。PWA 测试使用生产构建。

```sh
npm run format:check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` 包含类型检查。构建后可运行 `npm run preview`，或用 `sh tools/preview.sh start` 在本机 4180 端口预览独立 Nginx。用 `npm run release:pack` 生成和回读游戏、分件模型与建模师模板三个本地交付包。更多命令见[开发工具说明](docs/toolchain.md)。

## 工程结构

| 目录 | 职责 |
|---|---|
| [src/components](src/components/) · [src/stores](src/stores/) | Vue 界面、Pinia 作品状态与离线下载 |
| [src/game](src/game/) · [src/config](src/config/) | Three.js 场景、人物、机构、动作和装备规则 |
| [src/services](src/services/) · [src/offline](src/offline/) | 存档校验、IndexedDB 与版本化资源缓存 |
| [public](public/) · [tools](tools/) | 游戏资源，Blender 生成、缩略图、导出和检查脚本 |
| [tests](tests/) · [deploy](deploy/) | Vitest 规则测试、Playwright 交互测试和 Nginx 配置 |

## 设计与验收

- [游戏开发方案 V1.0](docs/game-plan-v1.0.md) · [P1～P8 开发与验收记录](docs/progress.md) · [待测真机项目](docs/verification/physical.md)
- [三套装备逐件验证](docs/verification/equipment.md) · [概念图与游戏模型对照](docs/verification/model-comparison.md) · [性能测量](docs/verification/performance.md)
- [「烈焰先锋」美术还原方案](docs/flame-art-plan.md) · [装备分解图](docs/verification/models/exploded.webp) · [竖屏布局](docs/game-plan-v1.0.md#41-竖屏布局) · [原始生成提示词](design/mech-prompt.txt)

概念原稿、早期界面图、历史验收截图、演示视频和美术评审 PDF 仅保存在本地。具体路径见 [.gitignore](.gitignore)，克隆仓库不会下载这些文件。
