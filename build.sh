#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

# Usage: ./build.sh [bump|major-bump|validate|publish [patch|minor|major]]
#   bump        pull, bump deps within their package.json ranges, then build
#   major-bump  pull, bump deps to latest (may be breaking), then build
#   validate    run the release pre-checks (branch, remote sync, bun run verify) in each
#               configured plugin that has scripts/release.sh, so publish does not stall
#   publish     commit and push each configured plugin with changes, then run its
#               scripts/release.sh <level> (if it has one), which pushes main and the tag;
#               the level defaults to patch
# The 2-day minimumReleaseAge in each bunfig.toml applies to every bump, and
# host-provided packages (@opencode/*, @opentui/*, solid-js) are never bumped.
mode="${1:-}"
bump_flags=""  # set for bump modes
case "$mode" in
  "") ;;
  bump) bump_flags=1 ;;
  major-bump) bump_flags=1 ;;
  validate | publish) ;;
  *) echo "unknown argument: $mode (expected bump, major-bump, validate or publish)" >&2; exit 1 ;;
esac
level="${2:-patch}"
case "$level" in
  patch | minor | major) ;;
  *) echo "unknown release level: $level (expected patch, minor or major)" >&2; exit 1 ;;
esac
export bump_flags mode

bump_script="$PWD/scripts/bump-deps.sh"
export bump_script

if [ "$mode" = validate ]; then
  failed=()
  for dir in configured-plugins/*/; do
    name="$(basename "$dir")"
    [ -x "$dir/scripts/release.sh" ] || { echo "$name: no release script, skipping"; continue; }
    echo "$name: validating"
    if (
      cd "$dir"
      [ "$(git branch --show-current)" = "main" ] || { echo "not on main" >&2; exit 1; }
      git fetch --quiet origin main --tags
      git merge-base --is-ancestor origin/main HEAD || { echo "behind origin/main, pull first" >&2; exit 1; }
      bun run verify
    ); then
      echo "$name: ok"
    else
      echo "$name: FAILED" >&2
      failed+=("$name")
    fi
  done
  if [ "${#failed[@]}" -gt 0 ]; then
    echo "validation failed for: ${failed[*]}" >&2
    exit 1
  fi
  echo "all plugins validated"
  exit 0
fi

if [ "$mode" = publish ]; then
  today="$(date +%Y-%m-%d)"
  for dir in configured-plugins/*/; do
    (
      cd "$dir"
      [ "$(git branch --show-current)" = "main" ] || { echo "${dir%/}: not on main, skipping"; exit 0; }
      git add -u
      if git diff --cached --quiet; then
        echo "${dir%/}: nothing to commit, skipping"
        exit 0
      fi
      git commit -S -m "chore(deps): Bump $today"
      git push origin main
      if [ -x scripts/release.sh ]; then ./scripts/release.sh "$level"; fi
    )
  done
  exit 0
fi

if [ -n "$bump_flags" ]; then
  git pull --ff-only
fi

git submodule sync --recursive
git submodule update --init --recursive

if [ -n "$bump_flags" ]; then
  "$bump_script" . "$mode"
  for dir in plugins/*/; do
    "$bump_script" "${dir%/}" "$mode"
  done
fi

git submodule foreach --quiet '
  branch=$(git config -f "$toplevel/.gitmodules" "submodule.$name.branch" || echo main)
  git fetch --quiet origin "$branch" || { echo "$sm_path: no origin/$branch, skipping"; exit 0; }
  if [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$branch")" ]; then
    git checkout --quiet -B "$branch" "origin/$branch"
    git branch --quiet --set-upstream-to="origin/$branch" "$branch"
    echo "$sm_path: on $branch"
  else
    echo "$sm_path: pinned at $(git rev-parse --short HEAD) (differs from origin/$branch), leaving detached"
  fi

  [ -f package.json ] || exit 0
  if [ -n "$bump_flags" ]; then
    "$bump_script" . "$mode"
  fi
  has_build=$(jq -e ".scripts.build" package.json >/dev/null && echo 1 || true)
  has_deps=$(jq -e "(.dependencies // {}) | length > 0" package.json >/dev/null && echo 1 || true)
  if [ -n "$has_build" ] || [ -n "$has_deps" ]; then
    echo "$sm_path: installing dependencies"
    bun_flags="--silent --omit=peer"
    [ -n "$has_build" ] || bun_flags="$bun_flags --production"
    if [ -f bun.lock ]; then bun install --frozen-lockfile $bun_flags; else bun install $bun_flags; fi
  fi
  if [ -n "$has_build" ]; then
    echo "$sm_path: building"
    bun run --silent build
  fi
  if [ -x scripts/install-skills.sh ]; then
    ./scripts/install-skills.sh || echo "$sm_path: some skills were not linked"
  fi
'
