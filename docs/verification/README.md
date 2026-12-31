# 小小机甲师 V1.0 本机验收

最新的[人物、机甲、能力与模型导入验收](library/README.md)包含新款试装图和测试结果。以下保留 P1～P8 初版记录。

2026-12-30 · 资源版本 `514eca987c22` · [打开 Nginx 本机预览](http://127.0.0.1:4180/) · [任务清单](../progress.md)

[逐件检查](equipment.md) · [造型对照](model-comparison.md) · [性能](performance.md) · [测试结果](results.json) · [待实测项目](physical.md)

<img src="models/hero.webp" width="216" alt="烈焰先锋模型"> <img src="models/submerged.webp" width="216" alt="潜水姿势"> <img src="models/load.webp" width="216" alt="搬运姿势">

## 游戏画面

34 秒竖屏演示仅保存在本地 `docs/verification/game/showcase.mp4`。视频从本机候选版的 WebGL 场景和触控界面逐帧采集，圆圈标出点击位置。视频无声，部分换装和变身加速展示。编码为 H.264，400 × 864，24 帧/秒。演示使用固定时间步长，软件渲染的实际测量方法见[性能说明](performance.md)。

| 起点 | 内容 |
|---|---|
| 00:00 | 胸甲支撑、五层涡轮、左右锁扣和按住试转 |
| 00:10 | 烈焰先锋六件换装、变身、起飞、转向与着陆 |
| 00:23 | 深海鲨鱼密封潜水、上浮 |
| 00:28 | 雷霆工程师搬起重物、放下并返回 |

## 交付范围

[测试结果](results.json)包含 64 项单元测试、23 项 Chromium 端到端测试，以及 WebKit 跨浏览器复核。端到端测试使用同一版构建，按测试文件分批运行。运行环境曾中断长进程，统计只包含重新执行后有完整报告的测试。下表把其中的功能按原清单映射到 12 个回归场景。

## 第 12.1 节回归

按[原方案的 12 个场景](../game-plan-v1.0.md#121-关键回归场景)逐项核对。使用 Chromium 161.0.8219.4、SwiftShader WebGL 2 和 Playwright 触摸模拟。场景编号与测试名对应。组合枚举使用 Vitest 与实际 GLB 检查。

截图文件名相对于本地 `docs/verification/game/`。场景编号链接到仓库中的测试代码。

| 场景 | 已验证结果 | 仓库资料或本地截图 |
|---|---|---|
| [P5-1](../../tests/e2e/assembly.spec.ts) | 放错位置退回，缺支撑时有引导。单扣提示右扣，双扣后试转，松手停止 | `drag.png` · `core-rotor.png` · `core-left.png` · `core-powered.png` |
| [P5-2](../../tests/e2e/assembly.spec.ts) | 支撑连同核心取下，撤销还原。拆猫耳后面罩仍能闭合 | [工作台规则](../../tests/assembly.test.ts) · [面罩](models/visor-closed.webp) |
| [P6-1](../../tests/e2e/assembly.spec.ts) | 空装引导、仅支撑展示、单手套握拳。跳过未锁核心时保留手套能力，返回保留锁扣 | [单侧机构检查](rigs.json) |
| [P6-2](../../tests/e2e/trial.spec.ts) | 只装喷射战靴可跳，补齐双筒后悬浮、转向、升降。拆一侧支架失去飞行和悬浮，撤销恢复 | `backpack-preview.png` · `liftoff.png` |
| [P6-3](../../tests/e2e/trial.spec.ts) | 看完和跳过后面罩、双筒、动作栏一致。返回时放下物块，推力、姿态与核心复位 | `liftoff.png` · `grab.png` |
| [P7-1](../../tests/assembly.test.ts) | 枚举 4,096 种状态，729 种六件齐全。核心和肩甲各 9 种配对，错接口被拒，27 种实际挂载通过 | [18 件明细](equipment.md) · [WebGL 检查](../../tools/verify-models.ts) |
| [P7-2](../../tests/e2e/mixed.spec.ts) | 更换背包后从飞行切换到潜水，摘盔保留推进试转，原有搬运和跳跃保持可用 | `mixed-home.png` · `mixed-flight.png` · `mixed-dive.png` |
| [P7-3](../../tests/e2e/mixed.spec.ts) | 同一胸甲的三种核心只增强匹配动作，移除后保留基础动作 | `replacement.png` |
| [P7-4](../../tests/e2e/workshop.spec.ts) | 换胸甲、关页重开并换回，仍保留紫色核心、左扣、未扣右侧和肩甲托盘。辅助只补缺件 | `painted-part.png` · `mixed-chest.png` |
| [P7-5](../../tests/e2e/workshop.spec.ts) | 随机和全部拆卸各可一步撤销，取消重置无改动。编辑收藏副本后找回原作品，原收藏完好。两种状态都可保存 PNG | [收藏和撤销测试](../../tests/store.test.ts) |
| [P8-1](../../tests/e2e/offline.spec.ts) | 基础缓存断网重开后可用。未下载装备和缺资源收藏有提示，临时试搭保留原作品 | `offline-base.png` · `temporary.png` |
| [P8-2](../../tests/e2e/offline.spec.ts) | 中断重试只请求缺件，全部下载后断网可拼装试用三套。模拟损坏后完整标志撤回，补齐后恢复 | `storage.png` · `interrupted.png` · `offline-ready.png` |

## 交互和故障复测

- 慢速加载使用受控请求暂缓下载人物文件。首帧之前保留加载提示并禁用主操作，场景渲染后开放点击。若加载超过 12 秒可点击重新加载。

- [四档触摸视口](../../tests/e2e/interface.spec.ts)覆盖 320×568、390×844、430×932 和 768×1024。中间两档额外模拟顶部 44、底部 34 CSS 像素的安全区。检查 48 像素目标、身体选件、横滑、整圈旋转、双指缩放、视角独立与小屏工作台和试用。
- 水下推进器先锁罩再试转。装好左拳可试握，机械臂补右拳后能搬运和放下。
- 在 WebKit 27.2 的 375 × 812 模拟触控视口中复测了实验室首屏、拼装核心、穿上战靴、断网刷新恢复装备、喷射跳跃及返回。使用 Linux 的 Playwright WPE 软件渲染。iOS Safari 仍需真机复测。
- 设置中的机械音效使用本地 MP3，浏览器验证了解码和静音。语音选取系统本地普通话，缺少语音时保留图文提示。当前测试环境没有可用的本地普通话声音。[语音和震动](../../tests/feedback.test.ts)使用受控接口验证限频、关闭、切后台和停止，不代表实体设备的听感与触感。未创建或保存新声音。
- 工作台丢失 WebGL 上下文后恢复到原步骤。IndexedDB 读取失败保留原作品和收藏，写入失败保留内存数据，重试成功后重开能恢复。
- [独立更新测试](../../tests/e2e/update.spec.ts)在临时回环站点模拟损坏的新版基础文件，旧版继续离线使用。文件修复后才允许切换，保留原存档和未改变的扩展头盔。检查其他应用的缓存空间没有被清理。

## 发布与离线入口

在干净目录按锁文件重新安装，执行 `npm run tools:check` 后构建目录逐文件一致。将游戏包解压到另一处独立目录，使用临时回环端口启动 Nginx，复核清单后停止临时实例。

保留的项目预览只监听 `127.0.0.1:4180`。基础 79 个文件共 3,114,333 字节，扩展 12 个文件共 764,128 字节，合计 3,878,461 字节。以上是清单文件的原始字节数。冷启动传输量见[性能实测](performance.md)。

- [站点核对脚本](../../tools/check-release.mjs)检查 91 个资源的长度、摘要、媒体类型和缓存头，另验首页、资源清单、工作线程以及缺失模型的 404 响应。HTTPS 模板用临时证书通过语法检查。公网没有发布。
- [桌面 PWA 检查](../../tools/check-pwa.mjs)使用独立 Chromium 配置和虚拟显示器。应用清单及可安装性检查均无错误。调用安装接口后明确选择独立窗口，在断网状态启动应用，换上头盔、刷新并读回存档。测试结束后卸载临时应用。
- 浏览器模拟的完整离线标记表示清单中的资源均已核验。实际设备能否提供本地普通话、震动和主屏幕安装仍受系统支持情况影响。手机和平板的 30/60 FPS 目标、长时间试用及儿童观察均保留在[实机表](physical.md)。

## 版本与问题记录

| 里程碑 | 可复核成果 | 发现与处理 |
|---|---|---|
| P1 | [分件核心](http://127.0.0.1:4180/?preview=core) · 手机和平板模拟截图保存在本地 `docs/verification/p1/` | 建立 Blender 导出、浏览器解码和触控验证流程 |
| P6 | 首版起飞画面保存在本地 `docs/verification/p6/lift.png` · 本机保留 `.local/milestones/playable-5b6c8e3f5256/` | 试用时原先有较多绘制调用。活动件合批后继续保留独立转轴。起飞时双臂与喷筒拉开距离 |
| P7～P8 | [三套分件模型](../../design/models-v1/README.md) · 本机保留 `.local/milestones/release-514eca987c22/` | 调整叶轮朝向、工作台取景、面罩收纳和小屏动作布局。补充断网、缓存损坏、更新失败与存档重试检查 |

需要单独比较旧版本时，可在仓库根目录执行 `python3 -m http.server 4190 --bind 127.0.0.1 --directory .local/milestones/playable-5b6c8e3f5256`，使用独立端口避免共用正式存档。复现工具和命令见[开发工具说明](../toolchain.md)。
