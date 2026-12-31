# 《小小机甲师》模型交付与建模规范

**交模型只需要做两件事。** 先把文件放入[模型投放区](../design/incoming/README.md)的对应目录，再在项目对话里说「模型已放好，帮我接入」。如果要替换某个旧款，请一并指明。默认会保留旧款。下文技术设置由接入人员处理，建模师可以直接使用[参考工程](../design/templates/README.md)。

| 交付内容 | 最快的起点 | 交付举例 |
| --- | --- | --- |
| 新人物 | [人物骨架工程](../design/templates/pilot.blend) | `design/incoming/characters/星野.glb` |
| 一整套机甲 | [六部位试装工程](../design/templates/fitting.blend) | `design/incoming/suits/星海工程师.blend` |
| 一个可换部位 | 在试装工程里只改所需部位 | `design/incoming/equipment/helmets/星海头盔.blend` |
| 多件可拼装的翅膀 | [霜翼样例](../design/templates/equipment/wings/wing-reference/) | `design/incoming/equipment/wings/极光翼.zip` |

![分件机甲在游戏渲染器中的正、侧、背试装](verification/library/suit-fit.webp)

可打印的[四页图解手册](../design/templates/model-guide.pdf)中附有参考人台的骨架位置图和交付检查表。

## 一、交付文件

- **首选 GLB，glTF 2.0，贴图内嵌。** 有绑定、预留转轴或复杂材质时，建议附可编辑的 Blender 源工程。推荐 Blender 5.0 或兼容版本。
- 也可交 glTF 与 BIN、FBX、OBJ 与 MTL、BLEND。配套文件放在同一个子目录或 ZIP 中，保留贴图和相对路径。独立文件需要自带资源。OBJ 适合静态外壳，无法携带人物骨骼、权重和形态键。
- 每件作品占一个子目录或一个 ZIP，允许中文文件名。多个版本可以放不同的目录。一件作品有多个候选主文件时，接入人员会指定要使用的那个。
- 同包可放设计图、正侧背视图、颜色参考和预期动作说明。有开合、伸缩或展开时，最好给出收拢与展开两种状态。原始造型、硬表面倒角和材质细节决定实机还原上限。
- 使用相对路径、本地数据或打包资源。请移除外链库、未经烘焙的程序材质、灯光、摄像机和无关场景。模型可以含参考动画，游戏会移除动画片段并使用运行时动作。导入流程不需要作者运行脚本。
- 暂不支持嵌套 ZIP、加密 ZIP、软链接及远程资源。每包上限 768 MiB、2048 个条目。超过时保留原工程，另导出适合手机的副本。

## 二、比例、骨架和形态

### 坐标约定

使用 glTF 坐标，Y 向上、Z 朝角色正前、X 朝角色自身左侧。L 为人物左侧，R 为人物右侧。Blender 里 Z 向上、负 Y 朝前，导出勾选默认的 Y Up。脚底位于 Y = 0，左右脚之间为地面原点，双臂自然下垂，拇指略朝前。参考身高约 5.58 个游戏单位。

请以[标准骨架 GLB](../design/templates/characters/pilot-reference/model.glb)或 [15 个挂点的精确坐标](../design/templates/anchors.json)为准。表内 ± 的正号对应 L，负号对应 R。坐标为标准站姿的世界坐标，适合量取位置。新人物可以有自己的比例。

| 关节 | 名称 | X | Y | Z |
| --- | --- | ---: | ---: | ---: |
| 骨盆 | `pelvis` | 0 | 2.740 | 0 |
| 脊柱 | `spine` | 0 | 2.960 | 0 |
| 头 | `head` | 0 | 4.490 | 0 |
| 肩 | `armL / armR` | ±0.541 | 4.056 | 0 |
| 肘 | `foreL / foreR` | ±0.760 | 3.318 | 0 |
| 腕 | `handL / handR` | ±0.909 | 2.653 | 0.020 |
| 髋 | `thighL / thighR` | ±0.245 | 2.740 | 0 |
| 膝 | `shinL / shinR` | ±0.387 | 1.465 | 0 |
| 踝 | `footL / footR` | ±0.454 | 0.306 | 0 |

