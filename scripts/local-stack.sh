#!/usr/bin/env bash
# Opera a stack local de compose.local.yml. Atua somente no projeto vehicle-tracking-local.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG="$ROOT/.local/stack.conf"

usage() {
  cat <<'EOF'
Uso: scripts/local-stack.sh <comando>

  up              gera a configuração, constrói as imagens, sobe e aguarda a stack
  build           constrói as imagens
  status          mostra os serviços
  smoke           envia telemetria de teste e confere banco, API e tempo real
  admin <email>   concede o papel Administrador a uma conta já registrada
  logs [serviço]  acompanha os logs
  down            para a stack e mantém os dados

Portas e opções ficam em .local/stack.conf (criado no primeiro up).
EOF
}

compose() { docker compose --env-file "$CONFIG" -f "$ROOT/compose.local.yml" "$@"; }

ensure_config() {
  [[ -f "$CONFIG" ]] && return
  if docker volume inspect vehicle-tracking-local_postgres-data >/dev/null 2>&1; then
    echo "O banco local já existe, mas .local/stack.conf não. Restaure o arquivo: a senha do banco está nele." >&2
    exit 1
  fi
  mkdir -p "$ROOT/.local"
  (
    umask 077
    cat > "$CONFIG" <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
APP_PORT=3000
WS_PORT=3001
TELTONIKA_PORT=5027
QUECLINK_PORT=5029
CONCOX_PORT=5030
SPEED_LIMIT_KMH=120
COMMANDS_DISPATCH_ENABLED=false
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
EOF
  )
  echo "Configuração criada em .local/stack.conf"
}

require_config() {
  [[ -f "$CONFIG" ]] || { echo "Stack não configurada. Execute: scripts/local-stack.sh up" >&2; exit 1; }
}

port() { sed -n "s/^$1=//p" "$CONFIG" | tail -n 1; }

command="${1:-help}"
shift || true
case "$command" in
  up)
    ensure_config
    compose build
    compose up --detach --wait --wait-timeout 240 || { compose ps --all; compose logs --tail 40; exit 1; }
    echo "Aplicação: http://localhost:$(port APP_PORT)"
    ;;
  build) ensure_config; compose build "$@" ;;
  status) require_config; compose ps --all ;;
  smoke)
    require_config
    # Portas publicadas no host
    curl --fail --silent --show-error --output /dev/null "http://127.0.0.1:$(port APP_PORT)/login"
    curl --fail --silent --show-error --output /dev/null "http://127.0.0.1:$(port WS_PORT)/health"
    compose exec -T -e SMOKE_ORIGIN="http://localhost:$(port APP_PORT)" app node scripts/smoke-local-stack.cjs
    ;;
  admin)
    require_config
    compose exec -T -e ADMIN_EMAIL="${1:?informe o e-mail da conta}" app node scripts/seed-rbac.js
    ;;
  logs) require_config; compose logs --follow --tail 100 "$@" ;;
  down) require_config; compose down ;;
  help|-h|--help) usage ;;
  *) usage >&2; exit 2 ;;
esac
