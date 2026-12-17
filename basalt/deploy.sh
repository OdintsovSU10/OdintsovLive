#!/bin/bash

# Деплой SPA Basalt (basalt.meridianai.ru) на Selectel (статика only).
# Supabase проксируется nginx basalt.meridianai.ru на тот же бэкенд, что и Live — скрипт его не трогает.
# Запускать из чистого checkout утверждённого SHA (DEPLOY.md §1.1). Использование: ./basalt/deploy.sh
# Ключ Supabase берётся из корневого .env (VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY) — в worktree нужен симлинк на него.

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

SSH_TARGET="${SSH_TARGET:-selectel}"
REMOTE_PATH="${REMOTE_PATH:-/opt/sites/basalt}"
DIST_DIR="${DIST_DIR:-dist}"
SITE_URL="${SITE_URL:-https://basalt.meridianai.ru}"
ENV_FILE="${ENV_FILE:-../.env}"
SKIP_BACKUP="${SKIP_BACKUP:-0}"
SKIP_VERIFY="${SKIP_VERIFY:-0}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}=== Деплой basalt.meridianai.ru ===${NC}"
echo ""

if ! ssh -o ConnectTimeout=8 -o BatchMode=yes "$SSH_TARGET" "echo ok" >/dev/null 2>&1; then
  echo -e "${RED}Ошибка: не удалось подключиться к ${SSH_TARGET}${NC}"
  echo -e "${YELLOW}Добавьте Host selectel в ~/.ssh/config или задайте SSH_TARGET${NC}"
  exit 1
fi

# Значение ключа в вывод не попадает
SUPABASE_KEY="${VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY:-}"
if [[ -z "$SUPABASE_KEY" && -f "$ENV_FILE" ]]; then
  SUPABASE_KEY="$(grep -E '^VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d "\"'" || true)"
fi
if [[ -z "$SUPABASE_KEY" ]]; then
  echo -e "${RED}Ошибка: нет VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY (ни в окружении, ни в ${ENV_FILE})${NC}"
  exit 1
fi

echo -e "${GREEN}Сервер:${NC} ${SSH_TARGET} → ${REMOTE_PATH}"
echo ""

echo -e "${GREEN}[1/3] Сборка (локально)...${NC}"
npm run build

if [[ ! -d "$DIST_DIR" ]]; then
  echo -e "${RED}Ошибка: папка ${DIST_DIR} не найдена${NC}"
  exit 1
fi

# Без ключа Supabase сайт открывается, но все запросы к API получают 401
if ! grep -rqF -- "$SUPABASE_KEY" "$DIST_DIR"/assets; then
  echo -e "${RED}Ошибка: в сборке нет ключа Supabase — проверьте VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY в ${ENV_FILE}${NC}"
  exit 1
fi

# В проде Supabase живёт на собственном origin: адреса Live в бандле быть не должно (ни в assets, ни в sw.js)
for forbidden in 'odintsovlive.fvds.ru' 'live.meridianai.ru'; do
  if grep -rqF -- "$forbidden" "$DIST_DIR"; then
    echo -e "${RED}Ошибка: в сборке найден ${forbidden} — в проде должен использоваться origin basalt.meridianai.ru${NC}"
    exit 1
  fi
done

echo -e "${GREEN}[2/3] Заливка статики...${NC}"
if [[ "$SKIP_BACKUP" != "1" ]]; then
  # При первой выкатке каталога на сервере ещё нет — бэкапить нечего
  ssh "$SSH_TARGET" "if [ -d '${REMOTE_PATH}' ]; then cp -a '${REMOTE_PATH}' '${REMOTE_PATH}.bak-$(date +%F-%H%M)'; fi"
  echo -e "${GREEN}Бэкап создан на сервере (если каталог уже был).${NC}"
fi

ssh "$SSH_TARGET" "mkdir -p '${REMOTE_PATH}'"
rsync -az --delete "${DIST_DIR}/" "${SSH_TARGET}:${REMOTE_PATH}/"

echo -e "${GREEN}[3/3] Готово.${NC}"
echo ""

if [[ "$SKIP_VERIFY" != "1" ]]; then
  echo -e "${GREEN}Проверка:${NC}"
  curl -fsSI "${SITE_URL}" | head -1
  curl -fsS "${SITE_URL}/auth/v1/health" >/dev/null && echo "auth health: ok"
fi

echo ""
echo -e "${GREEN}=== Деплой завершён ===${NC}"
echo -e "Сайт: ${SITE_URL}"
