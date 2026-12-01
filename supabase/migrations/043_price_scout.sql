-- PriceScout: цены маркетплейсов (WB, Ozon и др.). Вкладка «Цены» в портале — только админ.
-- Пишет сборщик на домашнем ПК через service_role; портал читает и ставит задачи (ps_jobs).

BEGIN;

-- Товары (сводные карточки)
CREATE TABLE IF NOT EXISTS ps_products (
  id bigserial PRIMARY KEY,
  title text,
  brand text,
  gtin text,
  category text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Предложения на площадках
CREATE TABLE IF NOT EXISTS ps_offers (
  id bigserial PRIMARY KEY,
  marketplace text NOT NULL CHECK (marketplace IN ('wb', 'ozon', 'ymarket', 'megamarket', 'aliexpress')),
  external_id text NOT NULL,
  url text,
  product_id bigint REFERENCES ps_products(id),
  seller text,
  seller_rating numeric(3,2),
  title text,
  brand text,
  gtin text,
  attrs jsonb NOT NULL DEFAULT '{}',
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (marketplace, external_id)
);

-- Снимки цен
CREATE TABLE IF NOT EXISTS ps_price_snapshots (
  id bigserial PRIMARY KEY,
  offer_id bigint NOT NULL REFERENCES ps_offers(id) ON DELETE CASCADE,
  price numeric(12,2),
  price_card numeric(12,2),
  delivery_price numeric(12,2),
  delivery_text text,
  delivery_days int,
  in_stock boolean,
  rating numeric(3,2),
  reviews int,
  captured_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ps_price_snapshots_offer_captured_idx
  ON ps_price_snapshots (offer_id, captured_at DESC);

-- Сопоставление предложений (тот же товар / аналог)
CREATE TABLE IF NOT EXISTS ps_matches (
  id bigserial PRIMARY KEY,
  offer_a bigint NOT NULL REFERENCES ps_offers(id),
  offer_b bigint NOT NULL REFERENCES ps_offers(id),
  kind text NOT NULL CHECK (kind IN ('same', 'analog')),
  confidence numeric(4,3),
  method text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (offer_a, offer_b)
);

-- Слежение за товарами
CREATE TABLE IF NOT EXISTS ps_watches (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  product_id bigint NOT NULL REFERENCES ps_products(id),
  target_price numeric(12,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Очередь задач сборщика
CREATE TABLE IF NOT EXISTS ps_jobs (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('fetch_url', 'search', 'refresh')),
  payload jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  attempts int NOT NULL DEFAULT 0,
  run_after timestamptz NOT NULL DEFAULT now(),
  locked_by text,
  locked_at timestamptz,
  result jsonb,
  error text,
  user_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS ps_jobs_status_run_after_idx ON ps_jobs (status, run_after);

-- Журнал заходов на площадки
CREATE TABLE IF NOT EXISTS ps_fetch_log (
  id bigserial PRIMARY KEY,
  marketplace text,
  url text,
  outcome text NOT NULL CHECK (outcome IN ('ok', 'blocked', 'not_found', 'error')),
  http_status int,
  detail text,
  duration_ms int,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- updated_at у ps_offers (общей функции в репозитории нет)
CREATE OR REPLACE FUNCTION ps_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ps_offers_set_updated_at ON ps_offers;
CREATE TRIGGER ps_offers_set_updated_at
  BEFORE UPDATE ON ps_offers
  FOR EACH ROW EXECUTE FUNCTION ps_set_updated_at();

-- RLS: чтение — только админ
ALTER TABLE ps_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_watches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ps_fetch_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ps_products_admin_select ON ps_products;
CREATE POLICY ps_products_admin_select ON ps_products
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_offers_admin_select ON ps_offers;
CREATE POLICY ps_offers_admin_select ON ps_offers
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_price_snapshots_admin_select ON ps_price_snapshots;
CREATE POLICY ps_price_snapshots_admin_select ON ps_price_snapshots
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_matches_admin_select ON ps_matches;
CREATE POLICY ps_matches_admin_select ON ps_matches
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_fetch_log_admin_select ON ps_fetch_log;
CREATE POLICY ps_fetch_log_admin_select ON ps_fetch_log
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_jobs_admin_select ON ps_jobs;
CREATE POLICY ps_jobs_admin_select ON ps_jobs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_jobs_admin_insert ON ps_jobs;
CREATE POLICY ps_jobs_admin_insert ON ps_jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin)
  );

-- ps_watches: админ видит все, остальное — только свои строки
DROP POLICY IF EXISTS ps_watches_admin_select ON ps_watches;
CREATE POLICY ps_watches_admin_select ON ps_watches
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin));

DROP POLICY IF EXISTS ps_watches_own_select ON ps_watches;
CREATE POLICY ps_watches_own_select ON ps_watches
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS ps_watches_own_insert ON ps_watches;
CREATE POLICY ps_watches_own_insert ON ps_watches
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS ps_watches_own_delete ON ps_watches;
CREATE POLICY ps_watches_own_delete ON ps_watches
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Права: anon ничего, authenticated — точечно, service_role — всё
REVOKE ALL ON ps_products, ps_offers, ps_price_snapshots, ps_matches, ps_watches, ps_jobs, ps_fetch_log
  FROM anon, authenticated;
REVOKE ALL ON SEQUENCE ps_products_id_seq, ps_offers_id_seq, ps_price_snapshots_id_seq, ps_matches_id_seq,
  ps_watches_id_seq, ps_jobs_id_seq, ps_fetch_log_id_seq FROM anon, authenticated;

GRANT SELECT ON ps_products, ps_offers, ps_price_snapshots, ps_matches, ps_watches, ps_jobs, ps_fetch_log
  TO authenticated;
GRANT INSERT (kind, payload) ON ps_jobs TO authenticated;
GRANT INSERT, DELETE ON ps_watches TO authenticated;
GRANT USAGE ON SEQUENCE ps_jobs_id_seq, ps_watches_id_seq TO authenticated;

GRANT ALL ON ps_products, ps_offers, ps_price_snapshots, ps_matches, ps_watches, ps_jobs, ps_fetch_log
  TO service_role;
GRANT USAGE, SELECT ON SEQUENCE ps_products_id_seq, ps_offers_id_seq, ps_price_snapshots_id_seq, ps_matches_id_seq,
  ps_watches_id_seq, ps_jobs_id_seq, ps_fetch_log_id_seq TO service_role;

-- Забрать одну задачу: queued с наступившим run_after или зависшую running старше 10 мин
CREATE OR REPLACE FUNCTION ps_claim_job(p_worker text)
RETURNS SETOF ps_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE ps_jobs
  SET status = 'running',
      locked_by = p_worker,
      locked_at = now(),
      attempts = attempts + 1
  WHERE id = (
    SELECT id FROM ps_jobs
    WHERE (status = 'queued' AND run_after <= now())
       OR (status = 'running' AND locked_at < now() - interval '10 minutes')
    ORDER BY run_after, id
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  RETURNING *;
$$;

REVOKE EXECUTE ON FUNCTION ps_claim_job(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ps_claim_job(text) TO service_role;

COMMIT;
