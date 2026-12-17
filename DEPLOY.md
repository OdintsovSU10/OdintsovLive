# Деплой live.meridianai.ru

> **Внимание (17.12.2026):** с коммита a9b0995 «Подотчёт» и «Оплаты» убраны из Live и редиректят на https://basalt.meridianai.ru (приложение basalt/). Live из main не выкатывать, пока basalt.meridianai.ru не открывается по HTTPS и не применена миграция 050 — см. basalt/ops/README.md.

Инструкция для правильного и безопасного деплоя сайта **live.meridianai.ru**.
Сервер многосайтовый — рядом живут другие сервисы, ломать их нельзя.

> **Это главный источник истины для деплоя репозитория `OdintsovSU10/OdintsovLive`.**
> Не применять к нему FOT-инструкции с `ssh vds`, `/var/www/fot`, PM2 или
> `scripts/deploy-frontend.sh`: они относятся к другому проекту.

> Это отдельный сайт (odintsovlive, SPA + Supabase), **не** приложение Meridian.
> Инфра-файлы портала: репозиторий `odintsovlive-infra/` (рядом с инфрой).

---

## TL;DR

1. После ревью взять чистый локальный checkout утверждённого SHA из актуального `origin/main` (§1.1).
2. Собрать и залить SPA командой с явным production URL (см. §1.2).
3. Убедиться, что в бандле нет старого `odintsovlive.fvds.ru`.
4. Проверить: `curl -I https://live.meridianai.ru` → `200`, залогиниться в браузере.
5. **Сборку на сервере НЕ делать** (1 vCPU / 1.9 ГБ — задушит соседей).

Контейнер перезапускать не нужно — статика читается bind-mount'ом на лету.

---

## Что такое live.meridianai.ru

Это **не** приложение Meridian (FastAPI). Это отдельный сайт **odintsovlive**:
статичный SPA + бэкенд на Supabase. Живёт на сервере **Selectel** за infra-nginx;
домен смотрит прямо на Selectel (реверс-прокси YC убран 05.10.2026).

`ssh selectel` → `root@135.106.162.110` (Ubuntu 24.04, 1 vCPU / 1.9 ГБ).

Карта компонентов:

| Компонент          | Путь на сервере                       | Контейнер / сервис                     |
|--------------------|---------------------------------------|----------------------------------------|
| SPA-статика        | `/opt/sites/odintsovlive/`            | `odintsovlive-web` (`nginx:1.27-alpine`) |
| Compose портала    | `/opt/sites/docker-compose.yml`       | project `odintsovlive`                 |
| Supabase (БД/API)  | `/opt/supabase/`                      | db / auth / rest / kong (`:8000`)      |
| FOT-табели sidecar | `/opt/sites/fot-token-api/`           | `fot-token-api` (node)                 |
| Внешний edge (TLS) | `/opt/infra/nginx/conf.d/live.conf`   | `infra-nginx-nginx-1` (443 + HTTP/3 на UDP 8443) |

Сети Docker: `infra_web` (внешний ingress) + `supabase-network` (бэкенд). Обе `external`.
Инфра-файлы портала: репозиторий `odintsovlive-infra/` (рядом с инфрой).

---

## 1. Частый путь — пере-деплой фронта (90% случаев)

Перед стартом убедись, что SSH alias `selectel` настроен:
`ssh selectel 'echo ok'` должен вернуть `ok`.

### 1.1 Проверка источника и сборка (на локальном Mac, в отдельном checkout SPA)

12 декабря была выложена старая локальная ветка. Статика восстановлена из бэкапа 4 декабря; БД не откатывали (см. [Подотчёт](supabase/ACCOUNTABLE.md)). Совпадение URL, успешный build и HTTP 200 не проверяют версию сайта.

Перед релизом и повторно непосредственно перед §1.2 выполните блок целиком. `RELEASE_SHA` — **полный SHA, утверждённый после ревью и тестов**, а не значение, вычисленное из рабочего HEAD. Новый HEAD на GitHub требует нового ревью; не исправляйте несовпадение через pull/reset в общей папке.

