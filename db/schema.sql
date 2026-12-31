-- Furniture Market data model. PostgreSQL 15 or later, with PostGIS.
-- Explained in docs/04-data-model.md. Test with db/test.sql.
-- Money is a whole number of minor units (cents). Times are UTC. BR/FR/NFR numbers refer to docs/02.

BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE DOMAIN currency_code AS text CHECK (VALUE ~ '^[A-Z]{3}$');

-- ---------- Accounts ----------

CREATE TABLE app_user (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             text NOT NULL,
  email_verified_at timestamptz,
  password_hash     text NOT NULL,
  full_name         text NOT NULL,
  phone             text,
  language          text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'fr', 'zh')),  -- for pages and emails
  staff_role        text CHECK (staff_role IN ('support', 'admin')),
  second_factor     bytea,                       -- encrypted secret
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'deleted')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX app_user_email_key ON app_user (lower(email));

-- Email verification and password reset (FR-01). Only a hash of the token is stored.
CREATE TABLE user_token (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES app_user,
  purpose    text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON user_token (user_id);

CREATE TABLE address (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES app_user,
  label        text,
  line1        text NOT NULL,                    -- quarter and landmark, or street
  line2        text,
  city         text NOT NULL,
  region       text,
  postcode     text,
  country      char(2) NOT NULL,
  location     geography(Point, 4326),
  access_notes text,                             -- stairs, lift, parking
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON address (user_id);

CREATE TABLE seller (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                text NOT NULL CHECK (kind IN ('business', 'individual')),
  display_name        text NOT NULL,
  description         text,
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  status_reason       text,
  provider_account_id text UNIQUE,
  payouts_paused_until timestamptz,              -- after a change of payout details
  tax_number          text,
  vat_registered      boolean NOT NULL DEFAULT false,
  offers_pickup       boolean NOT NULL DEFAULT false,
  pickup_place        text,                      -- quarter, landmark and town; shown only after payment (BR-22)
  job_area            geography(MultiPolygon, 4326),  -- where new services start; each service has its own area
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT vat_registered OR tax_number IS NOT NULL),
  CHECK (NOT offers_pickup OR pickup_place IS NOT NULL),
  CHECK (status NOT IN ('rejected', 'suspended') OR status_reason IS NOT NULL)
);

CREATE TABLE seller_member (
  seller_id   uuid NOT NULL REFERENCES seller,
  user_id     uuid NOT NULL REFERENCES app_user,
  role        text NOT NULL CHECK (role IN ('owner', 'staff')),
  permissions text[] NOT NULL DEFAULT '{}' CHECK (permissions <@ ARRAY['orders', 'listings', 'finance']),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (seller_id, user_id)
);
CREATE INDEX ON seller_member (user_id);

CREATE TABLE seller_verification (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id    uuid NOT NULL REFERENCES seller,
  provider_ref text NOT NULL UNIQUE,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'passed', 'failed', 'inconclusive')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON seller_verification (seller_id);

-- ---------- Files ----------

-- Files live in object storage; this is their record. The tables that use a file point to it.
CREATE TABLE file (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by uuid NOT NULL REFERENCES app_user,
  storage_key text NOT NULL UNIQUE,
  mime_type   text NOT NULL,
  byte_size   bigint NOT NULL CHECK (byte_size > 0),
  width_px    int,
  height_px   int,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON file (uploaded_by);

-- ---------- Catalogue ----------

CREATE TABLE category (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id        uuid REFERENCES category,
  name             text NOT NULL,
  slug             text NOT NULL UNIQUE,
  attribute_schema jsonb NOT NULL DEFAULT '{}',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id <> id)
);
CREATE INDEX ON category (parent_id);

CREATE TABLE listing (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id     uuid NOT NULL REFERENCES seller,
  category_id   uuid NOT NULL REFERENCES category,
  type          text NOT NULL CHECK (type IN ('product', 'service')),
  title         text NOT NULL,
  description   text NOT NULL DEFAULT '',
  language      text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'fr', 'zh')),  -- the seller wrote it in this
  status        text NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'in_review', 'active', 'paused', 'archived', 'removed')),
  status_reason text,
  attributes    jsonb NOT NULL DEFAULT '{}',
  search        tsvector GENERATED ALWAYS AS
                (setweight(to_tsvector('simple', title), 'A') || to_tsvector('simple', description)) STORED,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, type),                             -- targets for the composite keys below
  UNIQUE (id, seller_id)
);
CREATE INDEX ON listing (seller_id);
CREATE INDEX ON listing (category_id, status);
CREATE INDEX ON listing USING gin (search);

