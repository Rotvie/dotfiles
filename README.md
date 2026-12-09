# dotfiles

My macOS machine config. Each file sits in this repo at the same path it takes under `$HOME`.

## Install

```bash
git clone https://github.com/Rotvie/dotfiles.git
cd dotfiles
./config.sh
```

`config.sh`:

1. Installs [Starship](https://starship.rs) and the JetBrains Mono Nerd Font through Homebrew, if missing.
2. Copies every file listed in `DOTFILES` to its path under `$HOME`, creating folders as needed. Existing files are overwritten.
3. Points Claude Code's `~/.claude/settings.json` at the mods, the theme and the status line below.

The script copies, it does not symlink. After editing a file here, run `./config.sh` again.

## What's inside

| Path | What it is |
|---|---|
| `.zshrc` | Oh My Zsh, aliases, pyenv, uv, Starship prompt |
| `.gitconfig` | Git identity, editor, default branch |
| `.config/starship.toml` | Prompt layout |
| `.config/yt-dlp/config` | yt-dlp defaults |
| `.config/mpv/` | mpv player config and subs2srs options |
| `.claude/mods/motto/` | Claude Code mod: a motto above the prompt, with today's gap between planned and done tasks and habits from TickTick |
| `.claude/mods/terminal-cat/` | Claude Code mod: an ASCII cat above the prompt that paces while Claude works, sits when done and naps when idle |
| `.claude/themes/minimal-monochrome.json` | Claude Code theme |
| `.claude/statusline-minimal.sh` | Claude Code status line |
| `macos/mpv-default.sh` | Builds `~/Applications/mpv.app` and makes mpv the default video player |

`macos/` is not copied by `config.sh`. Run `macos/mpv-default.sh` by hand when you want it.

## Adding a dotfile

1. Put the file in this repo at its `$HOME` path.
2. Add that path to `DOTFILES` in `config.sh`.
3. Run `./config.sh`.

## Requirements

macOS with Homebrew. Oh My Zsh, pyenv and uv are expected by `.zshrc` but not installed by the script.

Secrets (`.env`, keys, `.ssh/`, `.aws/`) are ignored by `.gitignore` and never belong here.