```bash
(
  set -eu
  : "${RELEASE_SHA:?Укажите утверждённый SHA}"
  case "$(git remote get-url origin)" in
    https://github.com/OdintsovSU10/OdintsovLive|https://github.com/OdintsovSU10/OdintsovLive.git|git@github.com:OdintsovSU10/OdintsovLive.git) ;;
    *) echo 'Не тот origin' >&2; exit 1 ;;
  esac
  remote=$(git ls-remote --exit-code origin refs/heads/main)
  test "${remote%%[[:space:]]*}" = "$RELEASE_SHA"
  test "$(git rev-parse HEAD)" = "$RELEASE_SHA"
  test -z "$(git status --porcelain --untracked-files=all)"
  printf 'Проверен release SHA: %s\n' "$RELEASE_SHA"
)
```

Если блок не вывел подтверждение SHA — остановиться. Сохраните SHA и имя резервной копии в записи релиза. Брать production-настройки из проверенного окружения сборки; не переносить старый `dist` или рабочее дерево с другой машины.

```bash
VITE_SUPABASE_URL=https://live.meridianai.ru npm run build  # → dist/
```

`deploy.sh` ожидает, что правильный `supabaseUrl` будет зашит в бандл при билде.
Vite читает в том числе локальный `.env.local`, поэтому для production значение
`VITE_SUPABASE_URL` всегда передаём явно в команде запуска скрипта.

⚠️ **Перед сборкой** проверь, что Supabase URL зашит правильный:
`https://live.meridianai.ru` (раньше был `odintsovlive.fvds.ru`). Задавать через
явную переменную `VITE_SUPABASE_URL`, а не хардкодом. На сервере sub_filter убран —
подмены URL на лету НЕТ.
Supabase при этом **работает локально на сервере** (`/opt/supabase/`) — порталу
нужен только правильный внешний URL в bundle.

### 1.2 Заливка на сервер

```bash
# Обязательный production-вариант:
VITE_SUPABASE_URL=https://live.meridianai.ru \
EXPECTED_SUPABASE_URL=https://live.meridianai.ru \
./deploy.sh

# Параметры deploy.sh по умолчанию:
#   SSH_TARGET=selectel
#   REMOTE_PATH=/opt/sites/odintsovlive
#   DIST_DIR=dist
# опционально:
#   SKIP_BACKUP=1   # без бэкапа на сервере
#   SKIP_VERIFY=1  # без curl-проверок
```

- `index.html` отдаётся с `no-cache` → новая версия подхватывается сразу.
- Ассеты `/assets/*` имеют хеш в имени и immutable-кэш — коллизий нет.
- **Рестарт контейнера не нужен** (bind-mount читается на лету).

После сборки проверить endpoint в бандле:

```bash
rg -q 'https://live\.meridianai\.ru' dist
! rg -q 'odintsovlive\.fvds\.ru' dist
```

### 1.3 Проверка — см. §4.

---

## 2. Редкий путь — infra / nginx / compose / sidecar

Файлы лежат в `odintsovlive-infra/` и bind-mount'ятся в контейнеры **по одному файлу**.

```bash
scp odintsovlive-fot-api.conf selectel:/opt/sites/
scp docker-compose.yml        selectel:/opt/sites/
ssh selectel 'cd /opt/sites && docker compose up -d --force-recreate web'   # или fot-token-api / su10info
```

⚠️ **Single-file bind mount** → после правки файла нужен `--force-recreate`
контейнера. `nginx -s reload` НЕ увидит новый inode (частая причина «правки не применились»).

`nginx`-конфиг (`odintsovlive-fot-api.conf`) проксирует к Supabase kong с `$request_uri`
— не менять на `/auth/v1/` и т.п., иначе теряется хвост пути.

**Сжатие и журнал (12.10.2026):**
- gzip для статики и ответов API включён в `/opt/sites/odintsovlive-web.conf` (блок `server`).
  Правка без пересоздания контейнера: писать в файл на месте (`cat new > file`, inode тот же),
  затем `docker exec odintsovlive-web nginx -t && docker exec odintsovlive-web nginx -s reload`.
