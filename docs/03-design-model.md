# 3. Design model

Shows how the [requirements](02-requirements-model.md) are met. Technology names are recommendations; nothing has been built.

## 1. Main decisions

| # | Decision | Reason | Cost accepted |
|---|---|---|---|
| D1 | One deployable application split into strict modules (a modular monolith), not microservices | Checkout touches stock, slots, orders and payments together; one database transaction makes that safe. The assumed load is modest | Modules must be kept separate by discipline and automated checks |
| D2 | Products and services share a `listing` and an `order_item`, with type-specific detail tables | Search, cart, payment, reviews and claims are written once | A few rules branch on item type |
| D3 | Status and money are tracked per order item, not per order | A table can be delivered while its assembly is still pending | Order status must be derived |
| D4 | Payment is captured at checkout and held by the provider | Card authorisations normally expire within days; made-to-order furniture takes weeks | Declined orders need refunds |
| D5 | A double-entry ledger inside the system | Shows whose money is whose and allows daily reconciliation | More work than a balance column |
| D6 | PostgreSQL for everything at first, including search and the job queue | One system to run and back up; adequate for 50,000 listings | Search may move to a dedicated engine later |
| D7 | Side effects go through an outbox table | An email or refund is never lost or sent for a change that was rolled back | Handlers must tolerate repeats |

**Suggested stack:** TypeScript throughout; Next.js for the web front end; NestJS for the API and worker; PostgreSQL with PostGIS for location; S3-compatible storage with a CDN for photos. If the team knows another mainstream stack better, use that; nothing below depends on this one except PostgreSQL.

## 2. Architecture

```mermaid
flowchart TB
  web["Web app<br/>buyer, seller and admin areas"]
  cdn[CDN]
  subgraph app[Application]
    api["API<br/>all modules"]
    worker["Worker<br/>same code, background jobs"]
  end
  db[("PostgreSQL + PostGIS<br/>data, outbox, search index")]
  store[(Photo and file storage)]
  pay[Payment provider]
  idv[Identity verification]
  mail[Email / SMS]
  geo[Geocoding]

  web --> cdn
  web --> api
  cdn --> store
  web -->|direct upload, signed URL| store
  web -->|card form| pay
  api --> db
  worker --> db
  worker --> pay
  worker --> mail
  worker --> store
  api --> pay
  api --> idv
  api --> geo
  pay -->|webhooks| api
  idv -->|webhooks| api
```

API and worker run as at least two instances each. The database has a standby and point-in-time recovery (NFR-03, NFR-06).

## 3. Modules

Each module owns its tables. Others use its public functions or react to its events; they do not read its tables.

| Module | Responsible for | Publishes |
|---|---|---|
| Accounts | Users, sign-in, addresses, sellers, staff, verification | `SellerApproved`, `SellerSuspended` |
| Catalogue | Categories, listings, variants, stock, photos, add-ons | `ListingChanged` |
| Search | Search index, filters, location matching | |
| Scheduling | Crews, working hours, slots, bookings | `BookingChanged` |
| Quotes | Quote requests, quotes, stages | `QuoteAccepted` |
| Ordering | Cart, checkout, orders, order item state machine | `ItemPaid`, `ItemFulfilled`, `ItemCompleted`, `ItemCancelled` |
| Delivery | Zones, prices, deliveries and pickups, proof | `ZonesChanged`, `DeliveryCompleted` |
| Payments | Charges, refunds, ledger, commission, payouts, reconciliation | `PaymentSucceeded`, `RefundCompleted` |
| Claims | Returns, disputes, evidence, decisions | `ClaimOpened`, `ClaimResolved` |
| Reviews | Ratings, replies | `ReviewPosted` |
| Messaging | Conversations, notifications | |
| Administration | Moderation queue, settings, audit log | |

```mermaid
flowchart LR
  Ordering --> Catalogue
  Ordering --> Scheduling
  Ordering --> Delivery
  Ordering --> Payments
  Quotes --> Ordering
  Claims --> Ordering
  Claims --> Payments
  Reviews --> Ordering
  Search -.-> Catalogue
  Search -.-> Reviews
  Search -.-> Delivery
  Messaging -.-> Ordering
  Messaging -.-> Quotes
  Messaging -.-> Claims
```

