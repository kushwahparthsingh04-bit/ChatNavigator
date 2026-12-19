"""Build an unsigned, deterministic ZIP and verify the packaged contents."""
import json
import re
import tempfile
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = root / "extension"
manifest = json.loads((src / "manifest.json").read_text(encoding="utf-8"))
version = manifest["version"]
if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,3}", version):
    raise ValueError("Invalid release version")
for filename in ("package.json", "package-lock.json"):
    if json.loads((root / filename).read_text(encoding="utf-8"))["version"] != version:
        raise ValueError(f"Version mismatch in {filename}")
names = {"manifest.json", "icon.svg", "popup.html", "popup.css", "popup.js"}
names.update(manifest["background"]["scripts"])
for group in manifest["content_scripts"]:
    names.update(group["js"])
    names.update(group.get("css", []))
paths = list(src.rglob("*"))
if any(p.is_symlink() for p in [src, root / "LICENSE", *paths]):
    raise ValueError("Release files must not be symbolic links")
files = {p.relative_to(src).as_posix(): p for p in paths if p.is_file()}
if set(files) != names:
    raise ValueError(f"Missing or unexpected paths: {sorted(set(files) ^ names)}")
files["LICENSE"] = root / "LICENSE"
dest = root / "dist" / f"ChatNavigator-{version}.zip"
dest.parent.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
    candidate = Path(temp) / dest.name
    with zipfile.ZipFile(candidate, "w", compression=zipfile.ZIP_STORED) as z:
        for name in sorted(files):
            entry = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, files[name].read_bytes())
    with zipfile.ZipFile(candidate) as z:
        if z.testzip() or z.namelist() != sorted(files):
            raise ValueError("Package verification failed")
        for name, source in files.items():
            if z.read(name) != source.read_bytes():
                raise ValueError(f"Content mismatch in {name}")
    candidate.replace(dest)
print(dest)
