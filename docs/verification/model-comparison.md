# 造型与运动复核

[三套整机模型及 Blender 回读图](../../design/models-v1/README.md) · [烈焰先锋设计要点](../game-plan-v1.0.md) · [进度](../progress.md)

下图使用与游戏相同的分件、骨骼、材质和渲染器。为看清结构，正侧背视角采用正交相机，分解图将挂点沿局部方向移开。动作图复用了试用逻辑。人物和首套参考现有图稿，另两套依据装备设定独立设计。

## 烈焰先锋

| 本地原稿编号与主题 | 游戏渲染 | 核对结果 |
|---|---|---|
| 01 亮相 | [人物原型](models/pilot.webp) · [穿戴亮相](models/hero.webp) | 保留深蓝训练服、橙白分区、青色识别灯和闪电标志。头盔打开后可以看到表情。抬臂时手套与腕部相连，肘部留有深色关节。 |
| 02 三视图 | [正](models/front.webp) · [侧](models/side.webp) · [背](models/back.webp) | 核心对准胸口，两个液压杆位于前臂，小腿风扇向外，背包走独立背部通道。侧视能看到头盔与贮藏状态的双筒间隙。 |
| 03 面罩 | [收起](models/visor-open.webp) · [半闭](models/visor-half.webp) · [闭合](models/visor-closed.webp) | 四片甲片依次下翻，收起后藏入额甲。闭合时显示猫眼灯，耳件可单独拆下。转头时耳件、面罩、头盔均跟随头部。 |
| 04 背包 | [贴背](models/pack-in.webp) · [展开](models/pack-out.webp) | 中央控制模块保持居中，支架向两侧伸出，喷筒移到上臂外侧。拆一侧支架会连带取下同侧喷筒。 |
| 05 装备分解 | [分解示意](models/exploded.webp) | 肩甲、手套、腕部、腿甲和战靴分离显示。胸甲及其内部核心以总成展示。拆掉头盔与手套时恢复发型和手掌。 |
| 06 起飞 | [起飞姿势](models/launch.webp) · [混搭](models/mix.webp) | 抬膝、身体前倾，双筒和双靴同时喷射。每只战靴各有前后两个喷口，喷流方向随脚部旋转。 |

<img src="models/hero.webp" width="240" alt="亮相"> <img src="models/front.webp" width="240" alt="正面"> <img src="models/launch.webp" width="240" alt="起飞">

<img src="models/visor-open.webp" width="240" alt="收起"> <img src="models/visor-half.webp" width="240" alt="半闭"> <img src="models/visor-closed.webp" width="240" alt="闭合">

<img src="models/pack-in.webp" width="360" alt="背包收纳"> <img src="models/pack-out.webp" width="360" alt="背包展开">

## 扩展装备

| 造型 | 试用画面 | 重点 |
|---|---|---|
| [深海鲨鱼](models/shark.webp) | [模拟潜水](models/submerged.webp) | 防护罩扣紧后可试转，叶轮向外，能透过辐条看到旋转。配合鲨鱼头盔时面罩先闭合，随后进入水域，上浮后允许打开。 |
| [雷霆工程师](models/engineer.webp) | [双拳搬运](models/load.webp) | 腕座、传动齿轮、拳甲按左右独立拼装。单拳可以试握，双侧锁紧后两只手共同托住重物。 |
| [混搭飞行](models/mix.webp) | [工作台与试用](README.md) | 共用挂点，动作取决于装好的组件和锁扣。三种胸甲、三种核心和三套肩甲共同构成的 27 种实际挂载均已检查。 |

<img src="models/shark.webp" width="240" alt="深海鲨鱼"> <img src="models/engineer.webp" width="240" alt="雷霆工程师"> <img src="models/mix.webp" width="240" alt="混搭飞行">

## 造型取舍与待验项

实际模型采用分面造型和程序生成的金属材质。首套胸甲露出更多涡轮叶片，背部采用竖直灯带，训练服和关节表面接缝较简化。设定图里的海报布光和夸张透视与游戏中的可旋转视角有差异。外部 GLB 将游戏的逐顶点材质转为独立 PBR 材质，查看器的光照也会影响颜色。

已检查固定视角、抬臂、转身、握拳、下蹲、起飞和落地。检查覆盖选定视角和动作，没有穷举每个姿态的几何碰撞。仍需用实体手机对照六张设定图复核小尺寸下的细节和遮挡。