Solid arrows are direct calls and must not form a cycle. Dotted arrows are event subscriptions. In the other direction, Payments, Delivery and Scheduling inform Ordering only by event. Every module may call Accounts, and Administration may call every module; both are left out of the diagram.

## 4. Data model

Conventions: UUID keys; UTC timestamps; money as a whole number of minor units plus a currency code (currency columns are mostly left out of the diagrams); every table has `created_at`, and `updated_at` unless it is append-only (ledger and history).

### Sellers, listings and scheduling

```mermaid
erDiagram
  user ||--o{ address : has
  user ||--o{ seller_member : "acts for"
  seller ||--|{ seller_member : has
  seller ||--o{ listing : offers
  category |o--o{ category : parent
  category ||--o{ listing : groups
  listing ||--o| product_detail : "if product"
  listing ||--o| service_detail : "if service"
  listing ||--o{ listing_media : shows
  listing ||--o{ variant : "if product"
  listing ||--o{ listing_addon : "product offers"
  seller ||--o{ delivery_zone : "delivers to"
  seller ||--o{ crew : employs
  listing ||--o{ service_crew : "if service"
  crew ||--o{ service_crew : performs
  crew ||--o{ working_hours : has
  crew ||--o{ time_off : has
  crew ||--o{ booking : takes

  seller {
    uuid id PK
    text kind "business or individual"
    text display_name
    text status "pending, approved, rejected, suspended"
    text provider_account_id
  }
  listing {
    uuid id PK
    uuid seller_id FK
    uuid category_id FK
    text type "product or service"
    text title
    text status
    jsonb attributes "per category"
  }
  product_detail {
    uuid listing_id PK
    text kind "ready_stock, made_to_order, pre_owned"
    int width_mm
    int depth_mm
    int height_mm
    int weight_g
    text condition
    bool needs_assembly
  }
  variant {
    uuid id PK
    uuid listing_id FK
    text sku
    jsonb options
    bigint price_minor
    int stock_on_hand "null if made to order"
    int stock_reserved
    int lead_time_days
  }
  service_detail {
    uuid listing_id PK
    text pricing "fixed or quote"
    bigint price_minor "null if by quote"
    int duration_min
    geography area
  }
  booking {
    uuid id PK
    uuid crew_id FK
    uuid order_item_id FK
    tstzrange period
    text status "held, confirmed, done, cancelled"
    timestamptz held_until
  }
```

### Buying

```mermaid
erDiagram
  user ||--o| cart : has
  cart ||--o{ cart_item : contains
  user ||--o{ checkout : makes
  user ||--o{ orders : places
  seller ||--o{ orders : receives
  orders ||--|{ order_item : contains
  checkout |o--o{ order_item : "pays for"
  order_item |o--o{ order_item : "parent of add-on"
  order_item ||--o{ order_item_event : history
  order_item ||--o| booking : schedules
  orders ||--o{ delivery : "shipped in"
  delivery ||--|{ delivery_item : carries
  order_item ||--o{ delivery_item : "part of"
  order_item ||--o{ claim : "subject of"
  claim ||--o{ claim_evidence : has
  order_item ||--o| review : earns
  user ||--o{ quote_request : sends
  quote_request ||--o{ quote : receives
  seller ||--o{ quote : writes
  quote ||--|{ quote_stage : has
  quote_stage |o--o| order_item : becomes
  orders |o--o{ quote : "created or changed by"

  checkout {
    uuid id PK
    uuid buyer_id FK
    text status "open, paid, expired"
    bigint total_minor
    text currency
    timestamptz expires_at
  }
  orders {
    uuid id PK
    text number UK
    uuid buyer_id FK
    uuid seller_id FK
    jsonb address_snapshot
    text handover "delivery, pickup or on site"
  }
  order_item {
    uuid id PK
    uuid order_id FK
    uuid checkout_id FK "null until a checkout is opened"
    uuid parent_item_id FK
    text kind "product, service, quote_stage, delivery"
    uuid variant_id FK "products only"
    uuid listing_id FK "products and services"
    uuid quote_stage_id FK "quote stages only"
    jsonb snapshot "title, options, terms"
    int quantity
    bigint net_minor
    bigint tax_minor
    int commission_bps
    text status
    timestamptz fulfilled_at
    timestamptz release_due_at
    int version
  }
  claim {
    uuid id PK
    uuid order_item_id FK
    text kind "return or dispute"
    text reason
    text status "open, answered, escalated, resolved"
    text outcome
  }
```

