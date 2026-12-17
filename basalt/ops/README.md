# Basalt (basalt.meridianai.ru) — подотчёт и оплаты

Отдельный SPA, бэкенд — общий Supabase на Selectel (`ssh selectel`). Данные `ac_*`/`pay_*` и bucket
`ac-receipts` отдаются только сессии с 2FA (`aal2`, миграция 050).

## Сервер

| Что | Где |
|---|---|
| Статика | `/opt/sites/basalt/` |
| Контейнер `basalt-web` | `/opt/sites/basalt-stack/` (`docker-compose.yml`, `basalt-web.conf` из этой папки) |
| TLS-edge | `/opt/infra/nginx/conf.d/basalt.conf` ← `infra-nginx-basalt.conf` |
| Сертификат | certbot webroot, `/etc/letsencrypt/live/basalt.meridianai.ru/` в контейнере `infra-nginx-certbot-1` |
| Auth | `/opt/supabase/docker-compose.yml`: `GOTRUE_MFA_ENABLED=true`, `GOTRUE_SESSIONS_INACTIVITY_TIMEOUT=720h` |

DNS: A-запись `nv3` в зоне meridianai.ru (Selectel DNS) → `135.106.162.110`.

## Первый выпуск сертификата

1. В `conf.d/basalt.conf` только HTTP-часть (без блока `#HTTPS-BEGIN…#HTTPS-END`), `nginx -s reload`.
2. `docker exec infra-nginx-certbot-1 certbot certonly --webroot -w /var/www/certbot -d basalt.meridianai.ru`.
3. Залить полный `infra-nginx-basalt.conf`, `nginx -t`, `nginx -s reload`.

## Сессия и 2FA

- Вход: пароль → код TOTP. Первый вход — подключение приложения-аутентификатора по QR.
- Сессия скользящая: пока заходишь хотя бы раз в 30 дней, ни пароль, ни код не спрашиваются.
  30 дней без входа — снова пароль и код.
- Подтверждение кода завершает сессии этого пользователя без 2FA (так устроен GoTrue), в т.ч. на live.meridianai.ru.
- Потерян телефон (кодов восстановления нет) — удалить фактор, при следующем входе подключить заново:
  `docker exec supabase-db psql -U postgres -c "delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<e-mail>');"`
