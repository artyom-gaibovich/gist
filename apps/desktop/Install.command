#!/bin/bash
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
source_app="$(cd "$(dirname "$0")" && pwd)/ReelText.app"
dest="$HOME/Applications"
if [[ $(uname -m) != arm64 || $(sw_vers -productVersion | cut -d. -f1) -lt 15 ]]; then
  echo "Нужен Mac с Apple Silicon и macOS 15 или новее." >&2
  exit 1
fi
mkdir -p "$dest"
if [[ -e "$dest/ReelText.app" || -L "$dest/ReelText.app" ]]; then
  echo "ReelText уже установлен. Для обновления закройте приложение и замените его через Finder." >&2
  exit 1
fi
stage=$(mktemp -d "$dest/.reeltext.XXXXXX")
trap 'rm -rf "$stage"' EXIT
ditto "$source_app" "$stage/ReelText.app"
codesign --verify --deep --strict "$stage/ReelText.app"
mv -n "$stage/ReelText.app" "$dest/ReelText.app"
[[ ! -e "$stage/ReelText.app" ]]
echo "Готово. Откройте $dest/ReelText.app в Finder."
