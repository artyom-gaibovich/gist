"""Stage local arm64 development tools for a self-contained macOS app."""
import os
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parent / "src-tauri" / "helpers"
root.mkdir(exist_ok=True)
whisper = Path(os.environ.get("WHISPER_CLI", Path.home() /
    "Developer/reeltext-tools/whisper.cpp/build/bin/whisper-cli"))
copied = {}


def stage(source):
    target = root / source.name
    if target in copied:
        if copied[target] != source.resolve():
            raise ValueError(f"Conflicting libraries for {target}")
        return
    copied[target] = source.resolve()
    shutil.copyfile(source, target)
    target.chmod(0o755)
    changes = []
    deps = subprocess.check_output(["otool", "-L", source], text=True).splitlines()[1:]
    if source.suffix == ".dylib":
        changes.extend(["-id", f"@loader_path/{target.name}"])
        deps = deps[1:]
    for line in deps:
        dep = line.strip().split(" (compatibility")[0]
        if dep.startswith(("/usr/lib/", "/System/Library/")):
            continue
        if not Path(dep).is_absolute():
            raise ValueError(f"Unresolved dependency {dep} in {source}")
        stage(Path(dep))
        changes.extend(["-change", dep, f"@loader_path/{Path(dep).name}"])
    if changes:
        subprocess.run(["install_name_tool", *changes, target], check=True)
    subprocess.run(["codesign", "--force", "--sign", "-", target], check=True)


stage(whisper)
stage(Path(shutil.which("ffmpeg")))

stage(Path(shutil.which("ffprobe")))
stage(Path(shutil.which("deno")))

# Use the self-contained macOS executable (including Python and EJS).
# Preserve its embedded PyInstaller archive and signature.
downloader = Path(os.environ.get("YT_DLP", shutil.which("yt-dlp") or "yt-dlp"))
subprocess.run(["lipo", downloader, "-verify_arch", "arm64"], check=True)
subprocess.run(["codesign", "--verify", downloader], check=True)
shutil.copyfile(downloader, root / "yt-dlp")
(root / "yt-dlp").chmod(0o755)
