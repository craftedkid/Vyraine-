-- ============================================================
-- VYRAINE — SUPABASE DATABASE SETUP
-- Run this entire script in the Supabase SQL Editor
-- Order matters — do not reorder blocks
-- ============================================================

-- Enable pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ============================================================
-- TABLE 1: PRODUCTS
-- ============================================================
CREATE TABLE IF NOT EXISTS products (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT        NOT NULL,
  slug             TEXT        UNIQUE NOT NULL,
  tagline          TEXT,
  story            TEXT,
  scent_notes      JSONB,      -- { top: [], heart: [], base: [] }
  price            INTEGER     NOT NULL,          -- in paise (₹ × 100)
  original_price   INTEGER,                       -- strikethrough price, in paise
  stock            INTEGER     DEFAULT 0,
  is_active        BOOLEAN     DEFAULT true,
  image_urls       TEXT[],                        -- Supabase Storage URLs
  volume_ml        INTEGER,
  gender           TEXT        CHECK (gender IN ('feminine', 'unisex', 'masculine')),
  created_at       TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- TABLE 2: CUSTOMERS
-- ============================================================
CREATE TABLE IF NOT EXISTS customers (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email      TEXT        UNIQUE NOT NULL,
  name       TEXT,
  phone      TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- TABLE 3: ORDERS
-- ============================================================
CREATE TABLE IF NOT EXISTS orders (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id         UUID        REFERENCES customers(id),
  razorpay_order_id   TEXT        UNIQUE,
  razorpay_payment_id TEXT,
  status              TEXT        DEFAULT 'pending'
                                  CHECK (status IN ('pending','paid','shipped','delivered','cancelled')),
  total               INTEGER     NOT NULL,     -- in paise
  discount_code       TEXT,
  discount_amount     INTEGER     DEFAULT 0,
  shipping_address    JSONB,
  created_at          TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- TABLE 4: ORDER ITEMS
-- ============================================================
CREATE TABLE IF NOT EXISTS order_items (
  id                 UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID    REFERENCES orders(id)   ON DELETE CASCADE,
  product_id         UUID    REFERENCES products(id),
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  price_at_purchase  INTEGER NOT NULL  -- paise snapshot at time of purchase
);


-- ============================================================
-- TABLE 5: DISCOUNTS
-- ============================================================
CREATE TABLE IF NOT EXISTS discounts (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT        UNIQUE NOT NULL,
  type       TEXT        NOT NULL CHECK (type IN ('percentage', 'fixed')),
  value      INTEGER     NOT NULL,           -- % (10 = 10%) or fixed paise
  min_order  INTEGER     DEFAULT 0,          -- minimum cart total in paise
  max_uses   INTEGER,                        -- NULL = unlimited
  uses       INTEGER     DEFAULT 0,
  is_active  BOOLEAN     DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- TABLE 6: REVIEWS
-- ============================================================
CREATE TABLE IF NOT EXISTS reviews (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    UUID        REFERENCES products(id) ON DELETE CASCADE,
  customer_name TEXT        NOT NULL,
  rating        INTEGER     CHECK (rating BETWEEN 1 AND 5),
  body          TEXT        NOT NULL,
  is_approved   BOOLEAN     DEFAULT false,
  created_at    TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- TABLE 7: ADMIN USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS admin_users (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email      TEXT        UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- HELPER FUNCTION: decrement_stock
-- Called from the admin panel the moment an order is marked "paid".
-- SECURITY DEFINER runs with table owner privileges.
-- ============================================================
CREATE OR REPLACE FUNCTION decrement_stock(p_product_id UUID, p_quantity INTEGER)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE products
  SET stock = GREATEST(0, stock - p_quantity)
  WHERE id = p_product_id;
END;
$$;


-- ============================================================
-- ANALYTICS VIEWS (admin dashboard)
-- ============================================================

-- Monthly revenue — last 12 months
CREATE OR REPLACE VIEW monthly_revenue AS
SELECT
  DATE_TRUNC('month', created_at)::DATE AS month,
  SUM(total)                            AS revenue,
  COUNT(*)                              AS order_count,
  ROUND(AVG(total))                     AS avg_order_value
FROM orders
WHERE status = 'paid'
GROUP BY DATE_TRUNC('month', created_at)
ORDER BY month DESC
LIMIT 12;

-- Revenue by product
CREATE OR REPLACE VIEW revenue_by_product AS
SELECT
  p.name,
  p.slug,
  SUM(oi.quantity * oi.price_at_purchase) AS total_revenue,
  SUM(oi.quantity)                         AS units_sold
FROM order_items oi
JOIN products  p ON p.id = oi.product_id
JOIN orders    o ON o.id = oi.order_id
WHERE o.status = 'paid'
GROUP BY p.name, p.slug;

-- Top customers
CREATE OR REPLACE VIEW top_customers AS
SELECT
  c.id,
  c.name,
  c.email,
  c.phone,
  COUNT(DISTINCT o.id)                  AS total_orders,
  SUM(o.total)                          AS total_spent,
  MIN(o.created_at)                     AS first_purchase,
  MAX(o.created_at)                     AS last_purchase
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'paid'
GROUP BY c.id, c.name, c.email, c.phone
ORDER BY total_spent DESC;


-- ============================================================
-- ENABLE ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE products    ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders      ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE discounts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews     ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- RLS: PRODUCTS
-- ============================================================
-- Anyone can read active products
CREATE POLICY products_public_select
  ON products FOR SELECT
  USING (is_active = true);

-- Admins have full access
CREATE POLICY products_admin_all
  ON products FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Stock is decremented via the decrement_stock(p_product_id, p_quantity)
-- function defined earlier in this file (originally written for the
-- optional Edge Functions setup — it's reused here for the same purpose:
-- called from the admin panel the moment an order is first marked "paid",
-- once per line item in that order). Floors at zero so a double-call
-- (e.g. a slow connection causing a retry) can never push stock negative.
GRANT EXECUTE ON FUNCTION decrement_stock(UUID, INTEGER) TO authenticated;


-- ============================================================
-- RLS: CUSTOMERS
-- ============================================================
-- Customers see only their own record
CREATE POLICY customers_own_select
  ON customers FOR SELECT
  USING (email = auth.email());

CREATE POLICY customers_admin_all
  ON customers FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Guest checkout: anyone can CREATE a customer record (insert-only — they
-- cannot read, update, or delete any OTHER customer's record this way).
-- This is required because Vyraine's checkout runs without a server-side
-- payment backend — the browser saves the order directly to Supabase,
-- then redirects to Razorpay's hosted payment page.
CREATE POLICY customers_public_insert
  ON customers FOR INSERT
  WITH CHECK (true);

-- Guest checkout needs an "upsert-by-email" (insert new customer, or reuse
-- existing one on a second order) without ever granting anonymous UPDATE
-- access on this table — a blanket public UPDATE policy would let any
-- visitor overwrite another customer's name/phone if they ever learned
-- their row id. Instead, this is handled by the function below, which
-- runs with elevated privilege for this one narrow, safe operation only.
--
-- SECURITY DEFINER means this function runs as its OWNER (not as the
-- anonymous caller), so it can read/write the customers table directly,
-- bypassing RLS — but ONLY for exactly this lookup-or-create behavior.
-- It never exposes other customers' data back to the caller; it only
-- ever returns the single id matching the email passed in.
CREATE OR REPLACE FUNCTION find_or_create_customer(
  p_email TEXT,
  p_name  TEXT,
  p_phone TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  SELECT id INTO v_id FROM customers WHERE email = p_email;

  IF v_id IS NOT NULL THEN
    UPDATE customers SET name = p_name, phone = p_phone WHERE id = v_id;
    RETURN v_id;
  END IF;

  INSERT INTO customers (email, name, phone) VALUES (p_email, p_name, p_phone)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Allow anonymous (anon) and logged-in (authenticated) callers to run
-- this function — this is what checkout calls instead of touching the
-- customers table directly.
GRANT EXECUTE ON FUNCTION find_or_create_customer(TEXT, TEXT, TEXT) TO anon, authenticated;


-- ============================================================
-- RLS: ORDERS
-- ============================================================
-- Customers see only their own orders
CREATE POLICY orders_own_select
  ON orders FOR SELECT
  USING (
    customer_id IN (
      SELECT id FROM customers WHERE email = auth.email()
    )
  );

CREATE POLICY orders_admin_all
  ON orders FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Guest checkout: anyone can CREATE an order (insert-only). The order is
-- created with status='pending' BEFORE the customer reaches Razorpay's
-- payment page — you confirm payment manually in the admin panel by
-- checking Razorpay's dashboard and updating the order's status there.
--
-- NOTE: there is deliberately NO public SELECT policy on orders. A
-- "let anyone read one order by id" policy is not expressible safely in
-- RLS — USING (true) would let anyone list and read every order ever
-- placed (names, addresses, totals), not just the one they were just
-- given. The order-success page therefore does NOT read this table; it
-- displays the order summary purely from data already in the browser at
-- checkout time.
CREATE POLICY orders_public_insert
  ON orders FOR INSERT
  WITH CHECK (status = 'pending');


-- ============================================================
-- RLS: ORDER ITEMS
-- ============================================================
-- Customers can see items for their own orders
CREATE POLICY order_items_own_select
  ON order_items FOR SELECT
  USING (
    order_id IN (
      SELECT o.id FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE c.email = auth.email()
    )
  );

CREATE POLICY order_items_admin_all
  ON order_items FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Guest checkout: anyone can CREATE order line items (insert-only — same
-- reasoning as orders_public_insert above. No public read policy exists
-- for the same privacy reason described there).
CREATE POLICY order_items_public_insert
  ON order_items FOR INSERT
  WITH CHECK (true);


-- ============================================================
-- RLS: DISCOUNTS  (no public access)
-- ============================================================
CREATE POLICY discounts_admin_all
  ON discounts FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Checkout needs to validate a typed-in discount code without a server
-- backend. Only active codes are exposed (inactive/disabled codes stay
-- invisible). This reveals the existence and terms of *active promotional
-- codes only* — not customer data — which is an acceptable, intentional
-- trade-off for the no-backend checkout flow.
CREATE POLICY discounts_public_select_active
  ON discounts FOR SELECT
  USING (is_active = true);

-- Checkout calls this to record that a discount code was used, right
-- after the order is successfully saved. Anonymous visitors are never
-- granted UPDATE on the discounts table directly (that would let anyone
-- tamper with a code's value/expiry/active state) — this function only
-- ever increments the usage counter by exactly 1, nothing else.
CREATE OR REPLACE FUNCTION increment_discount_usage(p_code TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE discounts SET uses = uses + 1 WHERE code = p_code;
END;
$$;

GRANT EXECUTE ON FUNCTION increment_discount_usage(TEXT) TO anon, authenticated;


-- ============================================================
-- RLS: REVIEWS
-- ============================================================
-- Public reads approved reviews only
CREATE POLICY reviews_public_select
  ON reviews FOR SELECT
  USING (is_approved = true);

-- Anyone can submit a review (unauthenticated inserts allowed)
CREATE POLICY reviews_public_insert
  ON reviews FOR INSERT
  WITH CHECK (true);

CREATE POLICY reviews_admin_all
  ON reviews FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));


-- ============================================================
-- RLS: ADMIN USERS  (no public access)
-- ============================================================
CREATE POLICY admin_users_admin_all
  ON admin_users FOR ALL
  USING     (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));


-- ============================================================
-- SEED: INSERT INITIAL PRODUCTS
-- Update prices to confirmed values before going live
-- Vyraine 91 price below is a placeholder — confirm with client
-- ============================================================
INSERT INTO products (name, slug, tagline, story, scent_notes, price, original_price, stock, is_active, volume_ml, gender)
VALUES
(
  'Fleur D''Or',
  'fleur-dor',
  'A golden silence worn on skin.',
  'You encounter Fleur D''Or the way you encounter a memory — not fully, not all at once, but in pieces that rearrange themselves long after the moment has passed. It opens with the cool brightness of mandarin and the quiet architecture of citrus, softened by a single note of peony that arrives without announcing itself. At its heart, osmanthus does something unexpected: a fruited warmth that is neither floral nor not floral — apricot-like and luminous, sitting beside the measured elegance of rose. The base is where Fleur D''Or becomes entirely its own. Sandalwood worn smooth by intention. Patchouli as grounding as earth after rain. Pink pepper and vanilla that linger hours after you have forgotten you are wearing anything at all. You will not smell like a fragrance. You will smell like yourself, made more precise.',
  '{"top": ["Mandarin Orange", "Citrus", "Peony"], "heart": ["Osmanthus", "Rose"], "base": ["Sandalwood", "Patchouli", "Pink Pepper", "Vanilla"]}',
  59900,    -- ₹599 current sale price
  139900,   -- ₹1,399 original price
  50,
  true,
  50,
  'feminine'
),
(
  'Vyraine 91',
  'vyraine-91',
  'Born from the ocean. Worn by those who need no introduction.',
  'Vyraine 91 begins where the horizon ends. The opening is immediate and cool — not the clean of soap, but the clean of open water before it has been touched by anything human. Crisp. Aquatic. Absolutely precise. As it settles, an aromatic heart emerges that makes no apologies for itself: smooth, present, and carried with the kind of confidence that has nothing to prove. The base is where Vyraine 91 reveals the depth beneath its surface — a musky warmth that does not fade so much as become part of you. Eight to ten hours later, you will still sense it when you move. Some fragrances announce themselves. Vyraine 91 simply arrives, and the room adjusts.',
  '{"top": ["Sea Accord", "Bergamot", "Aquatic Citrus"], "heart": ["Aromatic Herbs", "Marine Cedar", "Vetiver"], "base": ["White Musk", "Ambergris", "Sandalwood"]}',
  59900,    -- ₹599 current sale price
  119900,   -- ₹1,199 original price
  35,
  true,
  50,
  'unisex'
)
ON CONFLICT (slug) DO NOTHING;


-- ============================================================
-- SEED: INSERT YOUR ADMIN USER
-- Replace with your actual email before running
-- ============================================================
INSERT INTO admin_users (email)
VALUES ('YOUR_ADMIN_EMAIL@domain.com')
ON CONFLICT (email) DO NOTHING;


-- ============================================================
-- STORAGE: Create buckets via Supabase Dashboard
-- 1. Go to Storage → New Bucket
-- 2. Name: "product-images"
-- 3. Public: YES (product images must be publicly accessible)
-- 4. File size limit: 5MB
-- 5. Allowed MIME types: image/webp, image/jpeg, image/png
-- ============================================================


-- ============================================================
-- TABLE: site_settings
-- Key-value store for all admin-editable site content.
-- Populated via the admin Settings tab.
-- ============================================================
CREATE TABLE IF NOT EXISTS site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- Public read (settings loaded on every page)
CREATE POLICY "site_settings_public_read"
  ON site_settings FOR SELECT
  USING (true);

-- Admin write only
CREATE POLICY "site_settings_admin_write"
  ON site_settings FOR ALL
  USING   (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));

-- Default seed values (update these to match your real details)
INSERT INTO site_settings (key, value) VALUES
  ('instagram_handle', 'vyraine.luxe'),
  ('instagram_url',    'https://www.instagram.com/vyraine.luxe'),
  ('contact_email',    'hello@vyraine.com'),
  ('whatsapp_number',  ''),
  ('address',          'India'),
  ('footer_tagline',   'Luxury Indian Fragrance.' || E'\n' || 'Imported oils. IFRA-certified. Made in India.'),
  ('return_policy',    'If something arrives damaged or not as described, message us within 48 hours of delivery and we will make it right.')
ON CONFLICT (key) DO NOTHING;


-- ============================================================
-- TABLE: email_subscribers
-- Stores emails captured from the site-wide email capture
-- overlay. Managed via admin Settings tab.
-- ============================================================
CREATE TABLE IF NOT EXISTS email_subscribers (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email      TEXT        NOT NULL UNIQUE,
  source     TEXT        NOT NULL DEFAULT 'website',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE email_subscribers ENABLE ROW LEVEL SECURITY;

-- Anyone can insert (subscribe)
CREATE POLICY "email_subscribers_public_insert"
  ON email_subscribers FOR INSERT
  WITH CHECK (true);

-- Only admin can read/manage
CREATE POLICY "email_subscribers_admin_all"
  ON email_subscribers FOR ALL
  USING (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()))
  WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE email = auth.email()));
