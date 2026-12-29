#!/usr/bin/env bash
# Prints true when CI may put its image in the registry, otherwise false.
# GitHub makes a package public when the repository is public at its first image, and it stays public when the repository
# becomes private again. Then every later image, with the code in it, would be open to anyone. So a private repository
# keeps nothing until that package is deleted; the next image then makes a private one.
# Needs GITHUB_REPOSITORY, and PRIVATE: whether the repository is private.
set -uo pipefail

[ "${PRIVATE:-}" = false ] && { echo true; exit 0; }
name=$(printf %s "$GITHUB_REPOSITORY" | tr "[:upper:]" "[:lower:]")
token=$(curl -sS --max-time 20 "https://ghcr.io/token?scope=repository:$name:pull" | jq -r '.token // empty')
code=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $token" "https://ghcr.io/v2/$name/tags/list")
case $code in
  401 | 403 | 404) echo true ;;
  *)
    echo "::warning::The image is not kept: the package of this private repository is public, or GitHub did not say ($code). Delete the package." >&2
    echo false
    ;;
esac