- В `/opt/infra/nginx/conf.d/live.conf` у live свой формат журнала `live_diag`: к обычной строке
  добавлены `proto=` (HTTP/1.1 или HTTP/3.0), `up=` (время бэкенда), `conn=`/`conn_req=`
  (соединение и номер запроса в нём), `in=`/`out=` (байты), `rtt=` (мкс, только TCP).
  По ним разбираются зависания на мобильной сети: `docker logs infra-nginx-nginx-1 | grep live.meridianai.ru`.
- Бэкапы обоих файлов лежат рядом: `*.bak-2026-10-12-*`.

**FOT-токен (секрет):**
- НЕ хардкодить в nginx-конфиге. Токен хранится в `/opt/sites/fot-token-api/data/token` (`0600`).
- Ротация — через страницу `https://live.meridianai.ru/fot-admin` (доступ по `profiles.is_admin`).
- Значение токена не выводить в чат, логи, коммиты, скриншоты.

**События сотрудников FOT:** полный порядок включения endpoint, capability
`skud_events` и sidecar-маршрута описан в
`ops/fot-employee-events/README.md`. Изменение затрагивает FOT backend,
`fot-token-api`, nginx-конфиг портала и SPA, поэтому включается именно в таком
порядке.

---

## 3. Полный рантайм (справочно — трогать редко)

| Действие                     | Команда                                                        |
|------------------------------|---------------------------------------------------------------|
| Поднять/пере-поднять Supabase| `ssh selectel 'cd /opt/supabase && docker compose up -d'`     |
| Поднять портал odintsovlive  | `ssh selectel 'cd /opt/sites && docker compose up -d'`        |
| Логи контейнера              | `ssh selectel 'docker logs --tail=100 odintsovlive-web'`      |

**НЕ трогать** (соседи на том же сервере):
- Remnawave-панель: `dash.meridianai.ru`, `sub.meridianai.ru` (`/opt/remnawave`).
- Приложение Meridian: `meridianai.ru` (`/opt/portals/meridian`) — деплоится отдельно.
- infra-nginx `/opt/infra/nginx`, Supabase-данные (`/opt/supabase/volumes/db/data`).

---

## 4. Верификация e2e (публично, без секретов)

```bash
curl -I https://live.meridianai.ru                  # → 200, свежий index.html
curl  https://live.meridianai.ru/auth/v1/health     # → 200
```

Затем в браузере:
- Реальный логин email+пароль (JWT_SECRET прежний → старые сессии живы).
- Данные грузятся (`/rest/v1/...` не отдаёт 502).
- Раздел ФОТ / табели открывается. Проблема с токеном → `/fot-admin` (статус токена).

Соседи не задеты:
```bash
curl -I https://meridianai.ru       # → 200
curl -I https://dash.meridianai.ru  # → 200
```

---

## 5. Безопасность и «не сломать соседей»

- Деплой **portal-scoped**: всегда project `odintsovlive` (`/opt/sites/docker-compose.yml`).
- **Запрещено:** `docker system prune -a`, `docker compose down --volumes`,
  `docker stop $(docker ps -q)`, `rm -rf /opt/sites/*`, `rm -rf /opt/supabase/*`.
- Сборка — только локально; на сервере только заливка статики + `up -d`.
- Секреты (токены, пароли, ANON/SERVICE ключи, presigned URL) не печатать и не коммитить.

---

## 6. Откат

- **Фронт:** вернуть предыдущую статику из бэкапа
  `ssh selectel 'rsync -az --delete /opt/sites/odintsovlive.bak-<ts>/ /opt/sites/odintsovlive/'`.
- **Конфиги nginx:** вернуть `*.bak-<дата>` рядом с файлом (`cat bak > file`), `nginx -t`, `nginx -s reload`.
- **Данные Supabase** не трогаются при деплое фронта — откат касается только статики/конфигов.
