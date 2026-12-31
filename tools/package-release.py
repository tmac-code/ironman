"""Create portable release archives from a built, versioned workspace."""
from hashlib import sha256
from json import loads
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
out = root / ".local/releases"
out.mkdir(parents=True, exist_ok=True)


def read(relative):
    return (root / relative).read_bytes()


def release_files():
    manifest = read("dist/resources.json")
    worker = read("dist/sw.js")
    data = loads(manifest)
    if not worker.startswith(b"const manifest=" + manifest + b";\n"):
        raise ValueError("清单与 Service Worker 不一致")
    files = {"dist/resources.json": manifest, "dist/sw.js": worker}
    for item in data["files"]:
        path = "dist" + item["path"]
        payload = read(path)
        if len(payload) != item["bytes"] or sha256(payload).hexdigest() != item["hash"]:
            raise ValueError("资源与清单不一致，请重新构建 " + path)
        files[path] = payload
    for path in ("deploy/README.md", "deploy/nginx.conf", "deploy/nginx-site.conf.example",
                 "tools/preview.sh", "tools/check-release.mjs", "src/config/library.json"):
        files[path] = read(path)
    for module in loads(read("package.json"))["dependencies"]:
        package = root / "node_modules" / module
        if module == "gsap":
            src = (package / "gsap-core.js").read_text(encoding="utf-8")
            notice = src[src.index("/*!"):].split("*/", 1)[0] + "*/\n"
            files["notices/gsap.txt"] = notice.encode()
        else:
            license_file = next(package.glob("LICENSE*"))
            files[f"notices/{module}.txt"] = license_file.read_bytes()
    files["README.md"] = (f"""# 小小机甲师 V1.0 · {data['version']}

网页文件位于 `dist/`，请从 Web 服务器访问。Linux 本机已安装 Nginx 时在解压目录执行
`sh tools/preview.sh start` 并打开 <http://127.0.0.1:4180/>。结束时执行 `sh tools/preview.sh stop`。
若本机已有同端口的预览，请沿用当前预览或先结束该预览。

[部署配置和断网测试](deploy/README.md) · [依赖说明](notices/)

默认驾驶员为阿灿。点左侧头像选择整套机甲，点底部卡片穿戴装备，点「拼装」进入工作台。长按试转，点「试穿」查看全身。
双筒背包配喷射战靴能起飞，鲨鱼头盔配推进器能潜水，两只机械拳能搬运。
在背包里装好霜翼，可展开双翼和冰冻训练箱，配喷射战靴还能冲刺。
可从「设置 → 离线资源」下载全部模型。存档按浏览器和站点保存在本机。
""").encode()
    return data["version"], files


def model_files():
    files = {}
    for directory, pattern in [
        ("design/models-v1", "*.glb"),
        ("design/models-v1", "lineup.webp"),
        ("public/models", "**/*.glb"),
        ("public/icons", "**/*.webp"),
        ("public/models/library", "**/*.webp"),
        ("docs/verification/models", "*.webp"),
    ]:
        for file in sorted((root / directory).glob(pattern)):
            files[file.relative_to(root).as_posix()] = file.read_bytes()
    for path, payload in files.items():
        if path.startswith("public/") and payload != read("dist/" + path.removeprefix("public/")):
            raise ValueError("游戏包与模型包内容不一致，请重新构建 " + path)
    files["src/config/library.json"] = read("src/config/library.json")
    packs = loads(files["src/config/library.json"])
    names = [f"public/models/library/{p['id']}/{kind}.glb" for p in packs for kind in
             (["character"] if p["kind"] == "character" else [item["slot"] for item in p["items"]])]
    if any(path not in files for path in names) or sum(n.endswith(".glb") for n in files) != 22 + len(names):
        raise ValueError("模型文件数量和登记清单不一致")
    files["README.md"] = """# 小小机甲师 · 分件模型

![三套独立文件导入 Blender 后同框渲染](design/models-v1/lineup.webp)

- 整机文件使用标准 PBR 材质。用 Blender 导入 [烈焰先锋](design/models-v1/flame.glb)、
  [深海鲨鱼](design/models-v1/ocean.glb) 或 [雷霆工程师](design/models-v1/thunder.glb)。
  每一份保留关节、装备与活动机构，采用静态穿戴姿态，试用动作由游戏实时驱动。
- [运行时分件](public/models/)为 Meshopt 压缩 GLB，使用支持对应解码器的工具打开。
  正 Z 朝前，Y 轴向上，L 和 R 按人物左右标记。
- [扩展模型清单](src/config/library.json)记录新增人物、机甲和独立装备的挂点与能力。
- [零件图标](public/icons/)与[游戏模型对照视角](docs/verification/models/)由实际三维模型生成。
""".encode()
    return files