CREATE TABLE listing_media (
  listing_id uuid NOT NULL REFERENCES listing,
  file_id    uuid NOT NULL REFERENCES file,
  position   int NOT NULL CHECK (position >= 0),
  alt_text   text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, file_id),
  UNIQUE (listing_id, position) DEFERRABLE INITIALLY DEFERRED   -- allows reordering
);
CREATE INDEX ON listing_media (file_id);

-- The fixed "type" column lets the foreign key guarantee that only products have product details.
CREATE TABLE product_detail (
  listing_id     uuid PRIMARY KEY,
  type           text NOT NULL DEFAULT 'product' CHECK (type = 'product'),
  kind           text NOT NULL CHECK (kind IN ('ready_stock', 'made_to_order', 'pre_owned')),
  width_mm       int CHECK (width_mm > 0),
  depth_mm       int CHECK (depth_mm > 0),
  height_mm      int CHECK (height_mm > 0),
  weight_g       int CHECK (weight_g > 0),
  materials      text[] NOT NULL DEFAULT '{}',
  condition      text CHECK (condition IN ('like_new', 'good', 'fair', 'for_repair')),
  needs_assembly boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (listing_id, type) REFERENCES listing (id, type),
  UNIQUE (listing_id, kind),
  CHECK ((kind = 'pre_owned') = (condition IS NOT NULL))
);

CREATE TABLE variant (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id     uuid NOT NULL,
  kind           text NOT NULL,                  -- same as product_detail.kind, kept equal by the foreign key
  sku            text,
  options        jsonb NOT NULL DEFAULT '{}',
  price_minor    bigint NOT NULL CHECK (price_minor > 0),
  currency       currency_code NOT NULL,
  stock_on_hand  int CHECK (stock_on_hand >= 0),
  stock_reserved int NOT NULL DEFAULT 0,
  lead_time_days int CHECK (lead_time_days > 0),
  width_mm       int CHECK (width_mm > 0),       -- size and weight: null = same as product_detail
  depth_mm       int CHECK (depth_mm > 0),
  height_mm      int CHECK (height_mm > 0),
  weight_g       int CHECK (weight_g > 0),
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (listing_id, kind) REFERENCES product_detail (listing_id, kind) ON UPDATE CASCADE,
  UNIQUE (listing_id, options),
  -- FR-12: made to order has a lead time and no stock; everything else has stock
  CHECK ((kind = 'made_to_order') = (stock_on_hand IS NULL)),
  CHECK (kind <> 'made_to_order' OR lead_time_days IS NOT NULL),
  CHECK (kind <> 'pre_owned' OR stock_on_hand <= 1),
  -- NFR-04: never oversold
  CHECK (stock_reserved BETWEEN 0 AND coalesce(stock_on_hand, 0))
);

CREATE TABLE service_detail (
  listing_id   uuid PRIMARY KEY,
  type         text NOT NULL DEFAULT 'service' CHECK (type = 'service'),
  pricing      text NOT NULL CHECK (pricing IN ('fixed', 'quote')),
  price_minor  bigint CHECK (price_minor > 0),
  currency     currency_code,
  duration_min int CHECK (duration_min > 0),
  included     text NOT NULL DEFAULT '',
  area         geography(MultiPolygon, 4326),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (listing_id, type) REFERENCES listing (id, type),
  CHECK (pricing <> 'fixed' OR (price_minor IS NOT NULL AND currency IS NOT NULL AND duration_min IS NOT NULL)),
  CHECK (pricing <> 'quote' OR price_minor IS NULL)
);
CREATE INDEX ON service_detail USING gist (area);

-- FR-15, phase 2. seller_id guarantees that both listings belong to the same seller.
CREATE TABLE listing_addon (
  product_id uuid NOT NULL REFERENCES product_detail,
  service_id uuid NOT NULL REFERENCES service_detail,
  seller_id  uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, service_id),
  FOREIGN KEY (product_id, seller_id) REFERENCES listing (id, seller_id),
  FOREIGN KEY (service_id, seller_id) REFERENCES listing (id, seller_id)
);
CREATE INDEX ON listing_addon (service_id);

