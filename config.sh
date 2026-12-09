#! /bin/bash

set -euo pipefail

DOTFILES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Paths relative to both $DOTFILES_DIR and $HOME. Nested paths are fine.
DOTFILES=(
    .gitconfig
    .zshrc
    .config/starship.toml
    .config/yt-dlp/config
    .config/mpv/mpv.conf
    .config/mpv/script-opts/subs2srs.conf
    .claude/mods/motto/.claude-plugin/plugin.json
    .claude/mods/motto/hooks/hooks.json
    .claude/mods/motto/hooks/register.tsx
    .claude/mods/motto/types/index.d.ts
    .claude/mods/terminal-cat/.claude-plugin/plugin.json
    .claude/mods/terminal-cat/hooks/hooks.json
    .claude/mods/terminal-cat/hooks/register.tsx
    .claude/mods/terminal-cat/hooks/cat.test.tsx
    .claude/mods/terminal-cat/types/index.d.ts
    .claude/themes/minimal-monochrome.json
    .claude/statusline-minimal.sh
)

# Prompt and the font its icons need (.zshrc runs starship).
if command -v brew >/dev/null; then
    brew list starship >/dev/null 2>&1 || brew install starship
    brew list --cask font-jetbrains-mono-nerd-font >/dev/null 2>&1 || brew install --cask font-jetbrains-mono-nerd-font
fi

for dotfile in "${DOTFILES[@]}"; do
    src="$DOTFILES_DIR/$dotfile"
    dst="$HOME/$dotfile"
    mkdir -p "$(dirname "$dst")"
    cp "$src" "$dst"
done

# Claude Code: load the mods in every session, use the theme and the status line.
python3 - <<'PY'
import json, os
path = os.path.expanduser("~/.claude/settings.json")
settings = json.load(open(path)) if os.path.exists(path) else {}
settings.setdefault("env", {})["CLAUDE_CODE_PLUGIN_DIRS"] = "~/.claude/mods/motto:~/.claude/mods/terminal-cat"
settings["theme"] = "custom:minimal-monochrome"
settings["statusLine"] = {"type": "command", "command": "bash ~/.claude/statusline-minimal.sh"}
json.dump(settings, open(path, "w"), indent=2)
PY