### 人物

- 默认 `native` 保留原生骨架、蒙皮、UV 和材质。人物性别、肤色、发型、身材由模型本身表现。体型差异较大时，配合单独的装备缩放、位移或重做内衬。
- 骨骼顺序为 `pelvis → spine → head`、`spine → armL → foreL → handL`、`pelvis → thighL → shinL → footL`，右侧同理。允许中间有其他骨骼。骨骼名称不同可以映射。请避免负缩放和非均匀骨骼缩放。每个主要关节名称唯一。
- 头发和饰品建议分别放在 `hair` 和 `hairAccessory` 下。手掌与手指可用 `palmL/R` 和 `digitsL/R`。穿头盔时会收拢头发、隐藏独立饰品，戴整手手套时隐藏对应手掌。合成同一蒙皮且无独立权重的头发和手掌需要拆分后才能单独处理。
- 可选 `Blink` 和 `Smile` 形态键分别提供眨眼和笑容。也可为两眼保留 `eyeL/R`。已有骨架参考使用刚性权重，自制皮肤建议按新拓扑重新刷权重，重点测试肩、肘和膝。
- 原生人物身高超出 4.2～6.9 范围或脚底偏离地面超过 0.25 时，会先校准到参考身高与地面，再检查穿戴。运行时还可对整个人物乘 0.7～1.2 倍，对每个装备槽乘 0.5～2 倍并做每轴最多 1 单位的局部微调。
- `rigid` 仅用于按标准关节空物体分组、无自带蒙皮和表情的纯色刚性人物。需要自定义骨骼、表情或贴图时使用 `native`。

![人物与参考套装试穿](verification/library/acan-fit.webp)

## 三、装备与整套机甲

### 部位表

| 分类目录，均相对 `design/incoming/equipment/` | 套装文件名 | 可用挂点，省略 `at_` 前缀 |
| --- | --- | --- |
| `helmets/` | `helmet.glb` | `head` |
| `chests/` | `chest.glb` | `spine`、`armL/R`、`pelvis` |
| `arms/` | `arms.glb` | `armL/R`、`foreL/R`、`handL/R` |
| `legs/` | `legs.glb` | `thighL/R`、`shinL/R`、`pelvis` |
| `boots/` | `boots.glb` | `footL/R` |
| `packs/` 或 `wings/` | `pack.glb` | `spine` |

背包和翅膀共享背部槽。需要两者一起穿时，可以将背座和可拆翼作为同一组件的独立零件。左右装备同属一个部位，分别挂到各自关节。

### 三种整套交法

1. **在试装工程中改造。** 复制 [fitting.blend](../design/templates/fitting.blend)，直接在穿戴姿态下替换网格。保留原有部位、挂点、约束、人台及场景属性。另存后把工程放入 `suits/`，工具会剥离参考人台和共用核心、还原局部坐标。单独投放到某个装备目录时只取对应部位。详见[模板用法](../design/templates/README.md)。
2. **六个独立文件。** 按表格命名，放在同一个子目录，参考[分件样例](../design/templates/suits/suit-reference/)。没有某些部位时，可以把现有部位作为单件分别交付。
3. **一个文件六个组。** 顶层只留 `helmet`、`chest`、`arms`、`legs`、`boots`、`pack` 六个无变换空物体，其下分别采用下节的局部层级。不要带人物。不同部位重名的 `unit` 可改成 `legs__unit`、`boots__unit` 等，在分离时会还原。

### 自制局部结构

每个独立文件从零件层开始。不可拆件用 `unit`。可拆件用平级的零件空物体，装配父子关系另配。零件层无位移、无旋转、缩放为 1。下一层是 `at_关节名`，使用相对该关节的位移。保留可动机构的空物体，转轴原点放在真实铰链处。重复挂点可用 `at_head.001`、`at_headVisor` 或 `at_head_left` 区分。

```text
harness
  at_spine
    背座网格
wingL
  at_spineWingL
    foldL
      左翼网格
wingR
  at_spineWingR
    foldR
      右翼网格
```

