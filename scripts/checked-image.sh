#!/usr/bin/env bash
# Fetches the image that CI built and checked for exactly the files of this commit, and gives it the name in $1.
# Fails when there is none; the Deploy workflow then builds it. Needs a docker login to ghcr.io and what already-checked.sh
# needs. CI_RUN is the green run on main that started the deploy: it has the image when the checks ran there.
set -euo pipefail

name=${1:?name for the image}
tree=$(git rev-parse --verify "HEAD^{tree}")
run=$(bash "$(dirname "$0")/already-checked.sh")
run=${run:-${CI_RUN:-}}
[ -n "$run" ] || { echo "No CI run has this image." >&2; exit 1; }

folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
gh run download "$run" --repo "$GITHUB_REPOSITORY" --name "image-$tree" --dir "$folder"
image=$(cat "$folder/image")
# The digest is the fingerprint of the image, so nothing pushed later under the same name can take its place.
[[ $image =~ ^ghcr\.io/${GITHUB_REPOSITORY,,}@sha256:[0-9a-f]{64}$ ]] || { echo "Not an image of this repository: $image" >&2; exit 1; }
docker pull --quiet "$image"
docker tag "$image" "$name"
echo "Using the image from run $run: $image"