`order_item.checkout_id` sits on the item, not the order. One cart checkout can therefore pay for items in several orders, and a staged order can be paid through several checkouts.

### Money

```mermaid
erDiagram
  checkout ||--o{ payment : "attempted by"
  payment ||--o{ refund : "reversed by"
  order_item ||--o{ refund : for
  seller ||--o{ payout : receives
  ledger_transaction ||--|{ ledger_entry : "two or more"
  ledger_account ||--o{ ledger_entry : records
  seller |o--o{ ledger_account : owns

  payment {
    uuid id PK
    uuid checkout_id FK
    text provider_ref UK
    bigint amount_minor
    text status
  }
  refund {
    uuid id PK
    uuid payment_id FK
    uuid order_item_id FK
    bigint amount_minor
    text status
    text idempotency_key UK
  }
  payout {
    uuid id PK
    uuid seller_id FK
    bigint amount_minor
    text provider_ref UK
    text status
  }
  ledger_transaction {
    uuid id PK
    text kind
    text source_key UK "prevents double posting"
  }
  ledger_entry {
    uuid id PK
    uuid transaction_id FK
    uuid account_id FK
    uuid order_item_id FK
    bigint amount_minor "debit positive, credit negative"
  }
```

Supporting tables not drawn: `conversation`, `message`, `notification`, `outbox`, `webhook_event`, `commission_rule`, `audit_log`, `report`, and wish list and coupon tables in phase 2.

### Rules enforced by the database

| Rule | How |
|---|---|
| Stock not oversold (NFR-04) | `CHECK (stock_reserved BETWEEN 0 AND stock_on_hand)`; reserve with one conditional `UPDATE` |
| Crew not double-booked (BR-04) | Exclusion constraint (GiST, with the `btree_gist` extension) on `(crew_id WITH =, period WITH &&)` where status is `held` or `confirmed` |
| Ledger balances (NFR-05) | Deferred constraint trigger: entries of a transaction sum to zero. Entries are never updated or deleted |
| No duplicate webhook or posting | Unique provider event ID and `source_key` |
| One review per item (BR-15) | Unique `review.order_item_id` |

A held booking still blocks its slot after `held_until` until it is cancelled. The booking transaction therefore cancels expired holds for that crew before inserting, so it does not depend on the clean-up job running on time.

## 5. Key flows

### Checkout

```mermaid
sequenceDiagram
  actor B as Buyer
  participant W as Web app
  participant O as Ordering
  participant C as Catalogue / Scheduling
  participant P as Payments
  participant X as Payment provider
  B->>W: Confirm order
  W->>O: POST /checkouts (idempotency key)
  O->>C: Reserve stock and hold slots
  alt something unavailable
    C-->>O: Not available
    O-->>W: 409 with the changed items
  else all reserved
    O->>O: Create checkout, orders, items (awaiting_payment)
    Note over O,C: Same database transaction
    O->>P: Create payment
    P->>X: Create payment intent
    X-->>W: Client token, via the API
    B->>X: Pay in the provider's form
    X->>P: Webhook: payment succeeded
    P->>P: Verify signature, store event, post to ledger
    P-->>O: PaymentSucceeded
    O->>C: Turn holds into sales and bookings
    O->>O: Items become paid
    O-->>B: Confirmation, and notice to each seller
  end
```

- The provider is called after the database transaction commits, so a slow provider never holds locks.
- The webhook, not the browser, decides that payment succeeded. The browser may be closed.
- **Expired holds.** A worker cancels the provider's payment intent first, and cancels the items and frees the hold only once the provider confirms. If the payment had already succeeded, the items go on to `paid`. If another buyer has meanwhile taken an expired slot, the affected item is cancelled and refunded.

### Quote to staged order

