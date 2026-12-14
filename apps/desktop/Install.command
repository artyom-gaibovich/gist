#!/bin/bash
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
source_app="$(cd "$(dirname "$0")" && pwd)/Gist.app"
dest="$HOME/Applications"
if [[ $(uname -m) != arm64 || $(sw_vers -productVersion | cut -d. -f1) -lt 15 ]]; then
  echo "This app requires an Apple Silicon Mac with macOS 15 or later." >&2
  exit 1
fi
mkdir -p "$dest"
if [[ -e "$dest/Gist.app" || -L "$dest/Gist.app" ]]; then
  echo "Gist is already installed. Quit the app and replace it in Finder to upgrade." >&2
  exit 1
fi
stage=$(mktemp -d "$dest/.gist.XXXXXX")
trap 'rm -rf "$stage"' EXIT
ditto "$source_app" "$stage/Gist.app"
codesign --verify --deep --strict "$stage/Gist.app"
mv -n "$stage/Gist.app" "$dest/Gist.app"
[[ ! -e "$stage/Gist.app" ]]
echo "Done. Open $dest/Gist.app in Finder."
