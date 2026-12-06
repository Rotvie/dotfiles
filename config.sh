#! /bin/bash

set -euo pipefail

DOTFILES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Paths relative to both $DOTFILES_DIR and $HOME. Nested paths are fine.
DOTFILES=(
    .gitconfig
    .zshrc
    .config/yt-dlp/config
    .config/mpv/mpv.conf
    .config/mpv/script-opts/subs2srs.conf
    .claude/mods/motto/.claude-plugin/plugin.json
    .claude/mods/motto/hooks/hooks.json
    .claude/mods/motto/hooks/register.tsx
    .claude/mods/motto/types/index.d.ts
)

for dotfile in "${DOTFILES[@]}"; do
    src="$DOTFILES_DIR/$dotfile"
    dst="$HOME/$dotfile"
    mkdir -p "$(dirname "$dst")"
    cp "$src" "$dst"
done

# Load the motto mod in every Claude Code session.
python3 - <<'PY'
import json, os
path = os.path.expanduser("~/.claude/settings.json")
settings = json.load(open(path)) if os.path.exists(path) else {}
settings.setdefault("env", {})["CLAUDE_CODE_PLUGIN_DIRS"] = "~/.claude/mods/motto"
json.dump(settings, open(path, "w"), indent=2)
PY
