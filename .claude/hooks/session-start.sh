#!/bin/bash
set -euo pipefail

cd "${CLAUDE_PROJECT_DIR:-.}"

# graphify lives outside the repo (~/.local), so it never survives a
# fresh container. Reinstalling is cheap; only skip it if already present.
export PATH="$HOME/.local/bin:$PATH"
# [mcp] extra: necessário para o servidor graphify-mcp declarado em .mcp.json.
if ! command -v graphify-mcp >/dev/null 2>&1; then
  uv tool install "graphifyy[mcp]" --quiet
fi
echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$CLAUDE_ENV_FILE"

# graphify-out/ is gitignored and only exists on disk for this container's
# lifetime: full extract if missing, cheap incremental update otherwise.
if [ -f graphify-out/graph.json ]; then
  graphify update . || echo "warning: graphify update failed, graph may be stale" >&2
else
  graphify extract . --code-only || echo "warning: graphify extract failed" >&2
fi

# H-004: segundo mapa, só do network-agents-setup (repo público, só para consulta; o MCP depende dele em conhecimento,
# não em código). Fica FORA deste repositório. Nunca bloqueia a sessão.
REF="$HOME/ref/network-agents-setup"
if [ ! -d "$REF/.git" ]; then
  mkdir -p "$HOME/ref"
  git clone --depth 1 --quiet https://github.com/souzalrns/network-agents-setup "$REF" \
    || echo "aviso: não consegui clonar o network-agents-setup para o segundo mapa" >&2
else
  git -C "$REF" pull --quiet --ff-only || echo "aviso: não consegui atualizar o network-agents-setup" >&2
fi
if [ -d "$REF" ]; then
  (cd "$REF" && graphify update . >/dev/null 2>&1) || echo "aviso: não consegui gerar o mapa do setup" >&2
fi