- 例如，参考头盔相对 `head` 的位移为 `(0, 0.448, -0.036)`，套在标准人台上时原点高度为 `4.490 + 0.448 = 4.938`。胸甲支撑相对 `spine` 为 `(0, 0.778, 0.017)`，背座为 `(0, 0.769, -0.422)`。直接交试装工程时不要再手工减一次。
- 四肢分别放入各自挂点。一个刚性网格跨过肘或膝，弯曲时就会穿帮。不要把驾驶员和机甲焊在一起。多零件机甲需保留独立层级，已蒙皮的装备先烘焙成刚性分件。
- 简单头盔、胸甲、背部单件可按局部原点自动补组，仍需核对朝向和贴合度。无左右标识的肢体、不可分的整机和无关节的人物会在检查中标明待处理。
- 复用烈焰、深海或雷霆模板时，保留原始零件和活动节点名称。烈焰胸甲引用共用闪电核心，文件中仅提供支撑与肩甲。自制胸甲可用新的零件结构和独立核心。

![霜翼收拢和展开](verification/library/frost-fit.webp)

## 四、材质、画面和移动端预算

- 使用金属度与粗糙度 PBR 材质。建议准备底色、切线空间法线、粗糙度、金属度、AO 和自发光贴图。底色与发光用 sRGB，其余数据贴图用 Non-Color。合并 ORM 时依次用红、绿、蓝通道。烘焙程序节点，保留 UV 和正确法线。
- 大色块外壳优先命名 `enamel`。希望自由改色的贴图宜保留明暗、减少固有色。透明罩片、金属包边和标识独立分材质。`energy`、`lens`、`lightning` 用于可控发光。可另指定可换色材质清单。避免共面闪烁和过多透明叠层。
- 手机屏幕优先保证外轮廓、头身比例、甲片厚度和结构缝。大边缘用真实倒角，小螺丝与细纹优先烘焙。不要把强光和阴影画死在底色里。

| 项目 | 推荐目标 | 导入时的检查或处理 |
| --- | --- | --- |
| 角色三角面 | ≤ 60,000 | 单个输出模型超过 250,000 时先减面 |
| 单部位三角面 | ≤ 30,000 | 同上，保留轮廓与活动件 |
| 每个输出模型的绘制分组 | ≤ 48 | 超过 400 时需先合并 |
| 贴图 | 常用 1024，重点部位 2048 | 接受 PNG、JPEG、WebP，单图像素数上限 8192²，生成版最长边 ≤ 2048 |
| 单个游戏 GLB | 尽量小于 3 MiB | 压缩后上限 24 MiB |

三角面与绘制分组按实例累计。工具会压缩几何、处理贴图并重新解码核验。高模可以保留作烘焙源，不能靠压缩替代合理的拓扑。最终帧率以真实设备为准。

## 五、接入人员使用的配置

**模型提供者可跳过本节。** 文件夹或 ZIP 可附一份 `model.json`，直接放置的单文件可用同名 JSON，例如 `星野.glb` 和 `星野.json`。没有配置时按分类和文件名识别。中文名保留显示，内部自动生成稳定编号。进入正式库后不要随意改编号。

- `id` 使用小写英文字母开头，后接小写字母、数字或短横线，最长 48 位。`boy`、`lan`、`flame`、`ocean`、`thunder` 以及已登记名称不可重复。`kind` 分为 `character`、`suit`、`equipment`。
- 多个候选源文件用 `files` 指定。键为 `character`、`suit` 或部位表中的部位名，值为相对配置文件的路径。导入完成后游戏清单不保留源路径。
- `avatar.bones` 将标准关节名映射到源节点名。`materials` 以材质名指定十六进制颜色。`fit` 在装备局部坐标中校正。下例假设角色具备对应的骨骼和表情。

```json
{
  "id": "star-pilot",
  "name": "星野",
  "kind": "character",
  "files": { "character": "model.glb" },
  "avatar": {
    "rig": "native",
    "bones": { "head": "Rig:Head" },
    "blink": "Blink",
    "smile": "Smile",
    "fit": { "helmet": { "scale": 1.02, "offset": [0, 0.01, 0] } }
  }
}
```

