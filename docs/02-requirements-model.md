# 2. Requirements model

Builds on the [system description](01-system-description.md) and uses its glossary.

**Priority:** M = must, S = should, C = could. **Phase** refers to the [scope table](01-system-description.md#6-scope).

## 1. Functional requirements

### Accounts and sellers

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-01 | A visitor can register and sign in with a verified email address, and reset a forgotten password | M | 1 |
| FR-02 | A user can manage their profile and saved addresses, export their data and request account deletion | M | 1 |
| FR-03 | A user can apply to become a seller as a business or an individual, submitting identity and payout details | M | 1 |
| FR-04 | An administrator can approve, reject with a reason, suspend and reinstate a seller | M | 1 |
| FR-05 | A seller has a public page showing description, ratings, listings and area served | M | 1 |
| FR-06 | A seller can invite staff and limit them to orders, listings or finance | S | 2 |

### Listings

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-10 | A seller can create, edit, pause and archive a listing with category, description, photos and price | M | 1 |
| FR-11 | A product listing records type (ready stock, made to order, pre-owned), dimensions, weight, materials and assembly needs | M | 1 |
| FR-12 | A product can have variants, each with its own price and stock; made-to-order variants have a lead time instead of stock | M | 1 |
| FR-13 | A service listing is fixed price (or by quote, from phase 2), with duration, area served and what is included | M | 1 |
| FR-14 | A seller can set working hours and time off for each crew | M | 1 |
| FR-15 | A seller can attach their own fixed-price services to their products as add-ons | S | 2 |
| FR-16 | An administrator can manage categories and their attributes | M | 1 |
| FR-17 | An administrator can review, reject or take down a listing; any user can report one | M | 1 |

### Discovery

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-20 | Anyone can search products and services by keyword and browse by category | M | 1 |
| FR-21 | Results can be filtered by price, type, dimensions, material, condition, rating and location, and sorted | M | 1 |
| FR-22 | Given an address, results and listing pages show whether the seller delivers or works there, and the delivery cost | M | 1 |
| FR-23 | A buyer can save listings to a wish list | C | 2 |

### Buying products and booking services

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-30 | A buyer can keep products and booked services from several sellers in one cart | M | 1 |
| FR-31 | A buyer can choose a free time slot for a fixed-price service | M | 1 |
| FR-32 | Checkout shows the full cost, including delivery and tax, per seller before payment | M | 1 |
| FR-33 | One payment covers the whole cart and creates one order per seller | M | 1 |
| FR-34 | Stock and slots are held during checkout and freed if payment is not completed | M | 1 |
| FR-35 | A buyer can apply a coupon | C | 2 |

### Quotes

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-40 | A buyer can send a quote request with description, photos, measurements, address and budget to selected sellers | M | 2 |
| FR-41 | A seller can decline, ask questions, or send a quote with stages and an expiry date | M | 2 |
| FR-42 | A buyer can compare quotes, and accept or reject each | M | 2 |
| FR-43 | Accepting a quote creates an order with one item per stage | M | 2 |
| FR-44 | A seller can propose a change to agreed work as a new quote on the same order, which the buyer must accept | S | 2 |

### Fulfilment

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-50 | A seller can confirm or decline a product order | M | 1 |
| FR-51 | A seller can set delivery zones with prices, choose the towns in each, and offer pickup. A seller with furniture for sale must offer at least one of the two | M | 1 |
| FR-52 | A seller can schedule delivery, ship in parts and record proof of delivery | M | 1 |
| FR-53 | A buyer or seller can reschedule or cancel a booking within the rules | M | 1 |
| FR-54 | A seller can mark a service or stage done with photos; the buyer can accept it or report a problem | M | 1 |
| FR-55 | Both parties can see the status and history of each order item | M | 1 |
| FR-56 | Carrier tracking updates the order automatically | C | 3 |

### Money

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-60 | Payments are taken through a payment provider, by MTN Mobile Money, Orange Money or card; card data and mobile money PINs never reach the system | M | 1 |
| FR-61 | Buyer money is held until release and then credited to the seller less commission | M | 1 |
| FR-62 | Sellers are paid out on a schedule and can see balance, fees and statements | M | 1 |
| FR-63 | Full and partial refunds can be made per order item | M | 1 |
| FR-64 | An administrator can set commission by category | M | 1 |
| FR-65 | Internal records are reconciled with the payment provider daily, and differences are reported | M | 1 |

### Trust and communication

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| FR-70 | Buyers and sellers can exchange messages and photos about a listing, order or request | M | 1 |
| FR-71 | A buyer can review an item after completion; the seller can reply once | M | 1 |
| FR-72 | A buyer can request a return with a reason and photos | M | 1 |
| FR-73 | A buyer can open a dispute; both sides submit evidence and a support agent decides | M | 1 |
| FR-74 | Users are notified by email of events that need action or change an order | M | 1 |
| FR-75 | Staff actions on users, listings and money are recorded in an audit log | M | 1 |
| FR-76 | A buyer or seller can report a conversation to support, and a seller can report a review of their work | M | 1 |

## 2. Business rules

Numeric values are proposed defaults and should be configurable.

| ID | Rule |
|---|---|
| BR-01 | Only an approved seller's listings are visible or purchasable. Suspension hides listings and pauses payouts; existing orders continue under support supervision |
| BR-02 | Stock and slots are held for 15 minutes at cart checkout. Quote stages are not subject to this limit; see BR-14 |
| BR-03 | A seller must confirm a product order within 2 working days, or it is cancelled and refunded in full. Fixed-price bookings and quote stages are confirmed automatically, because the seller already published the slot or agreed the quote. A delivery charge is confirmed with the first product it covers |
| BR-04 | A crew cannot have two overlapping bookings |
| BR-05 | Prices, commission rate, tax and terms are copied to the order at purchase; later changes never affect it |
| BR-06 | Money is released per order item, when the buyer accepts it or 3 days after fulfilment, whichever is first. An open return or dispute stops the clock |
| BR-07 | The delivery charge is its own order item, one per order. It covers every product in that order, and is released once all of them that were not cancelled are fulfilled and past inspection. If all of them are cancelled, it is refunded |
| BR-08 | Commission applies to products, services and quote stages, not to delivery charges or tax. On a partial refund, commission is reduced in the same proportion |
| BR-09 | A buyer may cancel free of charge until a ready-stock or pre-owned item is dispatched, until work starts on a quote stage, or until 24 hours before a booking. Later booking cancellations cost 50% of the price, which is released to the seller less commission |
| BR-10 | Made-to-order items cannot be cancelled free of charge once production starts, or returned unless faulty or not as described |
| BR-11 | Other products can be returned within 15 days of delivery. The buyer pays return transport unless the item is faulty or not as described. **Cameroon's consumer law overrides BR-09 to BR-11**; 15 days follows the right to withdraw reported for its e-commerce law (2010/021), which a lawyer must confirm |
| BR-12 | If the seller cancels, or does not turn up, the buyer is refunded in full including delivery |
| BR-13 | A quote request goes to at most 5 sellers. A quote is valid for 14 days unless it says otherwise. Accepting one closes the request and the other quotes. An expired quote is renewed by sending a new one; a seller has at most one open quote per request. A change quote (FR-44) belongs to the existing order and does not reopen the request |
| BR-14 | A quote has 1 to 5 stages. Each is paid before its work starts and released separately. If a stage is unpaid 14 days after it falls due, the seller may cancel the remaining stages |
| BR-15 | Only the buyer of a completed item can review it, once, within 60 days |
| BR-16 | An add-on is cancelled and refunded if its product is cancelled. Its slot must be after the expected delivery date, and is moved free of charge if delivery is late |
| BR-17 | If a refund follows release, the seller's share is taken from their balance, which may become negative; payouts stop until it recovers |
| BR-18 | A seller cannot buy from or review themselves |
| BR-19 | A seller has 3 days to answer a return or dispute; without an answer a support agent decides on the evidence available |
| BR-20 | An item that is faulty, or not as described or agreed, can be disputed up to 30 days after fulfilment, even if the money has been released |
| BR-21 | Phone numbers, email addresses and links in messages are hidden until the buyer has paid for an order with that seller. Only the hidden form is stored |
| BR-22 | Everyone sees the town a seller works from. Only a buyer who has paid for an order to collect sees the exact pickup place |
| BR-23 | A review or a reply cannot contain phone numbers, email addresses or links, and cannot be changed after it is sent. It shows the buyer's first name and one letter of the family name |

## 3. Quality requirements

Targets are proposals based on the size assumed in Q8.

| ID | Quality | Requirement |
|---|---|---|
| NFR-01 | Performance | 95% of search and listing requests answered by the server within 500 ms at 100 requests a second |
| NFR-02 | Performance | Listing pages show main content within 2.5 s on a mid-range phone over 4G |
| NFR-03 | Availability | 99.5% monthly for browsing and checkout |
| NFR-04 | Correctness | No stock or slot is sold twice, even with simultaneous buyers |
| NFR-05 | Correctness | Every money movement is recorded once and balances; a repeated request or webhook never charges, refunds or pays twice |
| NFR-06 | Recovery | At most 5 minutes of data lost and 4 hours of downtime after a database failure; restore tested quarterly |
| NFR-07 | Security | OWASP ASVS level 2; second factor for staff and for changing payout details |
| NFR-08 | Privacy | Personal data is encrypted in transit and at rest; a buyer's full address is shown to a seller only once an item of the order has been paid |
| NFR-09 | Accessibility | WCAG 2.1 AA for buyer and seller pages |
| NFR-10 | Usability | A first-time seller can publish a simple product in under 10 minutes on a phone |
| NFR-11 | Scale | Ten times the assumed volume without redesign |
| NFR-12 | Operability | Failed payments, payouts, background jobs and reconciliation differences raise an alert |
| NFR-13 | Local use | Prices in whole CFA francs, dates and times in Cameroon time (UTC+1), phone numbers with +237, and addresses given as quarter, landmark and town, without a postcode |
| NFR-14 | Languages | Every page and email is available in English, French and Simplified Chinese. The first visit follows the browser's language, and the user can change it on every page |

## 4. Use case model

```mermaid
flowchart LR
  V([Visitor])
  B([Buyer])
  S([Seller])
  A([Support / Admin])

  subgraph Market[Furniture Market]
    U1(UC-01 Search and compare)
    U2(UC-02 Buy products)
    U3(UC-03 Book a service)
    U4(UC-04 Commission quoted work)
    U5(UC-05 Return or dispute an item)
    U6(UC-06 Review an item)
    U7(UC-07 Become a seller)
    U8(UC-08 Manage listings and availability)
    U9(UC-09 Fulfil an order)
    U10(UC-10 Receive payouts)
    U11(UC-11 Moderate sellers and listings)
  end

  V --- U1
  B --- U1
  B --- U2
  B --- U3
  B --- U4
  B --- U5
  B --- U6
  S --- U4
  S --- U5
  S --- U7
  S --- U8
  S --- U9
  S --- U10
  A --- U5
  A --- U11
```

The use cases with the most risk are detailed below. UC-01, UC-06, UC-08, UC-10 and UC-11 are covered by their requirements.

### UC-02 Buy products

- **Actor:** buyer. **Precondition:** signed in, cart not empty.
- **Outcome:** one paid order per seller; stock reduced; money held.

1. Buyer opens checkout and chooses an address.
2. System checks price, stock and delivery coverage, and shows the cost per seller.
3. Buyer chooses delivery or pickup for each seller and confirms.
4. System holds stock and opens the payment form.
5. Buyer pays; the payment provider confirms.
6. System marks the items paid and notifies the buyer and each seller.
7. Each seller confirms.

| At | Alternative | Result |
|---|---|---|
| 2 | Price or stock has changed | The change is shown and the buyer must confirm again |
| 2 | A seller does not deliver there | Buyer chooses pickup, another address, or removes the item |
| 5 | Payment fails | The hold remains until it expires; buyer can retry |
| 5 | Payment succeeds after the hold expired | The order proceeds if the stock is still available, otherwise it is refunded automatically |
| 7 | Seller declines or does not answer | Items are cancelled and refunded (BR-03); other sellers' orders continue |

### UC-03 Book a service

- **Actor:** buyer. **Outcome:** crew booked; money held.

1. Buyer enters the address of the work.
2. System confirms it is in the service area and shows free slots.
3. Buyer picks a slot, adds notes and pays as in UC-02.
4. System confirms the booking to both parties and sends a reminder the day before.
5. Seller does the work and marks it done with photos.
6. Buyer accepts, or the inspection window passes; money is released.

| At | Alternative | Result |
|---|---|---|
| 3 | Another buyer takes the slot first | Fresh slots are shown; nothing is charged |
| 4 | Either party reschedules | New slot from availability; free until 24 hours before |
| 4 | Buyer cancels late | 50% is kept for the seller (BR-09) |
| 5 | Seller does not turn up | Full refund (BR-12) |

### UC-04 Commission quoted work

*Phase 2.*

- **Actors:** buyer, seller. **Outcome:** staged order agreed; first stage paid.

1. Buyer describes the job and selects up to five sellers.
2. Each seller sees the job and general area, not the full address.
3. Seller asks questions if needed, then sends a quote with stages.
4. Buyer compares quotes and accepts one.
5. System creates the order, closes the request and asks for the first stage payment.
6. For each stage: buyer pays, seller does the work and marks it done, buyer accepts, money is released.

| At | Alternative | Result |
|---|---|---|
| 3 | No seller responds within 5 days | Buyer is told and may replace the sellers who have not answered, within the limit of 5 |
| 4 | Quote has expired | Buyer can ask the seller to send a new one |
| 6 | The job changes | Seller sends a change quote on the same order (FR-44) |
| 6 | A stage is unpaid 14 days after it falls due | Seller may cancel the remaining stages; paid stages stand |

### UC-05 Return or dispute an item

- **Actors:** buyer, seller, support agent. **Outcome:** item refunded, partly refunded, replaced, or the claim rejected.

1. Buyer selects the order item and gives a reason, photos and the desired outcome.
2. System freezes release of money for that item.
3. Seller responds within 3 days: accept, offer an alternative, or refuse.
4. If they agree, the return takes place where needed and the refund is made.
5. If they do not, the buyer escalates; a support agent reviews the evidence, messages and order record, and decides.
6. System carries out the decision, records it and notifies both.

| At | Alternative | Result |
|---|---|---|
| 1 | Outside the time allowed | Request is refused with an explanation and a link to support |
| 2 | Money already released | The refund is recovered from the seller's balance (BR-17) |
| 3 | Seller does not respond | Goes to the support agent (BR-19) |

### UC-07 Become a seller

1. User enters business or personal details, area served and payout details.
2. System sends the identity check to the provider.
3. User may prepare draft listings while waiting.
4. Administrator reviews the result and approves. Drafts can now be published.

If the check fails or is inconclusive, the administrator asks for more documents or rejects with a reason.

### UC-09 Fulfil an order

1. Seller opens the order and confirms it.
2. For made-to-order items, seller marks production started.
3. Seller agrees a delivery or pickup date with the buyer.
4. Seller delivers and records proof: signature, code or photo.
5. System starts the inspection window for each delivered item.

If only part of the order is delivered, only those items move forward. If delivery fails because the buyer is absent, the seller reschedules and may charge again for delivery as published in their terms.

## 5. Conceptual model

Business concepts only; every table is in the [data model](04-data-model.md).

```mermaid
classDiagram
  class Seller
  class Buyer
  class Listing {
    <<abstract>>
  }
  class Product
  class Service
  class Variant
  class Crew
  class QuoteRequest
  class Quote
  class Stage
  class Order
  class OrderItem
  class Booking
  class Delivery
  class Review
  class Claim

  Seller "1" --> "*" Listing : offers
  Listing <|-- Product
  Listing <|-- Service
  Product "1" *-- "1..*" Variant
  Product "*" --> "*" Service : add-on
  Seller "1" --> "*" Crew
  Buyer "1" --> "*" QuoteRequest : sends
  QuoteRequest "*" --> "1..5" Seller : sent to
  QuoteRequest "1" --> "*" Quote : receives
  Seller "1" --> "*" Quote : writes
  Quote "1" *-- "1..5" Stage
  Buyer "1" --> "*" Order : places
  Seller "1" --> "*" Order : fulfils
  Order "1" *-- "1..*" OrderItem
  OrderItem "0..1" --> "*" Booking : scheduled as
  Crew "1" --> "*" Booking
  Delivery "*" --> "1..*" OrderItem : carries
  OrderItem "1" --> "0..1" Review
  OrderItem "1" --> "*" Claim : return or dispute
```

## 6. State models

### Order item

The most important state model: it governs both fulfilment and money.

```mermaid
stateDiagram-v2
  [*] --> planned : later quote stage
  [*] --> awaiting_payment : checkout started
  planned --> awaiting_payment : stage due
  planned --> cancelled : order ended early
  awaiting_payment --> paid : payment confirmed
  awaiting_payment --> cancelled : hold expired or stage unpaid
  paid --> confirmed : seller confirms or auto-confirm
  paid --> cancelled : declined, timed out or buyer cancels
  confirmed --> in_progress : production, dispatch or work starts
  confirmed --> cancelled : cancelled within the rules
  confirmed --> disputed : overdue or no-show
  in_progress --> fulfilled : delivered or marked done
  in_progress --> cancelled : seller cancels
  in_progress --> disputed : overdue or not delivered
  fulfilled --> completed : accepted or 3 days pass
  fulfilled --> disputed : problem reported
  disputed --> completed : rejected, put right or partly refunded
  disputed --> refunded : full refund
  completed --> disputed : late claim, within time allowed
  completed --> [*]
  cancelled --> [*]
  refunded --> [*]
  classDef unpaid fill:#eeeeee,stroke:#777777,color:#222222
  classDef held fill:#fdeec4,stroke:#a87400,color:#222222
  classDef frozen fill:#f8d9d3,stroke:#b0402c,color:#222222
  classDef released fill:#d7ecdf,stroke:#2f7d57,color:#222222
  class planned,awaiting_payment,cancelled,refunded unpaid
  class paid,confirmed,in_progress,fulfilled held
  class disputed frozen
  class completed released
```

Colours show the money: yellow = held, red = disputed (frozen, or recovered from the seller if already released), green = released to the seller, grey = not yet paid or returned to the buyer.

- Money is **held** from `paid` until `completed`, when it is released.
- Cancelling a paid item always triggers a refund, less any cancellation charge, which is released to the seller (BR-09).
- The hold applies to cart checkouts only. If a checkout for a quote stage expires, the stage stays in `awaiting_payment` and the buyer can open a new checkout until the limit in BR-14.
- If a hold expires but payment had already succeeded, the item moves to `paid`, or is cancelled and refunded if it is no longer available.
- `disputed` covers both returns and disputes. Partial refunds do not have their own state; they are recorded against the item.
- The status shown for an order is worked out from its items, for example "partly delivered".

### Listing

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> in_review : seller submits
  in_review --> active : approved
  in_review --> draft : changes requested
  active --> paused : seller pauses
  paused --> active : seller resumes
  active --> removed : taken down
  paused --> removed : taken down
  draft --> archived
  active --> archived
  paused --> archived
  archived --> [*]
  removed --> [*]
```

A new seller's first listings are reviewed by a person. Trusted sellers' listings can be approved automatically and checked afterwards.

### Quote

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> sent
  sent --> accepted : buyer accepts
  sent --> rejected : buyer rejects or picks another
  sent --> withdrawn : seller withdraws
  sent --> expired : validity passes
  accepted --> [*]
  rejected --> [*]
  withdrawn --> [*]
  expired --> [*]
```

## 7. Traceability

| Use case | Requirements | Main rules | Design module |
|---|---|---|---|
| UC-01 | FR-05, FR-20 to FR-23 | BR-01 | Catalogue, Search |
| UC-02 | FR-30, FR-32 to FR-35, FR-60 | BR-01 to BR-03, BR-05, BR-18, BR-22 | Ordering, Payments |
| UC-03 | FR-14, FR-31, FR-34, FR-53, FR-54 | BR-04, BR-09, BR-12, BR-16 | Scheduling, Ordering |
| UC-04 | FR-40 to FR-44 | BR-13, BR-14 | Quotes, Ordering |
| UC-05 | FR-63, FR-72, FR-73 | BR-06, BR-10 to BR-12, BR-17, BR-19, BR-20 | Claims, Payments |
| UC-06 | FR-71, FR-76 | BR-15, BR-18, BR-23 | Reviews |
| UC-07 | FR-01 to FR-04, FR-06 | BR-01 | Accounts |
| UC-08 | FR-10 to FR-15 | BR-05 | Catalogue, Scheduling |
| UC-09 | FR-50 to FR-52, FR-54 to FR-56 | BR-03, BR-07, BR-10 | Ordering, Delivery |
| UC-10 | FR-61, FR-62, FR-65 | BR-06 to BR-08, BR-17 | Payments |
| UC-11 | FR-04, FR-16, FR-17, FR-64, FR-75 | BR-01 | Administration |

FR-70 (messages) and FR-74 (notifications) support every use case that involves both parties; both belong to the Messaging module, which also applies BR-21. Quality requirements are traced in the [design model](03-design-model.md#quality-requirements-and-where-they-are-met).
