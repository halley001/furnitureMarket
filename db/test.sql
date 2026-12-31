-- Checks that db/schema.sql enforces its rules. Changes nothing: everything is rolled back.
--   createdb fm_test && psql -v ON_ERROR_STOP=1 -d fm_test -f db/schema.sql -f db/test.sql
BEGIN;

-- Runs a statement that must be refused with the given error code.
CREATE FUNCTION pg_temp.refuse(what text, code text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    SET CONSTRAINTS ALL IMMEDIATE;
  EXCEPTION WHEN OTHERS THEN
    SET CONSTRAINTS ALL DEFERRED;
    IF SQLSTATE <> code THEN RAISE EXCEPTION 'FAIL %: expected %, got % (%)', what, code, SQLSTATE, SQLERRM; END IF;
    RAISE NOTICE 'ok   %', what;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: was accepted', what;
END $$;
-- 23514 check, 23505 unique, 23503 foreign key, 23P01 overlap, 23001 append-only

INSERT INTO app_user (id, email, password_hash, full_name) VALUES
  ('00000000-0000-0000-0000-0000000000b1', 'buyer@example.com', 'x', 'Buyer'),
  ('00000000-0000-0000-0000-0000000000c1', 'carpenter@example.com', 'x', 'Carpenter');
INSERT INTO seller (id, kind, display_name, status)
  SELECT ('00000000-0000-0000-0000-00000000005' || n)::uuid, 'individual', 'Seller ' || n, 'approved' FROM generate_series(1, 6) n;
INSERT INTO seller_member (seller_id, user_id, role) VALUES
  ('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-0000000000c1', 'owner');
INSERT INTO category (id, name, slug) VALUES ('00000000-0000-0000-0000-0000000000a1', 'Beds', 'beds');
INSERT INTO listing (id, seller_id, category_id, type, title) VALUES
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-0000000000a1', 'product', 'Bed'),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-0000000000a1', 'service', 'Assembly'),
  ('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-0000000000a1', 'product', 'Custom bed');
INSERT INTO product_detail (listing_id, kind) VALUES
  ('00000000-0000-0000-0000-000000000011', 'ready_stock'), ('00000000-0000-0000-0000-000000000013', 'made_to_order');
INSERT INTO service_detail (listing_id, pricing, price_minor, currency, duration_min) VALUES
  ('00000000-0000-0000-0000-000000000012', 'fixed', 5000, 'XAF', 120);
INSERT INTO variant (id, listing_id, kind, price_minor, currency, stock_on_hand) VALUES
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000011', 'ready_stock', 100000, 'XAF', 1);
INSERT INTO variant (id, listing_id, kind, price_minor, currency, lead_time_days) VALUES
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000013', 'made_to_order', 100000, 'XAF', 30);
INSERT INTO crew (id, seller_id, name, time_zone) VALUES
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000051', 'Team A', 'UTC'),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000052', 'Other seller', 'UTC');

-- Accounts and catalogue
SELECT pg_temp.refuse('same email in capitals', '23505',
  $$INSERT INTO app_user (email, password_hash, full_name) VALUES ('BUYER@example.com', 'x', 'x')$$);
SELECT pg_temp.refuse('product details on a service', '23503',
  $$INSERT INTO product_detail (listing_id, kind) VALUES ('00000000-0000-0000-0000-000000000012', 'ready_stock')$$);
SELECT pg_temp.refuse('pre-owned without a condition', '23514',
  $$UPDATE product_detail SET kind = 'pre_owned' WHERE listing_id = '00000000-0000-0000-0000-000000000011'$$);
SELECT pg_temp.refuse('made to order with stock', '23514',
  $$UPDATE variant SET stock_on_hand = 3 WHERE id = '00000000-0000-0000-0000-000000000022'$$);
SELECT pg_temp.refuse('reserving stock that does not exist', '23514',
  $$UPDATE variant SET stock_reserved = 1 WHERE id = '00000000-0000-0000-0000-000000000022'$$);
UPDATE variant SET stock_reserved = 1 WHERE id = '00000000-0000-0000-0000-000000000021';
SELECT pg_temp.refuse('overselling (NFR-04)', '23514',
  $$UPDATE variant SET stock_reserved = stock_reserved + 1 WHERE id = '00000000-0000-0000-0000-000000000021'$$);
