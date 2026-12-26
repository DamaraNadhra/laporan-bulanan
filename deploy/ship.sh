#!/usr/bin/env bash
# Builds the committed code and deploys it: deploy/ship.sh deploy@<ip>
# GitHub Actions runs this too, with SKIP_BUILD=1 after building the image itself.
set -euo pipefail
cd "$(dirname "$0")/.."

# Without keepalives a dropped connection hangs here forever. The server finishes the release either way.
ssh() { command ssh -o ServerAliveInterval=15 -o ServerAliveCountMax=8 "$@"; }

host=${1:?deploy@<ip>}
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first." >&2; exit 1; }
version=$(git rev-parse --short=12 HEAD)
release="/opt/laporan/releases/$(date -u +%Y%m%d-%H%M%S)-$version"

[ -n "${SKIP_BUILD:-}" ] || docker build --platform linux/amd64 -t "laporan-bulanan:$version" .
echo "Sending the image..."
docker save "laporan-bulanan:$version" | gzip -1 | ssh "$host" docker load
git archive HEAD deploy/laporan docker-compose.prod.yml |
  ssh "$host" "mkdir $release && tar x -C $release && echo $version >$release/VERSION"
ssh "$host" "$release/deploy/laporan release $release"