CREATE TABLE delivery_zone (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id     uuid NOT NULL REFERENCES seller,
  name          text NOT NULL,
  area          geography(MultiPolygon, 4326) NOT NULL,
  price_minor   bigint NOT NULL CHECK (price_minor >= 0),
  currency      currency_code NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON delivery_zone (seller_id);
CREATE INDEX ON delivery_zone USING gist (area);

-- ---------- Scheduling ----------

CREATE TABLE crew (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id  uuid NOT NULL REFERENCES seller,
  name       text NOT NULL,
  time_zone  text NOT NULL,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, seller_id)
);
CREATE INDEX ON crew (seller_id);

CREATE TABLE service_crew (
  listing_id uuid NOT NULL REFERENCES service_detail,
  crew_id    uuid NOT NULL,
  seller_id  uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, crew_id),
  FOREIGN KEY (listing_id, seller_id) REFERENCES listing (id, seller_id),
  FOREIGN KEY (crew_id, seller_id) REFERENCES crew (id, seller_id)
);
CREATE INDEX ON service_crew (crew_id);

CREATE TABLE working_hours (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id    uuid NOT NULL REFERENCES crew,
  weekday    int NOT NULL CHECK (weekday BETWEEN 1 AND 7),   -- 1 = Monday
  opens      time NOT NULL,                      -- in the crew's time zone
  closes     time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crew_id, weekday, opens),
  CHECK (closes > opens)
);

CREATE TABLE time_off (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id    uuid NOT NULL REFERENCES crew,
  period     tstzrange NOT NULL CHECK (NOT isempty(period)),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON time_off USING gist (crew_id, period);

-- ---------- Cart ----------

CREATE TABLE cart (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL UNIQUE REFERENCES app_user,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A product line has a variant; a service line has a service, a crew and a chosen time.
CREATE TABLE cart_item (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id        uuid NOT NULL REFERENCES cart ON DELETE CASCADE,
  variant_id     uuid REFERENCES variant,
  service_id     uuid,
  crew_id        uuid,
  period         tstzrange,
  address_id     uuid REFERENCES address,        -- where the work is done
  parent_item_id uuid REFERENCES cart_item ON DELETE CASCADE,
  quantity       int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, variant_id),
  FOREIGN KEY (service_id, crew_id) REFERENCES service_crew (listing_id, crew_id),
  CHECK (num_nonnulls(variant_id, service_id) = 1),
  CHECK (service_id IS NULL OR (num_nonnulls(crew_id, period, address_id) = 3 AND quantity = 1)),
  CHECK (variant_id IS NULL OR num_nonnulls(crew_id, period, address_id) = 0)
);
CREATE INDEX ON cart_item (variant_id);
CREATE INDEX ON cart_item (service_id, crew_id);
CREATE INDEX ON cart_item (address_id);
CREATE INDEX ON cart_item (parent_item_id);

-- ---------- Orders ----------

CREATE TABLE orders (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number           text NOT NULL UNIQUE,
  buyer_id         uuid NOT NULL REFERENCES app_user,
  seller_id        uuid NOT NULL REFERENCES seller,
  currency         currency_code NOT NULL,
  handover         text CHECK (handover IN ('delivery', 'pickup')),   -- null if the order has no products
  address_snapshot jsonb,                        -- delivery address or pickup place; the address of work is on the booking
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, seller_id),
  CHECK (handover IS NULL OR address_snapshot IS NOT NULL)
);
CREATE INDEX ON orders (buyer_id, created_at DESC);
CREATE INDEX ON orders (seller_id, created_at DESC);

-- ---------- Quotes (used from phase 2) ----------

CREATE TABLE quote_request (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id           uuid NOT NULL REFERENCES app_user,
  category_id        uuid REFERENCES category,
  title              text NOT NULL,
  description        text NOT NULL,
  measurements       jsonb NOT NULL DEFAULT '{}',
  budget_minor       bigint CHECK (budget_minor > 0),
  currency           currency_code NOT NULL,
  address_snapshot   jsonb NOT NULL,             -- hidden from sellers until a stage is paid (NFR-08)
  public_area        text NOT NULL,              -- what sellers see instead, such as the district
  status             text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'cancelled')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON quote_request (buyer_id);
