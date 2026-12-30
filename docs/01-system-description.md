# 1. System description

**Status:** draft for review. The repository contained no code or earlier documents when this was written, so everything here is a proposal, not a description of an existing system.

## 1. Purpose

Furniture Market connects people who need furniture, or work done on furniture, with the businesses and craftspeople who provide it. The marketplace does not own stock or employ tradespeople. It provides the storefront, takes payment, holds the money until the buyer has received what they paid for, and earns a commission.

**Problems it addresses**

| For | Problem | What the system offers |
|---|---|---|
| Buyers | Furniture and the services around it (delivery, assembly, repair) are bought in separate places, from sellers who are hard to vet | One place to find, compare, buy and book, with verified sellers and protected payment |
| Product sellers | Reaching customers online means building a shop and handling payments and bulky delivery | A ready storefront, order management and delivery-zone pricing |
| Service providers | Work comes by word of mouth; quoting and collecting payment is informal | Bookable services, structured quotes, staged payment |

## 2. What can be sold

| | Type | Example | How it is bought |
|---|---|---|---|
| Product | Ready stock | Dining table in oak or walnut | Add to cart; stock is tracked per variant |
| Product | Made to order | Sofa built in a chosen fabric | Add to cart; the seller states a lead time |
| Product | Pre-owned | Used wardrobe | Add to cart; a single unit with a condition grade |
| Service | Fixed price | Flat-pack assembly, sofa cleaning | Choose a time slot, then pay |
| Service | By quote | Custom carpentry, reupholstery, interior design | Send a request, receive a quote, accept, pay in stages |

A fixed-price service can also be offered as an **add-on** to a product, for example "add assembly" on a wardrobe.

Products and services differ in how they are priced, delivered and scheduled. They share search, checkout, payment protection, reviews and disputes. The design is built around that split.

## 3. Users

| Actor | Description | Main goals |
|---|---|---|
| Visitor | Not signed in | Browse, search, compare |
| Buyer | Registered customer | Buy, book, request quotes, track, return, review |
| Seller | Verified business or individual offering products, services or both | List, fulfil, quote, get paid |
| Seller staff | Works under a seller's account with limited permissions | Handle orders and bookings |
| Support agent | Marketplace employee | Help users, resolve disputes |
| Administrator | Marketplace employee | Verify sellers, moderate, set commission, oversee finance |

One person can be both buyer and seller with the same login.

## 4. System context

```mermaid
flowchart LR
  buyer([Buyer / Visitor])
  seller([Seller / Staff])
  ops([Support / Administrator])
  fm[["Furniture Market"]]
  pay[Payment provider]
  idv[Identity verification]
  msg[Email / SMS provider]
  map[Maps and geocoding]
  car[Delivery carriers]

  buyer -->|search, buy, book| fm
  seller -->|list, fulfil, quote| fm
  ops -->|moderate, resolve, configure| fm
  fm <-->|charges, refunds, payouts| pay
  fm <-->|seller checks| idv
  fm -->|notifications| msg
  fm <-->|address to location| map
  fm <-.->|tracking, later phase| car
```

## 5. How it works

This describes the complete system. Add-ons and quoted work arrive in phase 2 (see [scope](#6-scope)).

**Buying a product.** The buyer searches, chooses a variant, sees the delivery cost for their address, optionally adds assembly, and pays once even if the cart spans several sellers. Each seller receives their own order. After delivery the buyer has three days to report a problem; then the money is released to the seller.

**Booking a fixed-price service.** The buyer enters an address, sees the slots of a provider who covers it, and pays. The provider does the work and marks it done. The buyer confirms, or the same three-day window passes.

**Commissioning quoted work.** The buyer describes the job with photos and measurements and sends it to up to five providers. Providers ask questions and send quotes, optionally split into stages. Accepting a quote creates an order; each stage is paid before it starts and released when it is accepted.

**When something goes wrong.** The buyer opens a return or dispute against the specific item. Money not yet released is frozen until it is settled.

## 6. Scope

| Phase | Contents |
|---|---|
| **1. First release** | Accounts, seller verification, product and fixed-price service listings, search, cart, checkout, bookings, orders, seller-managed delivery and pickup, messaging, reviews, returns and disputes, payouts, admin tools |
| **2. Next** | Quote requests and staged payment, assembly add-ons, seller staff accounts, coupons, wish lists, seller analytics |
| **3. Later** | Carrier integration, mobile apps, multiple currencies and languages, room visualisation, featured listings |

**Out of scope:** holding own stock, running a delivery fleet, buyer credit, auctions, and property or tool rental.

If quoted work is the main reason for the marketplace, move quotes into phase 1. The data model already allows for it.

## 7. Assumptions and open questions

The documents proceed on the assumptions below. The first four change the design most if they are wrong.

| # | Question | Assumed here |
|---|---|---|
| Q1 | Which country or countries at launch? This drives payment provider, tax, consumer law and seller checks | One country, one currency |
| Q2 | Who holds the buyer's money until release? | A licensed payment provider with marketplace support, never the marketplace's own bank account |
| Q3 | Is quoted work needed at launch? | No, phase 2 |
| Q4 | May private individuals sell, or only registered businesses? | Both, with different verification |
| Q5 | Revenue model? | Commission per sale, by category; no listing or subscription fees |
| Q6 | Who delivers bulky items? | The seller, or the buyer collects |
| Q7 | Who issues tax invoices and collects tax? | The seller is the seller of record; needs an accountant's confirmation |
| Q8 | Expected size in year one? | 1,000 sellers, 50,000 listings, 100,000 buyers, 500 orders a day |
| Q9 | Is cash on delivery required? | No; it would bypass payment protection |

## 8. Success measures

| Measure | Why it matters |
|---|---|
| Share of searches that lead to a listing view | Buyers find relevant supply |
| Completed orders per month, products and services separately | Core activity on both sides |
| Share of product orders that include a service | Tests the reason for combining the two |
| Dispute rate per 100 completed items | Trust |
| Time from seller sign-up to first sale | Seller retention |

## 9. Glossary

These terms are used with the same meaning in all three documents.

| Term | Meaning |
|---|---|
| Listing | A product or service offered by a seller |
| Variant | A purchasable version of a product, such as "oak, 180 cm" |
| Add-on | A service offered together with a product |
| Checkout | One payment event by a buyer; may cover items from several sellers |
| Order | What one buyer agreed with one seller |
| Order item | One line of an order: product, service, quote stage or delivery charge. Status and money are tracked at this level |
| Crew | A bookable person or team of a seller |
| Booking | A crew reserved for a time period at an address |
| Quote request | A buyer's description of a job |
| Quote | A seller's priced response, made of one or more stages |
| Inspection window | Three days after fulfilment in which the buyer can report a problem before money is released |
| Release | Moving held money to the seller's balance, less commission |
| Payout | Transfer of a seller's balance to their bank |
