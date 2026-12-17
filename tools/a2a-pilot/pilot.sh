#!/bin/sh
# Keep the verified macOS binary out of the repo and the user's shell profile.
set -eu
umask 077
here=$(cd "$(dirname "$0")" && pwd)
cache="$HOME/Library/Caches/gist-a2a-pilot/2.29.2"
archive_sha=9ea5dc84eaadda11d95339bc623416a240d676ca01b6509e91454eec043b184a
binary_sha=a3666e5161b2a476769424d29e298e97828de2c012703e45296fc405f73b9e75
export PATH="$cache:$HOME/.opencode/bin:$PATH"

check_binary() {
    [ -x "$cache/dagu" ] &&
        [ "$(shasum -a 256 < "$cache/dagu" | cut -d ' ' -f 1)" = "$binary_sha" ]
}

case "${1:-}" in
    begin|deliver|accept)
        exec python3 -B "$here/delivery.py" "$@"
        ;;
    setup)
        if [ "$(uname -sm)" != "Darwin arm64" ]; then
            echo 'This setup requires macOS on Apple Silicon.' >&2
            exit 1
        fi
        if ! check_binary; then
            mkdir -p "$cache"
            work=$(mktemp -d "$cache/.setup.XXXXXXXX")
            trap 'rm -f "$work/archive.tar.gz" "$work/dagu"; rmdir "$work"' EXIT
            if [ "$#" -eq 2 ]; then
                cp "$2" "$work/archive.tar.gz"
            else
                curl -q -fsSL --max-time 120 -o "$work/archive.tar.gz" \
                    https://github.com/dagucloud/dagu/releases/download/v2.29.2/dagu_2.29.2_darwin_arm64.tar.gz
            fi
            (cd "$work" && echo "$archive_sha  archive.tar.gz" | shasum -a 256 -c - &&
                tar -xzf archive.tar.gz dagu)
            mv "$work/dagu" "$cache/dagu"
            check_binary
        fi
        echo "Dagu at $cache/dagu"
        "$cache/dagu" version
        python3 --version
        command -v opencode
        exit 0
        ;;
    plan|task)
        for arg in "$@"; do
            case "$arg" in
                --mock|--live|--live=*)
                    if ! check_binary; then
                        echo 'Run pilot.sh setup first.' >&2
                        exit 1
                    fi
                    ;;
            esac
        done
        ;;
    --mock|--live)
        if ! check_binary; then
            echo 'Run sh tools/a2a-pilot/pilot.sh setup first.' >&2
            exit 1
        fi
        ;;
esac
exec python3 -B "$here/run.py" "$@"
