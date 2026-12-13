"""Audit the arm64 bundle on the build Mac before creating the disk image."""
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys

app = Path(sys.argv[1]).resolve()
contents = app / "Contents"
helpers = contents / "Resources/helpers"
info = plistlib.loads((contents / "Info.plist").read_bytes())
if not info.get("NSMicrophoneUsageDescription"):
    sys.exit("Missing microphone usage description")
subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
rights = subprocess.check_output(["codesign", "-d", "--xml", "--entitlements", "-", app])
if not plistlib.loads(rights).get("com.apple.security.device.audio-input"):
    sys.exit("Missing audio input entitlement")

for binary in [contents / "MacOS" / info["CFBundleExecutable"], *sorted(helpers.iterdir())]:
    if binary.is_symlink() or not binary.is_file():
        sys.exit(f"Unexpected resource: {binary}")
    subprocess.run(["lipo", binary, "-verify_arch", "arm64"], check=True)
    subprocess.run(["codesign", "--verify", "--strict", binary], check=True)
    loads = subprocess.check_output(["otool", "-arch", "arm64", "-l", binary], text=True)
    for version in re.findall(r"^\s*minos ([\d.]+)", loads, re.MULTILINE):
        if tuple(map(int, version.split(".")[:2])) > (15, 0):
            sys.exit(f"{binary.name}: requires macOS {version}")
    lines = subprocess.check_output(["otool", "-arch", "arm64", "-L", binary], text=True)
    for line in lines.splitlines()[1:]:
        dep = line.strip().split(" (compatibility")[0]
        if dep.startswith(("/usr/lib/", "/System/Library/")):
            continue
        if dep == f"@loader_path/{Path(dep).name}" and (binary.parent / Path(dep).name).is_file():
            continue
        sys.exit(f"{binary.name}: unresolved dependency {dep}")

for tool, flag in [("whisper-cli", "--help"), ("ffmpeg", "-version"),
                   ("ffprobe", "-version"), ("deno", "--version"), ("yt-dlp", "--version")]:
    options = ["--ignore-config", "--no-plugin-dirs"] if tool == "yt-dlp" else []
    result = subprocess.run(
        [helpers / tool, *options, flag], timeout=30, capture_output=True,
        env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": os.environ["HOME"]},
    )
    if result.returncode:
        sys.exit(f"{tool} failed ({result.returncode}): {result.stderr.decode(errors='replace')}")
    print(f"{tool} OK")
