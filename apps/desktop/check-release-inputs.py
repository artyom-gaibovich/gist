"""Match the reviewed redistribution set to the exact build inputs."""
import hashlib
from pathlib import Path
import re
import sys

desktop = Path(__file__).resolve().parent
review = Path(sys.argv[1]).resolve()
helpers = Path(sys.argv[2]) if len(sys.argv) > 2 else desktop / "src-tauri/helpers"
inputs = {
    "THIRD_PARTY_NOTICES.md": review / "THIRD_PARTY_NOTICES.md",
    "bun.lock": desktop / "bun.lock",
    "Cargo.lock": desktop / "src-tauri/Cargo.lock",
}
inputs.update({f"helpers/{file.name}": file for file in helpers.iterdir()})
manifest = {}
for line in (review / "SHA256SUMS").read_text().splitlines():
    entry = re.fullmatch(r"([0-9a-f]{64})  (.+)", line)
    if entry is None or entry[2] in manifest:
        sys.exit(f"Invalid or duplicate review checksum entry: {line}")
    manifest[entry[2]] = entry[1]

if inputs.keys() != manifest.keys():
    difference = sorted(inputs.keys() ^ manifest.keys())
    sys.exit(f"Review manifest must cover exactly these build inputs. Differences: {difference}")
if not inputs["THIRD_PARTY_NOTICES.md"].read_text().strip():
    sys.exit("Third-party notices are empty")
for name, path in inputs.items():
    if path.is_symlink() or not path.is_file():
        sys.exit(f"Expected a regular file: {path}")
    with path.open("rb") as binary:
        digest = hashlib.file_digest(binary, "sha256").hexdigest()
    if digest != manifest[name]:
        sys.exit(f"Review checksum mismatch: {name}")
print(f"Verified {len(inputs)} reviewed inputs")