CREATE INDEX ON quote_request (category_id);

CREATE TABLE quote_request_file (
  quote_request_id uuid NOT NULL REFERENCES quote_request,
  file_id          uuid NOT NULL REFERENCES file,
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quote_request_id, file_id)
);
CREATE INDEX ON quote_request_file (file_id);

-- Which sellers were asked, and who declined. Five places, so at most five sellers (BR-13).
-- A place is reused when the buyer replaces a seller who did not answer.
CREATE TABLE quote_recipient (
  quote_request_id uuid NOT NULL REFERENCES quote_request,
  seller_id        uuid NOT NULL REFERENCES seller,
  place            int NOT NULL CHECK (place BETWEEN 1 AND 5),
  status           text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'answered', 'declined')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quote_request_id, seller_id),
  UNIQUE (quote_request_id, place)
);
CREATE INDEX ON quote_recipient (seller_id);

CREATE TABLE quote (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_request_id uuid NOT NULL,
  seller_id        uuid NOT NULL,
  is_change        boolean NOT NULL DEFAULT false,   -- FR-44: a change to an agreed order
  order_id         uuid,                         -- set on acceptance; for a change, set from the start
  currency         currency_code NOT NULL,
  message          text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'withdrawn', 'expired')),
  valid_until      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (quote_request_id, seller_id) REFERENCES quote_recipient (quote_request_id, seller_id),
  FOREIGN KEY (order_id, seller_id) REFERENCES orders (id, seller_id),
  CHECK (status = 'draft' OR valid_until IS NOT NULL),
  CHECK (CASE WHEN is_change OR status = 'accepted' THEN order_id IS NOT NULL ELSE order_id IS NULL END)
);
CREATE UNIQUE INDEX quote_one_open ON quote (quote_request_id, seller_id) WHERE status IN ('draft', 'sent');
CREATE UNIQUE INDEX quote_one_accepted ON quote (quote_request_id) WHERE status = 'accepted' AND NOT is_change;
CREATE INDEX ON quote (quote_request_id, seller_id);
CREATE INDEX ON quote (seller_id);
CREATE INDEX ON quote (order_id);

CREATE TABLE quote_stage (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id    uuid NOT NULL REFERENCES quote,
  position    int NOT NULL CHECK (position BETWEEN 1 AND 5),   -- BR-14
  title       text NOT NULL,
  description text NOT NULL DEFAULT '',
  net_minor   bigint NOT NULL CHECK (net_minor > 0),
  tax_minor   bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quote_id, position)
);

-- ---------- Checkout and order items ----------

CREATE TABLE checkout (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id    uuid NOT NULL REFERENCES app_user,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'expired')),
  total_minor bigint NOT NULL CHECK (total_minor > 0),
  currency    currency_code NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON checkout (buyer_id);
CREATE INDEX ON checkout (expires_at) WHERE status = 'open';

