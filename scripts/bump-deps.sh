#!/usr/bin/env bash
# Usage: scripts/bump-deps.sh <dir> <bump|major-bump>
# Bumps the dependencies in <dir>/package.json. Packages the host provides
# (@opencode/*, @opentui/*, solid-js) are never bumped: they must match the
# host OpenCode, not the latest release.
set -euo pipefail

dir="${1:?missing dir}"
mode="${2:?missing mode}"
flags=(--silent --omit=peer)
[ "$mode" = major-bump ] && flags+=(--latest)

cd "$dir"
[ -f package.json ] || exit 0

packages=()
while IFS= read -r name; do
  packages+=("$name")
done < <(jq -r '[(.dependencies // {}), (.devDependencies // {}) | keys[]] | map(select(test("^(@opencode/|@opentui/|solid-js$)") | not)) | .[]' package.json)

[ "${#packages[@]}" -gt 0 ] || exit 0
echo "$dir: bumping dependencies ($mode)"
bun update "${flags[@]}" "${packages[@]}"