完整的可导入样例见[人物配置](../design/templates/characters/pilot-reference/model.json)、[套装配置](../design/templates/suits/suit-reference/model.json)和[霜翼配置](../design/templates/equipment/wings/wing-reference/model.json)。

### 零件、卡扣与能力

- 每个 `items` 元素指定 `slot` 和 `name`。可用 `template` 复用现有分件结构，或用 `parts` 自定义。只提供 `unit` 时按整体件处理。`paint` 列出允许换色的材质，`light` 设灯光颜色，`covers` 控制头发或手掌遮挡，空数组关闭遮挡。
- 零件 `id` 对应顶层空物体。用英文开头的字母、数字、下划线或短横线，避免沿用内置核心和肩甲的保留编号。`parent` 必须排在子件之前。`side` 取 `L` 或 `R`，`optional` 指可选装饰。`locks` 可为 `["center"]`、`["L"]`、`["R"]` 或 `["L", "R"]`。拆掉父件后，子组件保留内部连接，暂时失去供能，装回并扣紧父件后恢复。
- `rules` 中的 `parts` 需全部连接且扣紧。省略时要求完整装备。先产生 `traits`，再按 `needs` 检查全身标签，最后开放 `actions`。`hands` 指定参与动作的手，`boosts` 只增强已有动作。带 `needs` 的规则不能再产生标签。
- 例如，喷射战靴提供 `thrust`，完整霜翼可展开、悬浮和冰冻，另有 `thrust` 才能飞行和冲刺。密封头盔提供 `sealed`，水下推进器据此开放潜水。
- `drivers` 将动作输入映射到唯一命名的空物体。`rotation` 使用弧度，`position` 使用模型单位，`axis` 为 `x/y/z`，`amount` 为相对初始值的变化量。可用输入为 `open`、`visor`、`nozzle`、`power`、`spin`、`grip`、`deploy`、`brace`、`claw`、`freeze`、`dash`、`lamp`。同一轴只配置一次。
- 可复用动作包括 `visor earL earR lamp core pump fist grab spray carry bend fins squat toe jump kick brace rail wings nozzle hover fly propeller dive claw dash freeze`。全新玩法需要另写动作和反馈逻辑。没有能力配置的普通新零件默认只参与拼装和换装。

## 六、导入、检查与交付

复制文件不会自动执行模型脚本、覆盖现有装备或触发发布。接入人员收到消息后按以下顺序操作。命令在工程根目录执行，用扫描报告中的实际编号替换 `star-pilot`。

```sh
npm run models:scan
npm run models:import -- --only star-pilot
# 检查暂存图、尺寸、挂点、材质与动作后再入库
npm run models:install -- --only star-pilot
npm run models:verify
npm test
npm run build
```

1. 扫描和导入结果位于 `.local/model-library/`。`staged/<编号>/` 中的 `fit.webp` 展示正、侧、背和机构，`inspection.json` 记录尺寸、网格、关节与绘制数据，`pack.json` 是生成的配置，`files/` 是候选游戏资源。人物另有 `full.webp`。
2. 对照设计图检查剪影、脸部、头盔开口、色板、透明件、发光、边缘倒角和内衬。试转头、抬臂、屈膝、喷射、展开和混搭，检查穿模、悬空、左右方向与手掌遮挡。需要修改时在工作副本中调整，再导入。
3. 安装会复核源件、暂存配置、GLB 和图标。相同编号默认拒绝覆盖。仅在明确更新旧款且装配结构兼容时使用 `models:install -- --only 编号 --replace`。更改零件、父子关系和卡扣时另用新编号，保留旧存档。替换前的模型与清单在本次 `run-*/` 中备份。
4. 正式资源位于 `public/models/library/`，登记在 `src/config/library.json`。构建后验证触控、换装、撤销、存档、离线加载与资源更新，再提供本机预览和对照图。真机验收、公网发布另行安排。

只有游戏版资源和图标参与网页打包。原模型、参考图、检查报告和临时工程保留本地，务必另存原件备份。
