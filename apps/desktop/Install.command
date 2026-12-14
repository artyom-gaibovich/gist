#!/bin/bash
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
source_app="$(cd "$(dirname "$0")" && pwd)/Gist.app"
dest="$HOME/Applications"
if [[ $(uname -m) != arm64 || $(sw_vers -productVersion | cut -d. -f1) -lt 15 ]]; then
  echo "Нужен Mac с Apple Silicon и macOS 15 или новее." >&2
  exit 1
fi
mkdir -p "$dest"
if [[ -e "$dest/Gist.app" || -L "$dest/Gist.app" ]]; then
  echo "Gist уже установлен. Для обновления закройте приложение и замените его через Finder." >&2
  exit 1
fi
stage=$(mktemp -d "$dest/.gist.XXXXXX")
trap 'rm -rf "$stage"' EXIT
ditto "$source_app" "$stage/Gist.app"
codesign --verify --deep --strict "$stage/Gist.app"
mv -n "$stage/Gist.app" "$dest/Gist.app"
[[ ! -e "$stage/Gist.app" ]]
echo "Готово. Откройте $dest/Gist.app в Finder."