SELECT pg_temp.refuse('fixed-price service without a price', '23514',
  $$UPDATE service_detail SET price_minor = NULL$$);
SELECT pg_temp.refuse('another seller''s crew on a service', '23503',
  $$INSERT INTO service_crew VALUES ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000051')$$);
INSERT INTO service_crew VALUES ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000051');

-- Orders
SELECT pg_temp.refuse('buying from yourself (BR-18)', '23514',
  $$INSERT INTO orders (number, buyer_id, seller_id, currency) VALUES ('X', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000051', 'XAF')$$);
INSERT INTO orders (id, number, buyer_id, seller_id, currency, handover, address_snapshot) VALUES
  ('00000000-0000-0000-0000-000000000041', 'FM-1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000051', 'XAF', 'delivery', '{}'),
  ('00000000-0000-0000-0000-000000000042', 'FM-2', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000051', 'XAF', NULL, NULL);
INSERT INTO checkout (id, buyer_id, total_minor, currency, expires_at) VALUES
  ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-0000000000b1', 113000, 'XAF', now() + interval '15 min');
INSERT INTO order_item (id, order_id, checkout_id, kind, listing_id, variant_id, snapshot, net_minor, commission_bps, status) VALUES
  ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000061', 'product', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000021', '{}', 100000, 1000, 'awaiting_payment'),
  ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000061', 'service', '00000000-0000-0000-0000-000000000012', NULL, '{}', 5000, 1000, 'awaiting_payment'),
  ('00000000-0000-0000-0000-000000000073', '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000061', 'delivery', NULL, NULL, '{}', 8000, 0, 'awaiting_payment');
SELECT pg_temp.refuse('second delivery charge on an order (BR-07)', '23505',
  $$INSERT INTO order_item (order_id, kind, snapshot, net_minor, commission_bps, status) VALUES ('00000000-0000-0000-0000-000000000041', 'delivery', '{}', 1, 0, 'awaiting_payment')$$);
SELECT pg_temp.refuse('commission on delivery (BR-08)', '23514',
  $$UPDATE order_item SET commission_bps = 1000 WHERE kind = 'delivery'$$);
SELECT pg_temp.refuse('new item that is already paid', '23514',
  $$INSERT INTO order_item (order_id, checkout_id, kind, snapshot, net_minor, commission_bps, status) VALUES ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000061', 'delivery', '{}', 1, 0, 'paid')$$);
SELECT pg_temp.refuse('skipping from unpaid to completed', '23514',
  $$UPDATE order_item SET status = 'completed' WHERE id = '00000000-0000-0000-0000-000000000071'$$);
SELECT pg_temp.refuse('paid without a checkout', '23514',
  $$UPDATE order_item SET status = 'paid', checkout_id = NULL WHERE id = '00000000-0000-0000-0000-000000000071'$$);

-- Bookings (BR-04)
INSERT INTO booking (id, crew_id, order_item_id, address_snapshot, period, status, held_until) VALUES
  ('00000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000072', '{}', '[2030-01-07 09:00+00, 2030-01-07 11:00+00)', 'held', now() + interval '15 min');
SELECT pg_temp.refuse('overlapping booking', '23P01',
  $$INSERT INTO booking (crew_id, order_item_id, address_snapshot, period, status) VALUES ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000072', '{}', '[2030-01-07 10:00+00, 2030-01-07 12:00+00)', 'confirmed')$$);
INSERT INTO booking (crew_id, order_item_id, address_snapshot, period, status) VALUES   -- back to back is allowed
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000072', '{}', '[2030-01-07 11:00+00, 2030-01-07 12:00+00)', 'confirmed');
UPDATE booking SET status = 'cancelled' WHERE id = '00000000-0000-0000-0000-000000000081';
INSERT INTO booking (crew_id, order_item_id, address_snapshot, period, status) VALUES   -- a cancelled slot is free again
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000072', '{}', '[2030-01-07 09:00+00, 2030-01-07 11:00+00)', 'confirmed');

-- Quotes
INSERT INTO quote_request (id, buyer_id, title, description, currency, address_snapshot, public_area) VALUES
  ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-0000000000b1', 'Kitchen', 'Cabinets', 'XAF', '{}', 'North district');
INSERT INTO quote_recipient (quote_request_id, seller_id, place)
  SELECT '00000000-0000-0000-0000-000000000091', ('00000000-0000-0000-0000-00000000005' || n)::uuid, n FROM generate_series(1, 5) n;
SELECT pg_temp.refuse('sixth seller on a request (BR-13)', '23514',
  $$INSERT INTO quote_recipient (quote_request_id, seller_id, place) VALUES ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000056', 6)$$);
SELECT pg_temp.refuse('quote from a seller who was not asked', '23503',
  $$INSERT INTO quote (quote_request_id, seller_id, currency) VALUES ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000056', 'XAF')$$);
INSERT INTO quote (id, quote_request_id, seller_id, currency, status, valid_until) VALUES
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000051', 'XAF', 'expired', now()),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000051', 'XAF', 'sent', now() + interval '14 days');
SELECT pg_temp.refuse('second open quote from one seller', '23505',
  $$INSERT INTO quote (quote_request_id, seller_id, currency) VALUES ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000051', 'XAF')$$);
INSERT INTO quote_stage (id, quote_id, position, title, net_minor) VALUES
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000d2', 1, 'Build', 50000),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000d2', 2, 'Fit', 50000);
SELECT pg_temp.refuse('sixth stage (BR-14)', '23514',
  $$INSERT INTO quote_stage (quote_id, position, title, net_minor) VALUES ('00000000-0000-0000-0000-0000000000d2', 6, 'x', 1)$$);
UPDATE quote SET status = 'accepted', order_id = '00000000-0000-0000-0000-000000000042' WHERE id = '00000000-0000-0000-0000-0000000000d2';
INSERT INTO order_item (order_id, kind, quote_stage_id, snapshot, net_minor, commission_bps, status) VALUES
  ('00000000-0000-0000-0000-000000000042', 'quote_stage', '00000000-0000-0000-0000-0000000000e1', '{}', 50000, 1000, 'awaiting_payment'),
  ('00000000-0000-0000-0000-000000000042', 'quote_stage', '00000000-0000-0000-0000-0000000000e2', '{}', 50000, 1000, 'planned');
SELECT pg_temp.refuse('one stage billed twice', '23505',
  $$INSERT INTO order_item (order_id, kind, quote_stage_id, snapshot, net_minor, commission_bps, status) VALUES ('00000000-0000-0000-0000-000000000042', 'quote_stage', '00000000-0000-0000-0000-0000000000e1', '{}', 1, 0, 'planned')$$);
INSERT INTO quote (quote_request_id, seller_id, currency, is_change, order_id) VALUES   -- a change quote on the order
  ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000051', 'XAF', true, '00000000-0000-0000-0000-000000000042');

-- Payment, delivery and the normal path to completion
INSERT INTO payment (id, checkout_id, method, provider_ref, amount_minor, currency, status) VALUES
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000061', 'mtn_momo', 'pi_1', 113000, 'XAF', 'succeeded');
SELECT pg_temp.refuse('paying one checkout twice', '23505',
  $$INSERT INTO payment (checkout_id, method, provider_ref, amount_minor, currency, status) VALUES ('00000000-0000-0000-0000-000000000061', 'card', 'pi_2', 113000, 'XAF', 'succeeded')$$);
UPDATE order_item SET status = 'paid' WHERE checkout_id = '00000000-0000-0000-0000-000000000061';
UPDATE order_item SET status = 'confirmed' WHERE status = 'paid';
UPDATE order_item SET status = 'in_progress' WHERE status = 'confirmed';
SELECT pg_temp.refuse('fulfilled without a release date', '23514',
  $$UPDATE order_item SET status = 'fulfilled' WHERE id = '00000000-0000-0000-0000-000000000071'$$);
UPDATE order_item SET status = 'fulfilled', fulfilled_at = now(), release_due_at = now() + interval '3 days' WHERE status = 'in_progress';
UPDATE order_item SET status = 'completed' WHERE status = 'fulfilled';
SELECT pg_temp.refuse('delivered without proof', '23514',
  $$INSERT INTO delivery (order_id, status, delivered_at) VALUES ('00000000-0000-0000-0000-000000000041', 'delivered', now())$$);
INSERT INTO delivery (id, order_id) VALUES ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-000000000042');
SELECT pg_temp.refuse('delivery carrying another order''s item', '23503',
  $$INSERT INTO delivery_item (delivery_id, order_item_id, order_id, quantity) VALUES ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000042', 1)$$);

-- Refunds
INSERT INTO refund (payment_id, order_item_id, amount_minor, reason, idempotency_key) VALUES
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000071', 30000, 'scratch', 'r1');
SELECT pg_temp.refuse('refunding more than the item cost', '23514',
  $$INSERT INTO refund (payment_id, order_item_id, amount_minor, reason, idempotency_key) VALUES ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000071', 70001, 'x', 'r2')$$);
SELECT pg_temp.refuse('refunding an item this payment did not pay for', '23514',
  $$INSERT INTO refund (payment_id, order_item_id, amount_minor, reason, idempotency_key) SELECT '00000000-0000-0000-0000-0000000000f1', id, 1, 'x', 'r3' FROM order_item WHERE status = 'planned'$$);
SELECT pg_temp.refuse('repeated refund request', '23505',
  $$INSERT INTO refund (payment_id, order_item_id, amount_minor, reason, idempotency_key) VALUES ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000071', 1, 'x', 'r1')$$);

-- Claims and reviews
INSERT INTO claim (order_item_id, opened_by, kind, reason, requested_outcome, respond_by) VALUES
  ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-0000000000b1', 'dispute', 'scratch', 'partial_refund', now());
SELECT pg_temp.refuse('two open claims on one item', '23505',
  $$INSERT INTO claim (order_item_id, opened_by, kind, reason, requested_outcome, respond_by) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-0000000000b1', 'return', 'x', 'refund', now())$$);
INSERT INTO review (order_item_id, author_id, rating) VALUES ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-0000000000b1', 5);
SELECT pg_temp.refuse('second review of one item (BR-15)', '23505',
  $$INSERT INTO review (order_item_id, author_id, rating) VALUES ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-0000000000b1', 1)$$);

-- Ledger: the worked example in docs/03, section 5
INSERT INTO ledger_account (id, kind, seller_id, currency) VALUES
  ('00000000-0000-0000-0000-000000000101', 'provider_clearing', NULL, 'XAF'),
  ('00000000-0000-0000-0000-000000000102', 'buyer_funds_held', NULL, 'XAF'),
  ('00000000-0000-0000-0000-000000000103', 'commission_income', NULL, 'XAF'),
  ('00000000-0000-0000-0000-000000000104', 'seller_balance', '00000000-0000-0000-0000-000000000051', 'XAF'),
  ('00000000-0000-0000-0000-000000000105', 'provider_clearing', NULL, 'EUR');
SELECT pg_temp.refuse('duplicate marketplace account', '23505',
  $$INSERT INTO ledger_account (kind, currency) VALUES ('provider_clearing', 'XAF')$$);
INSERT INTO ledger_transaction (id, kind, source_key, currency) VALUES
  ('00000000-0000-0000-0000-000000000111', 'payment', 'payment:1', 'XAF'), ('00000000-0000-0000-0000-000000000112', 'release', 'release:1', 'XAF'),
  ('00000000-0000-0000-0000-000000000113', 'payout', 'payout:1', 'XAF'), ('00000000-0000-0000-0000-000000000114', 'refund', 'refund:1', 'XAF');
INSERT INTO ledger_entry (transaction_id, account_id, currency, amount_minor) VALUES
  ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000101', 'XAF', 108000), ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000102', 'XAF', -108000),
  ('00000000-0000-0000-0000-000000000112', '00000000-0000-0000-0000-000000000102', 'XAF', 108000), ('00000000-0000-0000-0000-000000000112', '00000000-0000-0000-0000-000000000104', 'XAF', -98000),
  ('00000000-0000-0000-0000-000000000112', '00000000-0000-0000-0000-000000000103', 'XAF', -10000),
  ('00000000-0000-0000-0000-000000000113', '00000000-0000-0000-0000-000000000104', 'XAF', 98000), ('00000000-0000-0000-0000-000000000113', '00000000-0000-0000-0000-000000000101', 'XAF', -98000),
  ('00000000-0000-0000-0000-000000000114', '00000000-0000-0000-0000-000000000104', 'XAF', 27000), ('00000000-0000-0000-0000-000000000114', '00000000-0000-0000-0000-000000000103', 'XAF', 3000),
  ('00000000-0000-0000-0000-000000000114', '00000000-0000-0000-0000-000000000101', 'XAF', -30000);
SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED;
SELECT pg_temp.refuse('unbalanced ledger entry (NFR-05)', '23514',
  $$INSERT INTO ledger_entry (transaction_id, account_id, currency, amount_minor) VALUES ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000101', 'XAF', 1)$$);
SELECT pg_temp.refuse('ledger transaction without entries', '23514',
  $$INSERT INTO ledger_transaction (kind, source_key, currency) VALUES ('fee', 'fee:1', 'XAF')$$);
SELECT pg_temp.refuse('posting the same event twice', '23505',
  $$INSERT INTO ledger_transaction (kind, source_key, currency) VALUES ('payment', 'payment:1', 'XAF')$$);
SELECT pg_temp.refuse('mixing currencies in a transaction', '23503',
  $$INSERT INTO ledger_entry (transaction_id, account_id, currency, amount_minor) VALUES ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000105', 'EUR', 1)$$);
SELECT pg_temp.refuse('editing the ledger', '23001', $$UPDATE ledger_entry SET amount_minor = 1$$);
SELECT pg_temp.refuse('deleting from the ledger', '23001', $$DELETE FROM ledger_entry$$);

-- Seller settings
SELECT pg_temp.refuse('pickup without a place', '23514',
  $$UPDATE seller SET offers_pickup = true WHERE id = '00000000-0000-0000-0000-000000000051'$$);
SELECT pg_temp.refuse('closing before opening', '23514',
  $$INSERT INTO working_hours (crew_id, weekday, opens, closes) SELECT id, 7, '17:00', '08:00' FROM crew LIMIT 1$$);

-- Messages and reports
INSERT INTO conversation (id, buyer_id, seller_id, listing_id) VALUES
  ('00000000-0000-0000-0000-000000000121', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000011');
INSERT INTO message (conversation_id, sender_id, ready_key) VALUES
  ('00000000-0000-0000-0000-000000000121', '00000000-0000-0000-0000-0000000000b1', 'still_available');
INSERT INTO report (conversation_id, reporter_id, reason) VALUES
  ('00000000-0000-0000-0000-000000000121', '00000000-0000-0000-0000-0000000000b1', 'spam');
SELECT pg_temp.refuse('second conversation about the same listing', '23505',
  $$INSERT INTO conversation (buyer_id, seller_id, listing_id) VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000011')$$);
SELECT pg_temp.refuse('empty message', '23514',
  $$INSERT INTO message (conversation_id, sender_id) VALUES ('00000000-0000-0000-0000-000000000121', '00000000-0000-0000-0000-0000000000b1')$$);
INSERT INTO report (review_id, reporter_id, reason) SELECT id, '00000000-0000-0000-0000-0000000000b1', 'insult' FROM review LIMIT 1;
SELECT pg_temp.refuse('second report of one review', '23505',
  $$INSERT INTO report (review_id, reporter_id, reason) SELECT id, '00000000-0000-0000-0000-0000000000b1', 'insult' FROM review LIMIT 1$$);
SELECT pg_temp.refuse('reply without its time', '23514', $$UPDATE review SET reply = 'Thank you'$$);
SELECT pg_temp.refuse('report about nothing', '23514',
  $$INSERT INTO report (reporter_id, reason) VALUES ('00000000-0000-0000-0000-0000000000b1', 'spam')$$);

-- Every foreign key has an index that starts with its columns, in any order.
DO $$
DECLARE missing text;
BEGIN
  SELECT string_agg(c.conrelid::regclass || '.' || c.conname, ', ') INTO missing
  FROM pg_constraint c
  WHERE c.contype = 'f' AND c.connamespace = current_schema()::regnamespace AND NOT EXISTS (
    SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indpred IS NULL
      AND (i.indkey::int2[])[0] = ANY (c.conkey));
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'FAIL foreign keys without an index: %', missing; END IF;
  RAISE NOTICE 'ok   every foreign key is indexed';
END $$;

ROLLBACK;