CREATE TABLE order_item (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       uuid NOT NULL REFERENCES orders,
  checkout_id    uuid REFERENCES checkout,       -- null until a checkout is opened
  parent_item_id uuid,                           -- the product an add-on belongs to
  kind           text NOT NULL CHECK (kind IN ('product', 'service', 'quote_stage', 'delivery')),
  listing_id     uuid REFERENCES listing,
  variant_id     uuid REFERENCES variant,
  quote_stage_id uuid UNIQUE REFERENCES quote_stage,
  snapshot       jsonb NOT NULL,                 -- title, options, terms at purchase (BR-05)
  quantity       int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  net_minor      bigint NOT NULL CHECK (net_minor >= 0),       -- for the whole line, not per unit
  tax_minor      bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  commission_bps int NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000),
  status         text NOT NULL,
  payment_due_at timestamptz,                    -- quote stages: when payment fell due (BR-14)
  fulfilled_at   timestamptz,
  release_due_at timestamptz,
  version        int NOT NULL DEFAULT 1,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, order_id),
  FOREIGN KEY (parent_item_id, order_id) REFERENCES order_item (id, order_id),
  CHECK (status IN ('planned', 'awaiting_payment', 'paid', 'confirmed', 'in_progress', 'fulfilled',
                    'completed', 'disputed', 'cancelled', 'refunded')),
  CHECK (CASE kind
    WHEN 'product'     THEN listing_id IS NOT NULL AND variant_id IS NOT NULL AND quote_stage_id IS NULL
    WHEN 'service'     THEN listing_id IS NOT NULL AND variant_id IS NULL AND quote_stage_id IS NULL
    WHEN 'quote_stage' THEN listing_id IS NULL AND variant_id IS NULL AND quote_stage_id IS NOT NULL
    ELSE num_nonnulls(listing_id, variant_id, quote_stage_id) = 0 END),
  CHECK (kind = 'product' OR quantity = 1),
  CHECK (kind <> 'delivery' OR commission_bps = 0),            -- BR-08
  CHECK (parent_item_id IS NULL OR kind = 'service'),
  CHECK (status <> 'planned' OR (kind = 'quote_stage' AND checkout_id IS NULL)),
  CHECK (status IN ('planned', 'awaiting_payment', 'cancelled') OR checkout_id IS NOT NULL),
  CHECK (status <> 'fulfilled' OR (fulfilled_at IS NOT NULL AND release_due_at IS NOT NULL))
);
CREATE INDEX ON order_item (order_id);
CREATE INDEX ON order_item (checkout_id);
CREATE INDEX ON order_item (parent_item_id, order_id);
CREATE INDEX ON order_item (listing_id);
CREATE INDEX ON order_item (variant_id);
CREATE INDEX ON order_item (release_due_at) WHERE status = 'fulfilled';
CREATE UNIQUE INDEX order_item_one_delivery ON order_item (order_id) WHERE kind = 'delivery';   -- BR-07

-- The state model in docs/02, section 6. A null "from" is a permitted starting status.
CREATE TABLE order_item_transition (
  from_status text,
  to_status   text NOT NULL,
  UNIQUE NULLS NOT DISTINCT (from_status, to_status)
);
INSERT INTO order_item_transition VALUES
  (NULL, 'planned'), (NULL, 'awaiting_payment'),
  ('planned', 'awaiting_payment'), ('planned', 'cancelled'),
  ('awaiting_payment', 'paid'), ('awaiting_payment', 'cancelled'),
  ('paid', 'confirmed'), ('paid', 'cancelled'),
  ('confirmed', 'in_progress'), ('confirmed', 'cancelled'), ('confirmed', 'disputed'),
  ('in_progress', 'fulfilled'), ('in_progress', 'cancelled'), ('in_progress', 'disputed'),
  ('fulfilled', 'completed'), ('fulfilled', 'disputed'),
  ('disputed', 'completed'), ('disputed', 'refunded'),
  ('completed', 'disputed');

CREATE TABLE order_item_event (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_item,
  from_status   text,
  to_status     text NOT NULL,
  actor_id      uuid REFERENCES app_user,        -- null if the system did it
  note          text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON order_item_event (order_item_id, created_at);
CREATE INDEX ON order_item_event (actor_id);

-- Photos of finished work (FR-54).
CREATE TABLE order_item_file (
  order_item_id uuid NOT NULL REFERENCES order_item,
  file_id       uuid NOT NULL REFERENCES file,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_item_id, file_id)
);
CREATE INDEX ON order_item_file (file_id);

CREATE TABLE booking (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id          uuid NOT NULL REFERENCES crew,
  order_item_id    uuid NOT NULL REFERENCES order_item,
  address_snapshot jsonb NOT NULL,               -- where the work is done
  period           tstzrange NOT NULL CHECK (NOT isempty(period) AND NOT lower_inf(period) AND NOT upper_inf(period)),
  status           text NOT NULL CHECK (status IN ('held', 'confirmed', 'done', 'cancelled')),
  held_until       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'held' OR held_until IS NOT NULL),
  -- BR-04, NFR-04: a crew is never in two places at once
  CONSTRAINT booking_no_overlap EXCLUDE USING gist (crew_id WITH =, period WITH &&)
    WHERE (status IN ('held', 'confirmed'))
);
CREATE INDEX ON booking (order_item_id);
CREATE INDEX ON booking (crew_id);

-- ---------- Delivery ----------

