# 3. Design model

Shows how the [requirements](02-requirements-model.md) are met. Next.js is chosen for the web app, and its public pages are built. The other technology names are recommendations.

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

**Stack:** TypeScript throughout; Next.js for the web front end (chosen, in [`web`](../web/README.md)). Suggested for the rest: NestJS for the API and worker; PostgreSQL with PostGIS for location; S3-compatible storage with a CDN for photos. If the team knows another mainstream stack better, use that; nothing below depends on this one except PostgreSQL.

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

This section shows the main tables. The [data model](04-data-model.md) lists every table and rule, and [`db/schema.sql`](../db/schema.sql) is the PostgreSQL version. If they differ, the schema is right.

Conventions: UUID keys; UTC timestamps; money as a whole number of minor units plus a currency code (the CFA franc has none, so the number is whole francs) (currency columns are mostly left out of the diagrams); every table has `created_at`, and `updated_at` unless it is append-only (ledger and history).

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
    jsonb address_snapshot "where the work is done"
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
  order_item ||--o{ booking : "scheduled as"
  orders ||--o{ delivery : "shipped in"
  delivery ||--|{ delivery_item : carries
  order_item ||--o{ delivery_item : "part of"
  order_item ||--o{ claim : "subject of"
  claim ||--o{ claim_evidence : has
  order_item ||--o| review : earns
  user ||--o{ quote_request : sends
  quote_request ||--|{ quote_recipient : "sent to"
  seller ||--o{ quote_recipient : invited
  quote_recipient ||--o{ quote : answers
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
    text handover "delivery or pickup; null if no products"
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

`order_item.checkout_id` sits on the item, not the order. One cart checkout can therefore pay for items in several orders, and a staged order can be paid through several checkouts. Work can be at a different address from the delivery, so the address of the work is on the booking.

Orders are created before payment, so sellers do not see an order, or the buyer's address, until one of its items is paid.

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

Supporting tables not drawn here, such as messages, media, the outbox and the audit log, are in the [data model](04-data-model.md#6-supporting-tables).

### Rules enforced by the database

| Rule | How |
|---|---|
| Stock not oversold (NFR-04) | `CHECK (stock_reserved BETWEEN 0 AND coalesce(stock_on_hand, 0))`; reserve with one conditional `UPDATE` |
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
- **Expired holds.** A worker cancels the provider's payment intent first, and cancels the items and frees the hold only once the provider confirms. If the payment had already succeeded, the items go on to `paid`. If another buyer has meanwhile taken an expired slot, the affected item is cancelled and refunded. For a quote stage, only the checkout expires: the item stays in `awaiting_payment` with its `checkout_id` cleared, ready for a new checkout.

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

Amounts in thousands of FCFA. A table for 1,000 plus 80 delivery, with commission at 10% of the table only (BR-08). Tax and provider fees are left out for simplicity.

| Event | Debit | Credit |
|---|---|---|
| Buyer pays | Provider clearing 1,080 | Buyer funds held 1,080 |
| Release | Buyer funds held 1,080 | Seller balance 980; commission income 100 |
| Payout | Seller balance 980 | Provider clearing 980 |
| *Or* full refund before release | Buyer funds held 1,080 | Provider clearing 1,080 |
| *Or* full refund after release | Seller balance 980; commission income 100 | Provider clearing 1,080 |
| *Or* 300 of the table refunded after release (BR-08) | Seller balance 270; commission income 30 | Provider clearing 300 |

After payout, 100 remains in provider clearing: the marketplace's commission.

## 6. API outline

REST with JSON under `/api/v1`. Lists use cursor paging. Creating a checkout, accepting a quote and deciding a claim require an `Idempotency-Key` header. Errors follow RFC 9457 (problem details).

| Area | Endpoints |
|---|---|
| Accounts | `POST /auth/register`, `POST /auth/login`, `GET/PATCH /me`, `/me/addresses`, `POST /seller-applications` |
| Discovery | `GET /search?q=&type=&category=&lat=&lng=`, `GET /listings/{id}`, `GET /listings/{id}/slots?from=&to=&address=`, `GET /sellers/{id}`, `POST /listings/{id}/report` |
| Buying | `GET /cart`, `POST/PATCH/DELETE /cart/items`, `POST /checkouts` (for the cart or for one due quote stage), `GET /checkouts/{id}` |
| Orders | `GET /orders`, `GET /orders/{id}`, `POST /order-items/{id}/accept`, `/cancel`, `/reschedule`, `/claims`, `/review`, `GET /listings/{id}/reviews` |
| Quotes | `POST /quote-requests`, `GET /quote-requests/{id}`, `POST /quotes/{id}/accept`, `/reject` |
| Seller | `/seller/listings`, `/seller/crews`, `/seller/delivery-zones`, `POST /seller/order-items/{id}/confirm`, `/decline`, `/start`, `/fulfil`, `/seller/deliveries`, `/seller/quote-requests`, `POST /seller/quotes`, `GET /seller/balance`, `/seller/payouts`, `GET /seller/reviews`, `POST /seller/reviews/{id}/reply`, `/report` |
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

### Theme

Taken from the carpenter's workshop: chalk-line blue, tape-measure yellow and plain white. Blue is opposite orange on the colour wheel, so it makes wood stand out. The values are defined once, as CSS variables, in [`site/theme.css`](../site/theme.css), which every page uses.

| Part | Value | Use |
|---|---|---|
| Blue | `#1d3fae` | Main colour, links, large areas |
| Deep blue | `#142c7d` | The seller section |
| Pale blue | `#e6ebfa` | Quiet backgrounds, space around photos |
| Yellow | `#ffd02e` | Main buttons and the tape measure only, always with dark text |
| Ink and grey | `#17191f`, `#555b68` | Text |
| Font | Archivo, wider for headings | Host it with the site at launch |
| Corners | 4 px | Buttons, photos and fields |

- Text and background pairs meet the 4.5 to 1 contrast of WCAG 2.1 AA (NFR-09).
- Listing photos are shown whole on pale blue, never cropped, so buyers see the full piece.
- The tape measure is the only ornament. Use it once per page.
- The site icon ([`site/favicon.svg`](../site/favicon.svg)) is a white chair on the main blue, with the tape measure as its seat. The marks on the tape are left out below 48 px, where they would blur.

### Page designs

These are working drafts with sample content. They do not call the API yet. Every page is in English, French and Simplified Chinese: [`site/lang.js`](../site/lang.js) holds the language choice, and [`site/lang-fr.js`](../site/lang-fr.js) and [`site/lang-zh.js`](../site/lang-zh.js) hold the texts. The sample shop settings are kept in the browser by [`site/shops.js`](../site/shops.js), the sample cart by [`site/cart.js`](../site/cart.js), the sample orders by [`site/orders.js`](../site/orders.js) and, for sellers, [`site/seller.js`](../site/seller.js), the sample listings by [`site/listings.js`](../site/listings.js), the sample messages by [`site/chats.js`](../site/chats.js), the sample reviews by [`site/reviews.js`](../site/reviews.js), and the sample accounts by [`site/account.js`](../site/account.js), which never stores or checks a password; buyer and seller pages share them. Card fields are left out on purpose: they belong to the payment provider's own form (FR-60). The 10% commission, and which sample sellers charge VAT, are examples (Q7).

| Page | File | What it settles |
|---|---|---|
| Home | [`site/index.html`](../site/index.html) | Search first, then furniture, services, payment protection and selling |
| Search results | [`site/search.html`](../site/search.html) | Furniture and services in one list, each with a type label (FR-20). Filters for price, size, type, material, condition, rating and place, and sorting (FR-21). With a place set, each result says if the seller delivers or works there and the delivery cost, and those that cannot are listed last (FR-22). The page address holds the search, so it can be shared |
| Product | [`site/product.html`](../site/product.html) | Size beside the price, delivery cost before the cart, and a scale drawing that checks width, depth and height against the buyer's free space. One page serves every approved product (`?id=`), with its sizes, stock or making time, and cancellation and return terms by type (BR-09 to BR-11). A listing that is not approved, or is paused, is shown as not for sale (BR-01) |
| Service booking | [`site/service.html`](../site/service.html) | Address first, then day and time, with a summary that stays in view on wide screens. Changing the address clears the chosen time. One page serves every approved service (`?id=`). It refuses an address outside the area served (FR-22), and hides times that overlap another job of the same carpenter |
| Sign in, sign up, reset | [`site/sign-in.html`](../site/sign-in.html) | Email and password, with a confirmed email before the first sign-in (FR-01). The cart and the page the buyer wanted are kept. Sign-in, sign-up and reset never reveal whether an email has an account |
| Account | [`site/account.html`](../site/account.html) | Details, addresses, password, download of personal data and deletion (FR-02) |
| Become a seller | [`site/sell.html`](../site/sell.html) | Four steps: person or business, what buyers see, identity check, payout details (FR-03, UC-07). Papers and bank details are typed into the providers' own forms. Then a status page for waiting, one more paper, approved, not approved and suspended (FR-04) |
| Messages | [`site/messages.html`](../site/messages.html) | One list for buyers and one for sellers, newest first, with unread messages marked (FR-70) |
| Conversation | [`site/chat.html`](../site/chat.html) | One conversation per listing or per order, opened from either. Text, photos and ready-made messages that each person reads in their own language. Contact details are hidden before an order (BR-21), and a conversation can be reported (FR-76) |
| Cart | [`site/cart.html`](../site/cart.html) | Items grouped by seller, each with one delivery or collection choice (FR-30, BR-07) |
| Checkout | [`site/checkout.html`](../site/checkout.html) | Address and cost per seller first; the 15-minute hold starts only when payment opens (FR-32, FR-34, BR-02). The buyer chooses MTN Mobile Money, Orange Money or card. Covers no delivery to an address, a refused payment and an expired hold |
| Order confirmation | [`site/confirmation.html`](../site/confirmation.html) | One order per seller (FR-33), and what happens next for furniture and for bookings (BR-03) |
| Orders | [`site/orders.html`](../site/orders.html) | Orders that need the buyer come first: to accept, late, or with an offer to answer |
| Order | [`site/order.html`](../site/order.html) | The history of each item and where its money is (FR-55, BR-06). Accepting and cancelling first show exactly what will be paid or refunded (BR-07, BR-09, BR-10) |
| Report a problem | [`site/problem.html`](../site/problem.html) | Offers only the reasons and outcomes allowed for that item today (BR-11, BR-12, BR-20), then freezes the money (UC-05) |
| Write a review | [`site/review.html`](../site/review.html) | A rating from 1 to 5 and an optional comment (FR-71, BR-15, BR-23), opened from a finished item in the order. A low rating also points to reporting a problem, because a review does not refund anything. Listing pages show the average, how many gave each rating, and the comments |
| Seller: your work | [`site/seller.html`](../site/seller.html) | One list for orders and bookings, sorted by what needs doing first. Late work is at the top |
| Seller: one item | [`site/seller-order.html`](../site/seller-order.html) | The next action stays at the bottom of the phone screen. Covers confirming or declining (FR-50, BR-03), sending, proof of delivery by code or photo (FR-52), finishing with photos (FR-54), cancelling (BR-12) and answering a problem (UC-05, BR-19) |
| Seller: reviews | [`site/reviews.html`](../site/reviews.html) | Reviews without an answer come first. The seller answers once (FR-71), or reports a review to support (FR-76) |
| Seller: shop settings | [`site/shop-settings.html`](../site/shop-settings.html) | Town, delivery prices and towns, pickup (FR-51, BR-22), working hours and days off (FR-14), and the towns for jobs. The parts a seller does not use are folded away. Unsaved changes are kept, and booked jobs that now fall outside the hours are listed after saving |
| Seller: listings | [`site/listings.html`](../site/listings.html) | Grouped by [listing state](02-requirements-model.md#listing): not finished, being checked, for sale, paused. Pause, resume, archive (FR-10) and the reviewer's request for a change (FR-17) |
| Seller: add or edit a listing | [`site/listing-edit.html`](../site/listing-edit.html) | One short step per screen, saved as the seller types: photos, description, size (furniture only), price, check. Furniture records type, size, weight, material, assembly and versions (FR-11, FR-12); a service records a fixed price, duration, area and what is included (FR-13) |

Choices made in these pages that the requirements do not settle yet:

- When a seller agrees to repair, replace or set a new date, the buyer confirms it is done before the money is released.
- A refund for a faulty or missing order includes the delivery charge. A return because the buyer changed their mind does not.
- A job can be started from one hour before its booked time.
- Changes to a listing that is already for sale go live when the seller saves them, without a new check. Orders already placed keep the old details.
- Each seller sets three delivery prices: near them, the rest of the South West Region, and the rest of Cameroon. In each zone they can untick towns they do not go to, and a price of 0 means free delivery. The cart shows "From" until the buyer gives a town.
- New settings apply at once to what buyers see. Orders and bookings already made do not change. A booking still in a cart is removed if the seller closes that time.
- A seller has one opening and one closing time per day, and one crew. The `working_hours` table already allows a lunch break and more crews.
- Start times follow one another from opening time. They are at least one hour apart, and further apart for longer jobs.
- Pickup hours are the working hours. The buyer and the seller still agree the day.
- Towns are chosen from a list. For a town we do not know, checkout asks the buyer to check the spelling and uses the price for the rest of Cameroon.
- A refund goes back to the mobile money account or card that paid.
- What people type in a message is shown as typed, in the language they wrote it in. Only ready-made messages are translated. Automatic translation would need an outside service.
- Before an order, the seller sees the buyer's first name and one letter of the family name.
- A phone number inside a photo is not detected. Reports and support handle that case.
- A review appears at once. Contact details are refused before it is sent. Support can hide a review, but a low rating alone is no reason to.
- A reported review stays on the site until support decides.
- The rating of a listing is the plain average of its reviews. A listing without reviews says so.
- The seller has no time limit to answer a review.
- When an account is deleted, its reviews stay, without the name.
- When an account is deleted, its questions about listings are erased. Messages about orders stay with the payment records, without the name.
- A seller writes a listing in one language, and it is shown as written. Only the sample listings are translated.
- Emails use the language the user chose last.
- Where a text needs a minimum length, a Chinese character counts as two letters.
- The drafts look up each English text in a list. The [web app](../web/README.md) gives each text a key and each language its own web address, such as `/fr/search`, so that search engines can find all three. Until launch it asks search engines to stay away, because the listings are samples.
- The published drafts count visits and loading speed with Vercel ([`site/visits.js`](../site/visits.js)). Only the page address and the listing number are sent, never order numbers or search words. The real site should name this in its privacy notice.
- VAT is shown only for sellers who must charge it.
- Browsing and the cart need no account. Checkout, orders and the seller pages do.
- Passwords need at least 10 characters and no special mix, and are checked against known leaked passwords. The confirmation link works for 24 hours, and the reset link for 1 hour. Both work once.
- An account cannot be deleted while it has an unfinished order or an open shop.
- A new seller can prepare drafts while waiting, but can send them for checking only after approval. A rejected seller gets a reason; applying again is not designed.
- A buyer can order up to 20 of a made-to-order product at once, because it has no stock to limit it.
- Search leaves out versions that are sold out. The size and price filters look at each version, and the result shows a version that matches.
- Each version of a product can have its own size and weight (`variant` in the [data model](04-data-model.md)).

Custom work requests and add-ons, such as assembly with a product, are phase 2 and do not appear on these pages.

## 8. Security and privacy

| Risk | Measure |
|---|---|
| Reading another user's order or messages | Every query is limited to the buyer or seller in the session; tests cover cross-account access on each endpoint |
| Account theft leading to diverted payouts | Second factor to change payout details, notice to the old contact, 48-hour payout pause |
| Card data exposure | Provider-hosted form; the system stores only references |
| Forged webhooks | Signature check, then deduplication by event ID |
| Fake sellers | Identity check, manual approval, payout only after inspection window |
| Fake reviews | Only completed purchases can be reviewed, once per item (BR-15). Sellers cannot review themselves (BR-18) |
| Deals moved off the platform | Contact details in messages are masked until an order is paid (BR-21); protection terms are explained to buyers |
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
| 1 | Project skeleton, sign-in, roles, automated tests and deployment. The web skeleton and its first tests exist; sign-in needs the API and a hosted database | |
| 2 | Seller application and approval; product listings; categories | 1 |
| 3 | Search, listing and seller pages. The search and listing pages exist, with sample listings instead of the API | 2 |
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
| Too few sellers or buyers at launch | Start around Mutengene, Tiko, Buea and Limbe with a few categories, recruiting sellers first |
| Mobile money accounts have limits that a large order may exceed | Ask the providers for their limits; offer card, or a deposit and balance |
| A mobile money payment is confirmed on the phone, so the answer can come late or never | Treat it as pending until the provider answers, and refund it if the hold has ended |
| Bulky-item returns cost more than the item is worth | Clear dimensions and photos; partial refund as an alternative to return |
| Combining products and services slows the first release | Steps 5 and 6 are independent, so either can be built first or dropped from the first launch |
