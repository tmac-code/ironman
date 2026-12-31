# 模型投放区

把原模型放在对应目录，随后在本项目里告诉我「模型已放好，帮我接入」。不需要自己写配置、改代码、生成图标或重新打包。想替换旧款时，请说明替换哪一款。没有说明时，我会优先保留旧款并做成新选项。

| 想增加什么 | 放在哪里 |
| --- | --- |
| 人物、驾驶员 | [characters/](characters/) |
| 一整套机甲 | [suits/](suits/) |
| 头盔、面罩 | [equipment/helmets/](equipment/helmets/) |
| 胸甲、胸部组件 | [equipment/chests/](equipment/chests/) |
| 手臂、手套 | [equipment/arms/](equipment/arms/) |
| 大腿、小腿、膝甲 | [equipment/legs/](equipment/legs/) |
| 靴子、脚部推进器 | [equipment/boots/](equipment/boots/) |
| 背包、辅助臂、推进背架 | [equipment/packs/](equipment/packs/) |
| 飞翼、翅膀 | [equipment/wings/](equipment/wings/) |

- 一件作品放一个文件夹或一个 ZIP，中文名可用。只有一个内嵌贴图的 GLB 时，可以直接放到分类下，例如 `characters/星野.glb`。
- 多个文件属于同一套时，把它们一起放在 `suits/烈焰先锋二代/`。请保留贴图、材质和相对路径。可一起放一张理想效果图，方便对色和对比例。
- 首选 GLB。也接受 glTF 配套文件、FBX、OBJ 配套文件和 Blender 工程。只提供整块静态模型也可以先收件，独立拼装、眨眼和活动机构需要后续分件或绑定。
- 不要覆盖 `public/models/` 或 `dist/`。投放文件默认不参与版本控制和网页发布，请另留源文件备份。拷入文件不会触发自动执行。
- 背翼和背包共用背部位置。需要一起穿时，可以交付一组带可拆翼的背包。

交给建模师的材料见[四页图解](../templates/model-guide.pdf)、[建模规范](../../docs/model-import.md)和[可编辑参考模板](../templates/README.md)。