```mermaid
sequenceDiagram
  actor B as Buyer
  participant Q as Quotes
  participant O as Ordering
  participant P as Payments
  actor S as Seller
  B->>Q: Send request to chosen sellers
  Q-->>S: Notify, address withheld
  S->>Q: Send quote with stages
  B->>Q: Accept quote
  Q->>O: Create order, one item per stage
  O->>O: Stage 1 awaiting_payment, others planned
  Q->>Q: Reject the other quotes, close request
  loop each stage
    B->>O: Open a checkout for the stage
    O->>P: Create payment, paid as in Checkout above
    P-->>O: PaymentSucceeded
    S->>O: Mark stage done, with photos
    B->>O: Accept, or 3 days pass
    O-->>P: ItemCompleted
    P->>P: Release to seller balance
    O->>O: Next stage awaiting_payment
  end
```

Work on stages can be scheduled with the same bookings as fixed-price services.

### Release and payout

1. When an item is fulfilled, Ordering sets `release_due_at` to three days later.
2. An hourly job completes due items that are still `fulfilled`; opening a claim moves an item to `disputed`. The job locks each item and checks its status again, so a claim opened at the same moment wins or loses cleanly.
3. `ItemCompleted` makes Payments post the release to the ledger.
4. A scheduled job pays out positive balances of sellers who are not suspended, using the payout ID as the idempotency key.
5. A daily job compares the ledger with the provider's report and raises an alert on any difference.

### Worked ledger example

A table for 1,000 plus 80 delivery, with commission at 10% of the table only (BR-08). Tax and provider fees are left out for simplicity.

| Event | Debit | Credit |
|---|---|---|
| Buyer pays | Provider clearing 1,080 | Buyer funds held 1,080 |
| Release | Buyer funds held 1,080 | Seller balance 980; commission income 100 |
| Payout | Seller balance 980 | Provider clearing 980 |
| *Or* full refund before release | Buyer funds held 1,080 | Provider clearing 1,080 |
| *Or* full refund after release | Seller balance 980; commission income 100 | Provider clearing 1,080 |

After payout, 100 remains in provider clearing: the marketplace's commission.

## 6. API outline

REST with JSON under `/api/v1`. Lists use cursor paging. Creating a checkout, accepting a quote and deciding a claim require an `Idempotency-Key` header. Errors follow RFC 9457 (problem details).

| Area | Endpoints |
|---|---|
| Accounts | `POST /auth/register`, `POST /auth/login`, `GET/PATCH /me`, `/me/addresses`, `POST /seller-applications` |
| Discovery | `GET /search?q=&type=&category=&lat=&lng=`, `GET /listings/{id}`, `GET /listings/{id}/slots?from=&to=&address=`, `GET /sellers/{id}`, `POST /listings/{id}/report` |
| Buying | `GET /cart`, `POST/PATCH/DELETE /cart/items`, `POST /checkouts` (for the cart or for one due quote stage), `GET /checkouts/{id}` |
| Orders | `GET /orders`, `GET /orders/{id}`, `POST /order-items/{id}/accept`, `/cancel`, `/reschedule`, `/claims`, `/review` |
| Quotes | `POST /quote-requests`, `GET /quote-requests/{id}`, `POST /quotes/{id}/accept`, `/reject` |
| Seller | `/seller/listings`, `/seller/crews`, `/seller/delivery-zones`, `POST /seller/order-items/{id}/confirm`, `/decline`, `/start`, `/fulfil`, `/seller/deliveries`, `/seller/quote-requests`, `POST /seller/quotes`, `GET /seller/balance`, `/seller/payouts` |
| Claims | `GET /claims/{id}`, `POST /claims/{id}/evidence`, `/respond`, `/escalate` |
| Messaging | `/conversations`, `/conversations/{id}/messages` |
| Files | `POST /uploads` (returns a signed upload URL) |
| Admin | `/admin/sellers`, `/admin/listings`, `/admin/reports`, `/admin/categories`, `/admin/commission-rules`, `POST /admin/claims/{id}/decide` |
| Webhooks | `POST /webhooks/payments`, `POST /webhooks/identity` |

Status changes are named actions rather than edits to a `status` field, so each one passes through the state machine and its rules.

## 7. User interface

| Area | Main screens |
|---|---|
| Public | Home, search results, product page, service page, seller page |
| Buyer | Cart, checkout, orders, order detail, quote requests and comparison, messages, claims, account |
| Seller | Dashboard of work needing action, listings, calendar, orders, quotes, balance, settings |
| Admin | Seller review, moderation queue, claims, categories and commission, finance and reconciliation |