CREATE TABLE delivery (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     uuid NOT NULL REFERENCES orders,
  status       text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'dispatched', 'delivered', 'failed')),
  planned      tstzrange,
  delivered_at timestamptz,
  proof_kind   text CHECK (proof_kind IN ('signature', 'code', 'photo')),
  proof_file_id uuid REFERENCES file,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, order_id),
  CHECK (status <> 'delivered' OR (delivered_at IS NOT NULL AND proof_kind IS NOT NULL))
);
CREATE INDEX ON delivery (order_id);
CREATE INDEX ON delivery (proof_file_id);

-- order_id guarantees that a delivery carries only items of its own order.
CREATE TABLE delivery_item (
  delivery_id   uuid NOT NULL,
  order_item_id uuid NOT NULL,
  order_id      uuid NOT NULL,
  quantity      int NOT NULL CHECK (quantity > 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (delivery_id, order_item_id),
  FOREIGN KEY (delivery_id, order_id) REFERENCES delivery (id, order_id),
  FOREIGN KEY (order_item_id, order_id) REFERENCES order_item (id, order_id)
);
CREATE INDEX ON delivery_item (order_item_id);

-- ---------- Money ----------

CREATE TABLE commission_rule (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES category,          -- null = default for all categories
  bps         int NOT NULL CHECK (bps BETWEEN 0 AND 10000),
  valid_from  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (category_id, valid_from)
);

CREATE TABLE payment (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id  uuid NOT NULL REFERENCES checkout,
  method       text NOT NULL CHECK (method IN ('mtn_momo', 'orange_money', 'card')),
  provider_ref text UNIQUE,                      -- null until the provider has answered
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency     currency_code NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'succeeded' OR provider_ref IS NOT NULL)
);
CREATE INDEX ON payment (checkout_id);
CREATE UNIQUE INDEX payment_one_success ON payment (checkout_id) WHERE status = 'succeeded';

CREATE TABLE refund (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id      uuid NOT NULL REFERENCES payment,
  order_item_id   uuid NOT NULL REFERENCES order_item,
  provider_ref    text UNIQUE,
  amount_minor    bigint NOT NULL CHECK (amount_minor > 0),
  reason          text NOT NULL,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON refund (payment_id);
CREATE INDEX ON refund (order_item_id);

CREATE TABLE payout (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id    uuid NOT NULL REFERENCES seller,
  provider_ref text UNIQUE,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency     currency_code NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON payout (seller_id);

CREATE TABLE ledger_account (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL CHECK (kind IN ('provider_clearing', 'buyer_funds_held', 'seller_balance',
                                           'commission_income', 'provider_fees')),
  seller_id  uuid REFERENCES seller,
  currency   currency_code NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (kind, seller_id, currency),
  UNIQUE (id, currency),
  CHECK ((kind = 'seller_balance') = (seller_id IS NOT NULL))
);
CREATE INDEX ON ledger_account (seller_id);

CREATE TABLE ledger_transaction (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL CHECK (kind IN ('payment', 'release', 'refund', 'payout', 'fee', 'correction')),
  source_key text NOT NULL UNIQUE,               -- prevents double posting (NFR-05)
  currency   currency_code NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, currency)
);

-- currency is part of both keys, so one transaction can never mix currencies.
CREATE TABLE ledger_entry (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL,
  account_id     uuid NOT NULL,
  currency       currency_code NOT NULL,
  order_item_id  uuid REFERENCES order_item,
  amount_minor   bigint NOT NULL CHECK (amount_minor <> 0),    -- debit positive, credit negative
  created_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (transaction_id, currency) REFERENCES ledger_transaction (id, currency),
  FOREIGN KEY (account_id, currency) REFERENCES ledger_account (id, currency)
);
CREATE INDEX ON ledger_entry (transaction_id);
CREATE INDEX ON ledger_entry (account_id);
CREATE INDEX ON ledger_entry (order_item_id);

-- ---------- Claims and reviews ----------

CREATE TABLE claim (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id     uuid NOT NULL REFERENCES order_item,
  opened_by         uuid NOT NULL REFERENCES app_user,
  kind              text NOT NULL CHECK (kind IN ('return', 'dispute')),
  reason            text NOT NULL,
  requested_outcome text NOT NULL CHECK (requested_outcome IN ('refund', 'partial_refund', 'replacement', 'repair', 'new_date')),
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'escalated', 'resolved')),
  respond_by        timestamptz NOT NULL,        -- BR-19
  outcome           text CHECK (outcome IN ('refunded', 'partly_refunded', 'put_right', 'rejected')),
  decided_by        uuid REFERENCES app_user,    -- null if buyer and seller agreed
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'resolved') = (outcome IS NOT NULL))
);
CREATE UNIQUE INDEX claim_one_open ON claim (order_item_id) WHERE status <> 'resolved';
CREATE INDEX ON claim (order_item_id);
CREATE INDEX ON claim (opened_by);
CREATE INDEX ON claim (decided_by);

