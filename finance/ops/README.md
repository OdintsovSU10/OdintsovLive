# Kivaro (kivaro.ru) — подотчёт и оплаты

Отдельный SPA, бэкенд — общий Supabase на Selectel (`ssh selectel`). Данные `ac_*`/`pay_*` и bucket
`ac-receipts` отдаются только сессии с 2FA (`aal2`, миграция 050).

## Сервер

| Что | Где |
|---|---|
| Статика | `/opt/sites/kivaro/` |
| Контейнер `kivaro-web` | `/opt/sites/kivaro-stack/` (`docker-compose.yml`, `kivaro-web.conf` из этой папки) |
| TLS-edge | `/opt/infra/nginx/conf.d/kivaro.conf` ← `infra-nginx-kivaro.conf` |
| Сертификат | certbot webroot, `/etc/letsencrypt/live/kivaro.ru/` в контейнере `infra-nginx-certbot-1` |
| Auth | `/opt/supabase/docker-compose.yml`: `GOTRUE_MFA_ENABLED=true`, `GOTRUE_SESSIONS_INACTIVITY_TIMEOUT=720h` |

DNS: A-записи `kivaro.ru` и `www` → `135.106.162.110`, в Cloudflare режим «DNS only» (серое облако).

## Первый выпуск сертификата

1. В `conf.d/kivaro.conf` только HTTP-часть (без блока `#HTTPS-BEGIN…#HTTPS-END`), `nginx -s reload`.
2. `docker exec infra-nginx-certbot-1 certbot certonly --webroot -w /var/www/certbot -d kivaro.ru -d www.kivaro.ru`.
3. Залить полный `infra-nginx-kivaro.conf`, `nginx -t`, `nginx -s reload`.

## Сессия и 2FA

- Вход: пароль → код TOTP. Первый вход — подключение приложения-аутентификатора по QR.
- Сессия скользящая: пока заходишь хотя бы раз в 30 дней, ни пароль, ни код не спрашиваются.
  30 дней без входа — снова пароль и код.
- Подтверждение кода завершает сессии этого пользователя без 2FA (так устроен GoTrue), в т.ч. на live.meridianai.ru.
- Потерян телефон (кодов восстановления нет) — удалить фактор, при следующем входе подключить заново:
  `docker exec supabase-db psql -U postgres -c "delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<e-mail>');"`