- The product page shows dimensions prominently and asks for the address early, because size and delivery decide most furniture purchases.
- A search returns products and services together with a clear type label and a filter to separate them.
- Seller pages are designed for phones first; many tradespeople will not use a computer.

## 8. Security and privacy

| Risk | Measure |
|---|---|
| Reading another user's order or messages | Every query is limited to the buyer or seller in the session; tests cover cross-account access on each endpoint |
| Account theft leading to diverted payouts | Second factor to change payout details, notice to the old contact, 48-hour payout pause |
| Card data exposure | Provider-hosted form; the system stores only references |
| Forged webhooks | Signature check, then deduplication by event ID |
| Fake sellers | Identity check, manual approval, payout only after inspection window |
| Fake reviews | Only completed purchases can be reviewed |
| Deals moved off the platform | Contact details in messages are masked until an order exists; protection terms are explained to buyers |
| Malicious uploads | Type and size limits, images re-encoded, location data removed, served from a separate domain |
| Staff misuse | Role-based access, second factor, audit log, second approval for large manual refunds |
| Abuse and scraping | Rate limits by account and address |

Identity documents stay with the verification provider where possible. On account deletion, personal fields are erased while financial records are kept for the legal period.

## 9. Failure handling

| Failure | Behaviour |
|---|---|
| Payment provider unavailable | Browsing continues; checkout says payment is temporarily unavailable |
| Webhook lost | A job asks the provider about checkouts still open after 10 minutes |
| Refund fails | Retried with the same key, then raised to staff; the item shows "refund in progress" |
| Email fails | Retried; the notice always appears in the account too |
| Worker stops | Jobs remain in the database and resume; alert when the oldest is over 5 minutes late |

## 10. Testing

| Level | Focus |
|---|---|
| Unit | Order item state machine: every allowed and forbidden transition; commission, refund and cancellation sums |
| Integration, real PostgreSQL | Simultaneous purchase of the last unit; simultaneous booking of one slot; repeated webhooks; claim against release |
| Contract | Payment provider's test mode |
| End to end | UC-02, UC-03, UC-05, UC-09; UC-04 in phase 2 |
| Non-functional | Load test for NFR-01, accessibility checks, restore drill |

### Quality requirements and where they are met

| Requirement | Design response |
|---|---|
| NFR-01, NFR-02 | Search index in the database, CDN and resized photos, server-rendered pages |
| NFR-03, NFR-06 | Two instances of each process, database standby, point-in-time recovery (section 2) |
| NFR-04, NFR-05 | Database constraints, ledger, idempotency keys (sections 4 and 5) |
| NFR-07, NFR-08 | Section 8 |
| NFR-09, NFR-10 | Phone-first seller pages, accessible component library, usability test of listing creation before launch |
| NFR-11 | Stateless API that scales by adding instances; photos outside the database; search can move to its own engine |
| NFR-12 | Section 9, with alerts on job age, payment errors and reconciliation differences |

## 11. Build order

| Step | Result | Depends on |
|---|---|---|
| 1 | Project skeleton, sign-in, roles, automated tests and deployment | |
| 2 | Seller application and approval; product listings; categories | 1 |
| 3 | Search, listing and seller pages | 2 |
| 4 | Cart, checkout, orders, payment, ledger, refunds, release, payouts, reconciliation | 3, and answers to Q1 and Q2 |
| 5 | Products: delivery zones, pickup, delivery and proof | 4 |
| 6 | Services: service listings, crews, slots, bookings | 4 |
| 7 | Claims, reviews, messaging | 5, 6 |
| 8 | Hardening against the quality requirements; launch | 7 |
| 9 | Phase 2, starting with quotes and add-ons | 8 |

## 12. Risks

| Risk | Response |
|---|---|
| The provider limits how long money can be held; made-to-order items may exceed it | Confirm the limit before choosing a provider; split long orders into deposit and balance stages |
| Holding money or acting as intermediary may need a licence | Legal advice before step 4; the provider holds the funds (Q2) |
| Too few sellers or buyers at launch | Start in one city with a few categories, recruiting sellers first |
| Bulky-item returns cost more than the item is worth | Clear dimensions and photos; partial refund as an alternative to return |
| Combining products and services slows the first release | Steps 5 and 6 are independent, so either can be built first or dropped from the first launch |