def template_files():
    """An allow-list keeps all incoming originals and working documents out of shared kits."""
    names = [
        "design/incoming/README.md", "docs/model-import.md",
        "design/templates/README.md", "design/templates/anchors.json", "design/templates/model-guide.pdf",
        "design/templates/pilot.blend", "design/templates/fitting.blend",
    ]
    for bucket in ["characters", "suits"] + [
        "equipment/" + name for name in ["helmets", "chests", "arms", "legs", "boots", "packs", "wings"]
    ]:
        names.append(f"design/incoming/{bucket}/.gitkeep")
    for model in ["characters/pilot-reference", "equipment/wings/wing-reference"]:
        names.extend(f"design/templates/{model}/model.{suffix}" for suffix in ["glb", "json"])
    suit = "design/templates/suits/suit-reference/"
    names.append(suit + "model.json")
    for slot in ["helmet", "chest", "arms", "legs", "boots", "pack"]:
        names.append(suit + slot + ".glb")
    for model in ["acan", "frost", "suit"]:
        names.append(f"docs/verification/library/{model}-fit.webp")
    files = {path: b"" if path.endswith("/.gitkeep") else read(path) for path in names}
    files["README.md"] = """# 小小机甲师 · 建模师交付包

[四页图解手册](design/templates/model-guide.pdf) · [人物与机甲建模规范](docs/model-import.md) · [模板操作说明](design/templates/README.md) · [交付目录表](design/incoming/README.md)

1. 复制 [pilot.blend](design/templates/pilot.blend) 制作人物，或复制 [fitting.blend](design/templates/fitting.blend) 制作机甲。建议使用 Blender 5.0。
2. 保留骨架、部位、挂点和必要的可动层级。用自己作品的名称另存，贴图打包到工程或随附在同一文件夹中。
3. 把完成的作品放入 [design/incoming/](design/incoming/) 对应分类。请只交付新作品及其配套文件，保留原件备份。

此包包含参考模型、空目录和试装图。接入、生成图标、配置能力、测试及打包由开发端完成。
""".encode()
    return files


def archive(name, files):
    target = out / (name + ".zip")
    # Fix entry order and timestamps so the same inputs give the same archive.
    with ZipFile(target, "w") as package:
        for path, payload in sorted(files.items()):
            if Path(path).is_absolute() or ".." in Path(path).parts:
                raise ValueError(path)
            entry = ZipInfo(path)
            entry.external_attr = (0o100755 if path.endswith(".sh") else 0o100644) << 16
            package.writestr(entry, payload, compress_type=ZIP_DEFLATED, compresslevel=6)
    with ZipFile(target) as package:
        for path, payload in files.items():
            if package.read(path) != payload:
                raise ValueError("压缩包回读失败 " + path)
    print(target.relative_to(root), len(files), "files,", target.stat().st_size, "bytes")
    return sha256(target.read_bytes()).hexdigest() + "  " + target.name + "\n"


if __name__ == "__main__":
    version, release = release_files()
    models = model_files()
    templates = template_files()
    checksums = archive("little-mech-" + version, release)
    checksums += archive("mech-models-" + version, models)
    checksums += archive("mech-templates-" + version, templates)
    (out / f"SHA256-{version}.txt").write_text(checksums, encoding="utf-8")
