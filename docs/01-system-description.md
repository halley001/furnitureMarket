# 1. System description

**Status:** draft for review. Only the public pages of the [web app](../web/README.md) exist so far, with sample listings. The rest is a proposal, not a description of an existing system.

## 1. Purpose

Furniture Market is a platform where people can **buy** furniture, **request** custom work, and **use** the services of carpenters. It connects them with the carpenters, workshops and shops who provide these.

It is based in Mutengene and serves the South West Region and Cameroon at large. Prices are in CFA francs (FCFA), and buyers can pay with mobile money.

| Users can | Meaning | Example |
|---|---|---|
| **Buy** | Order a finished or made-to-order product | A wardrobe, a door, a TV unit |
| **Request** (phase 2) | Describe a job and receive quotes from carpenters | Fitted kitchen cabinets for a given room |
| **Use a service** | Book a carpenter for a fixed-price job at a chosen time | Assembly, repair, door fitting |

 The marketplace does not own stock or employ tradespeople. It provides the storefront, takes payment, holds the money until the buyer has received what they paid for, and earns a commission.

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
| Service | Fixed price | Flat-pack assembly, door fitting, furniture repair | Choose a time slot, then pay |
| Service | By quote | Custom carpentry, reupholstery, interior design | Send a request, receive a quote, accept, pay in stages |

A fixed-price service can also be offered as an **add-on** to a product, for example "add assembly" on a wardrobe.

Products and services differ in how they are priced, delivered and scheduled. They share search, checkout, payment protection, reviews and disputes. The design is built around that split.

## 3. Users

| Actor | Description | Main goals |
|---|---|---|
| Visitor | Not signed in | Browse, search, compare |
| Buyer | Registered customer | Buy, book, request quotes, track, return, review |
| Seller | Verified carpenter, workshop or shop (business or individual) offering products, services or both | List, fulfil, quote, get paid |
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
| **2. Next** | Quote requests, staged payment and change quotes, assembly add-ons, seller staff accounts, coupons, wish lists, seller analytics |
| **3. Later** | Carrier integration, mobile apps, more currencies and languages, room visualisation, featured listings |

**Out of scope:** holding own stock, running a delivery fleet, buyer credit, auctions, and property or tool rental.

Requesting custom work is one of the three things the platform is for, but it waits for phase 2 to keep the first release small. Until then, carpenters can sell made-to-order products and fixed-price services. The data model already allows for quotes.

## 7. Assumptions and open questions

The documents proceed on the assumptions below. The first four change the design most if they are wrong.

| # | Question | Assumed here |
|---|---|---|
| Q1 | Which country or countries at launch? This drives payment provider, tax, consumer law and seller checks | Cameroon, from a base in Mutengene (confirmed by the owner). One currency, the Central African CFA franc (XAF, shown as FCFA) |
| Q2 | Who holds the buyer's money until release? | A licensed payment provider with marketplace support, never the marketplace's own account. **Still to find:** a licensed provider in Cameroon that takes MTN Mobile Money, Orange Money and cards, holds money for weeks and pays sellers |
| Q3 | Is quoted work needed at launch? | No, phase 2 (confirmed by the owner) |
| Q4 | May private individuals sell, or only registered businesses? | Both, with different verification |
| Q5 | Revenue model? | Commission per sale, by category; no listing or subscription fees |
| Q6 | Who delivers bulky items? | The seller, or the buyer collects |
| Q7 | Who issues tax invoices and collects tax? | The seller is the seller of record. VAT is 19.25%, and only some sellers must charge it. The turnover limit changed in 2026 and sources disagree on it, so an accountant must confirm it |
| Q8 | Expected size in year one? | 1,000 sellers, 50,000 listings, 100,000 buyers, 500 orders a day |
| Q9 | Is cash on delivery required? | No; it would bypass payment protection. Many buyers in Cameroon may expect it, so test this early |
| Q10 | Which languages are needed at launch? | Answered: English, French and Simplified Chinese from the first release. A fluent reader still has to check the French and the Chinese |
| Q11 | Where does the first release start? | Mutengene, Tiko, Buea and Limbe first, then the rest of the region; sellers may already deliver anywhere in Cameroon |

## 8. Success measures

| Measure | Why it matters |
|---|---|
| Share of searches that lead to a listing view | Buyers find relevant supply |
| Completed orders per month, products and services separately | Core activity on both sides |
| Share of product orders that include a service | Tests the reason for combining the two |
| Dispute rate per 100 completed items | Trust |
| Time from seller sign-up to first sale | Seller retention |

## 9. Glossary

These terms are used with the same meaning in all the documents.

| Term | Meaning |
|---|---|
| Seller | A verified carpenter, workshop or shop that offers products, services or both |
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