CREATE TABLE claim_evidence (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id   uuid NOT NULL REFERENCES claim,
  author_id  uuid NOT NULL REFERENCES app_user,
  body       text NOT NULL DEFAULT '',
  file_id    uuid REFERENCES file,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (body <> '' OR file_id IS NOT NULL)
);
CREATE INDEX ON claim_evidence (claim_id);
CREATE INDEX ON claim_evidence (author_id);
CREATE INDEX ON claim_evidence (file_id);

CREATE TABLE review (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL UNIQUE REFERENCES order_item,    -- BR-15
  author_id     uuid NOT NULL REFERENCES app_user,
  rating        int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body          text NOT NULL DEFAULT '',
  reply         text,                            -- one reply (FR-71)
  replied_at    timestamptz,
  hidden_at     timestamptz,                     -- moderation
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK ((reply IS NULL) = (replied_at IS NULL))
);
CREATE INDEX ON review (author_id);

-- ---------- Messages ----------

-- One conversation per buyer, seller and subject.
CREATE TABLE conversation (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id         uuid NOT NULL REFERENCES app_user,
  seller_id        uuid NOT NULL REFERENCES seller,
  listing_id       uuid REFERENCES listing,
  order_id         uuid REFERENCES orders,
  quote_request_id uuid REFERENCES quote_request,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (buyer_id, seller_id, listing_id, order_id, quote_request_id),
  CHECK (num_nonnulls(listing_id, order_id, quote_request_id) = 1)
);
CREATE INDEX ON conversation (seller_id);
CREATE INDEX ON conversation (listing_id);
CREATE INDEX ON conversation (order_id);
CREATE INDEX ON conversation (quote_request_id);

CREATE TABLE message (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversation,
  sender_id       uuid NOT NULL REFERENCES app_user,
  body            text NOT NULL DEFAULT '' CHECK (length(body) <= 1000),  -- contact details already hidden (BR-21)
  ready_key       text,                         -- a ready-made message, shown in each reader's language
  file_id         uuid REFERENCES file,         -- one photo; several photos are several messages
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (body <> '' OR file_id IS NOT NULL OR ready_key IS NOT NULL),
  CHECK (body = '' OR ready_key IS NULL)
);
CREATE INDEX ON message (conversation_id, created_at);
CREATE INDEX ON message (sender_id);
CREATE INDEX ON message (file_id);

CREATE TABLE notification (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES app_user,
  kind       text NOT NULL,
  data       jsonb NOT NULL DEFAULT '{}',
  read_at    timestamptz,
  emailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notification (user_id, created_at DESC);

-- ---------- Administration and plumbing ----------

-- A listing, a conversation or a review that a user reported.
CREATE TABLE report (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid REFERENCES listing,
  conversation_id uuid REFERENCES conversation,
  review_id   uuid REFERENCES review,
  reporter_id uuid NOT NULL REFERENCES app_user,
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'upheld', 'dismissed')),
  handled_by  uuid REFERENCES app_user,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, reporter_id),
  UNIQUE (conversation_id, reporter_id),
  UNIQUE (review_id, reporter_id),
  CHECK (num_nonnulls(listing_id, conversation_id, review_id) = 1)
);
CREATE INDEX ON report (reporter_id);
CREATE INDEX ON report (handled_by);

CREATE TABLE audit_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id     uuid NOT NULL REFERENCES app_user,
  action       text NOT NULL,
  subject_type text NOT NULL,
  subject_id   uuid NOT NULL,
  details      jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON audit_log (actor_id);
CREATE INDEX ON audit_log (subject_type, subject_id);

