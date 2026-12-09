export ZSH="$HOME/.oh-my-zsh"

ZSH_THEME=""
CASE_SENSITIVE="true"
ENABLE_CORRECTION="false"

plugins=(git)

fpath=("$HOME/.docker/completions" $fpath)
source $ZSH/oh-my-zsh.sh

export EDITOR='nvim'

# -------
# Aliases
# -------
alias l="ls" # List files in current directory
alias ll="ls -al" # List all files in current directory in long list format
alias o="open ." # Open the current directory in Finder
alias venvc='uv venv'
alias venva='source .venv/bin/activate'
alias pkm='cd "$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/obsidian-pkm" && claude'
alias work='cd "$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/obsidian-pkm" && claude --agent work'
alias coach='cd "$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/obsidian-pkm" && claude --agent coach'
 
# ----------------------
# Functions
# ----------------------
function py() {
    uv run "$@"
}

# ----------------------
# Git Aliases
# ----------------------
alias gaa='git add .'
alias gcm='git commit -m'
alias gpsh='git push'

export PYENV_ROOT="$HOME/.pyenv"
[[ -d $PYENV_ROOT/bin ]] && export PATH="$PYENV_ROOT/bin:$PATH"
eval "$(pyenv init -)"

# The following lines have been added by Docker Desktop to enable Docker CLI completions.
# End of Docker CLI completions
export PATH="$HOME/.local/bin:$PATH"

autoload -U +X bashcompinit && bashcompinit
complete -o nospace -C /opt/homebrew/bin/terraform terraform

# Prompt
eval "$(starship init zsh)"
