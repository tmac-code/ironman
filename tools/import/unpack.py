"""Unpack a local artist delivery into an empty scratch directory only."""
import shutil
import stat
import sys
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

root = Path(sys.argv[2]).resolve()
total = 0
with ZipFile(sys.argv[1]) as archive:
    entries = archive.infolist()
    if len(entries) > 2048:
        raise ValueError('ZIP 文件超过 2048 个')
    for info in entries:
        path = PurePosixPath(info.filename.replace('\\', '/'))
        if (not path.parts or path.is_absolute() or '..' in path.parts or ':' in str(path)
                or len(path.parts) > 16 or stat.S_ISLNK(info.external_attr >> 16)):
            raise ValueError('压缩包含有无效路径或链接')
        if info.flag_bits & 1:
            raise ValueError('请先解密压缩包')
        if info.is_dir() or any(piece.startswith('.') or piece == '__MACOSX' for piece in path.parts):
            continue
        total += info.file_size
        if total > 768 * 1024**2:
            raise ValueError('ZIP 展开后超过 768 MiB')
        destination = root.joinpath(*path.parts)
        destination.parent.mkdir(exist_ok=True, parents=True)
        with archive.open(info) as source, destination.open('xb') as output:
            shutil.copyfileobj(source, output, length=1024**2)
