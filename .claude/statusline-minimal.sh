#!/bin/bash
# Minimal status line: model · git branch · context used.
# Colors match ~/.claude/themes/minimal-monochrome.json.

input=$(cat)
model=$(printf '%s' "$input" | jq -r '.model.display_name // "?"')
dir=$(printf '%s' "$input" | jq -r '.workspace.current_dir // .cwd // empty')
pct=$(printf '%s' "$input" | jq -r '.context_window.used_percentage // 0' | cut -d. -f1)

branch=""
if [ -n "$dir" ]; then
  branch=$(git -C "$dir" --no-optional-locks branch --show-current 2>/dev/null)
  # Never print control characters from a branch name.
  branch=$(printf '%s' "$branch" | tr -d '[:cntrl:]')
fi

silver=$'\033[38;2;238;242;247m'
slate=$'\033[38;2;143;180;255m'
dim=$'\033[38;2;122;132;148m'
reset=$'\033[0m'

out="${silver}${model}${reset}"
[ -n "$branch" ] && out="${out} ${dim}·${reset} ${slate}${branch}${reset}"
out="${out} ${dim}·${reset} ${slate}${pct}%${reset}"
printf '%s\n' "$out"
