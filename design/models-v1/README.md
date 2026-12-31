# 小小机甲师 · 三套分件模型

![从三个独立 GLB 重新导入 Blender 后的同框渲染，左为深海鲨鱼，中为烈焰先锋，右为雷霆工程师](lineup.webp)

## 查看整机

用 Blender 的 glTF 2.0 导入器打开以下文件。这三份初版存档包含当时的驾驶员、六组装备、关节层级和标准 PBR 材质，采用静态穿戴姿态。安装、握拳、起降等动作由游戏代码实时驱动。GLB 内没有预烘焙的动画片段、实验室或粒子。

| 机甲 | 文件 | 三角面 | 材质 | 蒙皮组 | 造型与动作 |
|---|---|---:|---:|---:|---|
| 烈焰先锋 | [flame.glb](flame.glb) | 65,668 | 43 | 12 | 橙白外甲、折叠猫眼面罩、闪电涡轮、左右双筒及靴底喷口 |
| 深海鲨鱼 | [ocean.glb](ocean.glb) | 42,048 | 34 | 7 | 蓝白外壳、鲨鱼背鳍、两侧鳃片、可收放腿鳍及带防护罩的推进叶轮 |
| 雷霆工程师 | [thunder.glb](thunder.glb) | 39,992 | 33 | 7 | 黄黑工程帽、工作灯、重型机械拳、液压腿、支脚及双辅助臂 |

三套外部文件已用 Khronos glTF Validator 检查，每份均为 0 个错误、0 个警告。Blender 5.0.1 回读检查了六个部位、主要骨骼、穿戴高度、左右范围和三角面数量。导入时生成的自定义骨骼显示形状不计入网格。

## 游戏使用的分件

- [当前游戏驾驶员阿灿](../../public/models/library/acan/character.glb)的六组挂点以头、脊柱、上肢、下肢、双脚和背部为基准。模型面朝正 Z 轴，Y 轴朝上，L、R 是人物自身的左右。
- [烈焰先锋](../../public/models/equipment/flame/)、[深海鲨鱼](../../public/models/equipment/ocean/)和[雷霆工程师](../../public/models/equipment/thunder/)各有头盔、胸甲、手臂、腿甲、战靴、背包六份 GLB。[五层闪电核心](../../public/models/equipment/flame/lightning.glb)独立加载。运行文件使用 Meshopt 压缩，查看器需要对应解码器。
- 每件装备按装配步骤和挂点命名。焰猫的四片面罩、双手指节、滑轨、喷口和叶轮有独立转轴。运行时将同一挂点的静态面合批，活动部件保留刚性权重。游戏材质分开处理主色、裸露金属、面罩和发光色。
- 资源目录包含 [18 张装备图](../../public/icons/)和 [39 张可拆件图](../../public/icons/parts/)。十件整件装备直接使用自身的装备图。所有图来自游戏模型的离屏渲染。

## 复现

安装方法见[开发工具](../../docs/toolchain.md)。以下命令依次生成压缩分件、缩略图、装配校验、对照图和整机交付文件。导出会覆盖相应的生成物，临时模型写入项目的 `.local`。

```sh
npm run models:core -- --render
npm run models:figures
npm run models:photos
npm run models:verify
npm run models:compare
npm run models:export
```

[六张设定图与游戏视角对照](../../docs/verification/model-comparison.md) · [模型生成脚本](../../tools/models/) · [装备与挂点配置](../../src/config/equipment.ts)