-- Configurable numbers from the business rules, such as the 15-minute hold.
CREATE TABLE setting (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_by uuid REFERENCES app_user,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON setting (updated_by);

CREATE TABLE idempotency_key (
  user_id     uuid NOT NULL REFERENCES app_user,
  key         text NOT NULL,
  request_hash bytea NOT NULL,                   -- the same key with a different request is an error
  response    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

CREATE TABLE webhook_event (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider     text NOT NULL,
  event_id     text NOT NULL,
  payload      jsonb NOT NULL,
  processed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);

CREATE TABLE outbox (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event        text NOT NULL,
  payload      jsonb NOT NULL,
  attempts     int NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON outbox (available_at) WHERE processed_at IS NULL;

-- ---------- Rules that need a trigger ----------

CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.table_name FROM information_schema.columns c
           JOIN information_schema.tables b USING (table_schema, table_name)
           WHERE c.table_schema = current_schema() AND c.column_name = 'updated_at' AND b.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('CREATE TRIGGER touch BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()', t);
  END LOOP;
END $$;

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON ledger_transaction FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON ledger_entry       FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON order_item_event   FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON audit_log          FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- An order item only moves along the arrows of the state model.
CREATE FUNCTION check_item_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_status text := CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = old_status THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM order_item_transition
                 WHERE from_status IS NOT DISTINCT FROM old_status AND to_status = NEW.status) THEN
    RAISE EXCEPTION 'order item cannot go from % to %', coalesce(old_status, '(new)'), NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER transition BEFORE INSERT OR UPDATE OF status ON order_item
  FOR EACH ROW EXECUTE FUNCTION check_item_transition();

-- BR-18: nobody buys from a seller they belong to.
CREATE FUNCTION check_not_own_seller() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM seller_member WHERE seller_id = NEW.seller_id AND user_id = NEW.buyer_id) THEN
    RAISE EXCEPTION 'a seller cannot buy from themselves' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER not_own_seller BEFORE INSERT OR UPDATE OF buyer_id, seller_id ON orders
  FOR EACH ROW EXECUTE FUNCTION check_not_own_seller();

-- Refunds never exceed the payment or the item. Locking the payment makes simultaneous refunds wait.
CREATE FUNCTION check_refund_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid bigint; item bigint;
BEGIN
  IF NEW.status = 'failed' THEN RETURN NEW; END IF;
  SELECT p.amount_minor INTO paid FROM payment p WHERE p.id = NEW.payment_id AND p.status = 'succeeded' FOR UPDATE;
  SELECT i.net_minor + i.tax_minor INTO item
    FROM order_item i JOIN payment p ON p.checkout_id = i.checkout_id
    WHERE i.id = NEW.order_item_id AND p.id = NEW.payment_id;
  IF paid IS NULL OR item IS NULL THEN
    RAISE EXCEPTION 'the payment did not succeed, or did not pay for this item' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.amount_minor + (SELECT coalesce(sum(amount_minor), 0) FROM refund
       WHERE payment_id = NEW.payment_id AND id <> NEW.id AND status <> 'failed') > paid
  OR NEW.amount_minor + (SELECT coalesce(sum(amount_minor), 0) FROM refund
       WHERE order_item_id = NEW.order_item_id AND id <> NEW.id AND status <> 'failed') > item THEN
    RAISE EXCEPTION 'refund is more than was paid' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refund_total BEFORE INSERT OR UPDATE ON refund
  FOR EACH ROW EXECUTE FUNCTION check_refund_total();

-- NFR-05: every ledger transaction has at least two entries and sums to zero. Checked at commit.
CREATE FUNCTION check_ledger_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tx uuid; n int; total numeric;
BEGIN
  IF TG_TABLE_NAME = 'ledger_entry' THEN tx := NEW.transaction_id; ELSE tx := NEW.id; END IF;
  SELECT count(*), coalesce(sum(amount_minor), 0) INTO n, total FROM ledger_entry WHERE transaction_id = tx;
  IF n < 2 OR total <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % has % entries summing to %', tx, n, total USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER balanced AFTER INSERT ON ledger_transaction
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ledger_balance();
CREATE CONSTRAINT TRIGGER balanced AFTER INSERT ON ledger_entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ledger_balance();

COMMIT;
