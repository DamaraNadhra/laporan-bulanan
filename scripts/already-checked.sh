#!/usr/bin/env bash
# Prints the CI run that was green in the pull request for exactly the files of this commit, or nothing.
# CI on main asks this before it skips the checks. Every doubt, also a failed question to GitHub, prints nothing.
# A run from a fork never counts.
# Needs GH_TOKEN, GITHUB_REPOSITORY, and the commit with its parents (fetch-depth 2).
set -uo pipefail

no() { echo "No earlier check counts: $1" >&2; exit 0; }

[ -n "${GITHUB_REPOSITORY:-}" ] || no "GITHUB_REPOSITORY is not set."
repo="repos/$GITHUB_REPOSITORY"
# The tree is git's fingerprint of every file, the workflows included. Two commits with the same tree hold the same code.
tree=$(git rev-parse --verify "HEAD^{tree}") || no "the commit cannot be read."
merged=$(git rev-parse --verify --quiet "HEAD^2") || no "this is not a merged pull request."

runs=$(gh api "$repo/actions/artifacts?name=checked-$tree&per_page=100" \
  --jq ".artifacts[] | select(.name == \"checked-$tree\" and .expired == false and .workflow_run.head_sha == \"$merged\") | .workflow_run.id") ||
  no "GitHub did not say what was checked."
[ -n "$runs" ] || no "these exact files were not checked in the pull request."

for run in $runs; do
  about=$(gh api "$repo/actions/runs/$run" --jq '[.path, .event, .status, .conclusion, .head_sha, .head_repository.full_name] | join(" ")') || continue
  [ "$about" = ".github/workflows/ci.yml pull_request completed success $merged $GITHUB_REPOSITORY" ] || continue
  jobs=$(gh api "$repo/actions/runs/$run/jobs?per_page=100" --jq '[.jobs[] | select(.conclusion == "success") | .name] | sort | join(" ")') || continue
  [ "$jobs" = "check docker" ] || continue
  echo "Already green in the pull request: https://github.com/$GITHUB_REPOSITORY/actions/runs/$run" >&2
  echo "$run"
  exit 0
done
no "the run in the pull request was not green."
