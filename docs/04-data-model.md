# 4. Data model

Every table the system needs to let people buy furniture, request custom work and use carpenter services. It extends the summary in the [design model](03-design-model.md#4-data-model) and uses the terms in the [glossary](01-system-description.md#9-glossary).

The working version is [`db/schema.sql`](../db/schema.sql), for PostgreSQL 15 or later with PostGIS. [`db/test.sql`](../db/test.sql) tries to break each rule and expects to be refused.

## 1. Overview

```mermaid
erDiagram
  app_user ||--o{ seller_member : "acts for"
  seller ||--|{ seller_member : has
  seller ||--o{ listing : offers
  listing ||--o| product_detail : "if product"
  listing ||--o| service_detail : "if service"
  product_detail ||--o{ variant : "sold as"
  seller ||--o{ crew : employs
  crew ||--o{ booking : takes
  app_user ||--o{ quote_request : requests
  quote_request ||--|{ quote_recipient : "sent to"
  quote_recipient ||--o{ quote : answers
  quote ||--|{ quote_stage : "split into"
  app_user ||--o{ orders : places
  seller ||--o{ orders : fulfils
  orders ||--|{ order_item : contains
  variant |o--o{ order_item : "bought as"
  service_detail |o--o{ order_item : "used as"
  quote_stage |o--o| order_item : becomes
  order_item ||--o{ booking : "scheduled as"
  checkout |o--o{ order_item : "pays for"
  checkout ||--o{ payment : "attempted by"
  order_item ||--o{ claim : "subject of"
  order_item ||--o| review : earns
```

**How the three core activities are stored**

| | Buy a product | Request custom work (phase 2) | Use a service |
|---|---|---|---|
| Starts as | `cart_item` with a `variant` | `quote_request`, sent through `quote_recipient` | `cart_item` with a service, crew and time |
| Price comes from | `variant` | `quote_stage` | `service_detail` |
| Protected from double selling by | `variant.stock_reserved` | One accepted `quote` per request | `booking`, no overlaps |
| Becomes an `order_item` of kind | `product`, plus one `delivery` if delivered | `quote_stage`, one per stage | `service` |
| Then the same for all | `checkout`, `payment`, ledger, `claim`, `review` | | |

## 2. Conventions

- Keys are UUIDs, except `outbox`, which needs a processing order.
- Times are stored in UTC. Working hours are local to the crew's time zone, `Africa/Douala` for all of Cameroon.
- Money is a whole number of minor units in `_minor` columns, with a currency code. The CFA franc (`XAF`) has no minor unit in use, so these columns hold whole francs.
- `order_item.net_minor` is for the whole line, not per unit.
- Tables have `created_at`; tables whose rows change also have `updated_at`, set by the database. The two exceptions are `idempotency_key` and `outbox`, whose rows are only marked as done.
- Orders, payments and ledger rows are never deleted. When an account is deleted, personal fields are erased and the rows stay.
- The user table is called `app_user` because `user` is a reserved word in PostgreSQL. The design model's diagrams call it `user`.
- `app_user.language` is the language for pages and emails; `listing.language` is the one the seller wrote in. Both are `en`, `fr` or `zh` (Simplified Chinese).
- PostgreSQL does not split Chinese text into words, so `listing.search` finds a Chinese title only as a whole. Chinese search needs an extension such as `pg_trgm` or `zhparser`, or a separate search service.

## 3. People, listings and scheduling

| Table | Holds | Notes |
|---|---|---|
| `app_user` | One login for buyers, sellers and staff | Email is unique whatever its capitals |
| `user_token` | Email verification and password reset links | Only a hash is stored |
| `address` | Saved addresses | `line1` holds the quarter and a landmark; most places have no postcode. Copied to the order or booking when used |
| `seller` | A carpenter, workshop or shop | Rejecting or suspending needs a reason. `vat_registered` says if its prices include VAT, which needs a tax number. `offers_pickup` needs a `pickup_place`. `job_area` is only the starting area for new services |
| `seller_member` | Who may act for a seller | Staff permissions: orders, listings, finance |
| `seller_verification` | Result of each identity check | Documents stay with the provider |
| `file` | Record of each uploaded photo or file | The file itself is in object storage |
| `category` | Category tree and its attributes | |
| `listing` | What products and services have in common | Includes the search index |
| `listing_media` | Photos of a listing, in order | |
| `product_detail` | Size, weight, materials, condition | Products only |
| `variant` | A purchasable version, with price and stock | Made to order has a lead time instead of stock. Can have its own size and weight |
| `service_detail` | Price or "by quote", duration, area served | Services only |
| `listing_addon` | Services offered with a product | Same seller only; phase 2 |
| `delivery_zone` | Where a seller delivers, and the price | The settings page offers three zones. A price of 0 means free delivery |
| `crew` | A bookable person or team | |
| `service_crew` | Which crews can do which service | Same seller only |
| `working_hours`, `time_off` | When a crew can be booked | Free slots are calculated, not stored |
| `booking` | A crew reserved at an address for a period | Holds the address of the work |

## 4. Buying, requesting and orders

The quote tables are used from phase 2. They are in the schema now so that adding quotes later does not change the order tables.

| Table | Holds | Notes |
|---|---|---|
| `cart`, `cart_item` | What the buyer has chosen | A chosen time is not reserved until checkout |
| `quote_request`, `quote_request_file` | The job, measurements, budget and photos | Sellers see `public_area`, not the address |
| `quote_recipient` | The sellers asked, and who declined | Five places, so at most five sellers |
| `quote` | A seller's offer, or a change to agreed work | `is_change` marks a change to an existing order |
| `quote_stage` | The 1 to 5 stages and their prices | |
| `checkout` | One payment event | May cover several orders |
| `orders` | What one buyer agreed with one seller | Status is worked out from its items |
| `order_item` | One line: product, service, quote stage or delivery | Status and money are tracked here |
| `order_item_transition` | The permitted status changes | Same as the [state model](02-requirements-model.md#order-item) |
| `order_item_event` | History of each item | Append-only |
| `order_item_file` | Photos of finished work | |
| `delivery`, `delivery_item` | Each trip and what it carries | An order can be delivered in parts |

## 5. Money, claims and reviews

| Table | Holds | Notes |
|---|---|---|
| `commission_rule` | Commission by category and start date | The rate is copied to the order item |
| `payment` | Each attempt to pay a checkout, by MTN Mobile Money, Orange Money or card | At most one succeeds |
| `refund` | Money returned for one item | Never more than was paid |
| `payout` | Transfers to a seller's bank | |
| `ledger_account` | Provider clearing, buyer funds held, commission, fees, and one balance per seller | One set per currency |
| `ledger_transaction`, `ledger_entry` | Every money movement | Append-only; always sums to zero |
| `claim`, `claim_evidence` | Returns and disputes | One open claim per item |
| `review` | Rating and one reply | One per item |

## 6. Supporting tables

| Table | Holds |
|---|---|
| `conversation`, `message` | Messages about a listing, order or request. `ready_key` names a ready-made message, shown in each reader's language |
| `notification` | Notices shown in the account and sent by email |
| `report` | Listings, conversations and reviews reported by users |
| `audit_log` | Staff actions (append-only) |
| `setting` | Configurable numbers from the business rules |
| `idempotency_key` | Answers to repeated requests |
| `webhook_event` | Events received from providers, each once |
| `outbox` | Side effects waiting to be carried out |

Wish lists and coupons (phase 2) are not modelled yet.

## 7. Rules

### Enforced by the database

These hold even if the application has a bug.

| Rule | How |
|---|---|
| Stock is never oversold (NFR-04) | Check on `variant` |
| A crew is never double-booked (BR-04) | Exclusion constraint on `booking` |
| At most 5 sellers per request, 5 stages per quote (BR-13, BR-14) | Numbered places and positions |
| One accepted quote per request; one open quote per seller | Partial unique indexes |
| Only an invited seller can quote | Foreign key to `quote_recipient` |
| One delivery charge per order, without commission (BR-07, BR-08) | Partial unique index and check |
| Status follows the state model | Trigger, using `order_item_transition` |
| Nobody buys from their own seller account (BR-18) | Trigger on `orders` |
| One successful payment per checkout | Partial unique index |
| Refunds never exceed the payment or the item | Trigger that locks the payment |
| The ledger balances and is never edited (NFR-05) | Deferred trigger; append-only trigger |
| One review per item (BR-15); one open claim per item | Unique indexes |
| Add-ons, crews and deliveries belong to the right seller or order | Composite foreign keys |

### Left to the application

These depend on the time, on settings or on several modules. Each needs its own automated test.

| Rule | Where |
|---|---|
| Only approved sellers' active listings can be bought (BR-01) | Catalogue, checked again at checkout |
| Holds, confirmation, cancellation and return periods (BR-02, BR-03, BR-09 to BR-11) | Ordering |
| Release after acceptance or 3 days; delivery charge last (BR-06, BR-07) | Ordering |
| Booking falls within working hours, outside time off and inside the service area | Scheduling |
| Checkout total equals the sum of its items; one buyer and currency throughout | Ordering |
| Claim and review periods, and that the buyer is the author (BR-15, BR-20); no contact details or later changes in a review (BR-23) | Claims, Reviews |
| The address stays hidden until an item is paid (NFR-08) | Ordering, Quotes |

## 8. Requirements covered

| Requirements | Tables |
|---|---|
| FR-01 to FR-06 | `app_user`, `user_token`, `address`, `seller`, `seller_member`, `seller_verification` |
| FR-10 to FR-17 | `category`, `listing` and its detail tables, `variant`, `crew`, `working_hours`, `time_off`, `report` |
| FR-20 to FR-22 | `listing.search`, `service_detail.area`, `delivery_zone` |
| FR-23, FR-35 | Phase 2, not modelled yet |
| FR-30 to FR-34 | `cart`, `cart_item`, `checkout`, `orders`, `order_item`, `booking` |
| FR-40 to FR-44 (phase 2) | `quote_request`, `quote_recipient`, `quote`, `quote_stage` |
| FR-50 to FR-56 | `order_item`, `order_item_event`, `order_item_file`, `delivery`, `delivery_zone`, `booking` |
| FR-60 to FR-65 | `payment`, `refund`, `payout`, `commission_rule`, ledger tables, `webhook_event` |
| FR-70 to FR-76 | `conversation`, `message`, `review`, `claim`, `notification`, `audit_log`, `report` |
