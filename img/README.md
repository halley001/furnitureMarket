# Diagrams

PNG copies of the diagrams in [`docs/`](../docs), for slides, print and sharing. The Mermaid code in the documents is the original: edit it there, then run `python3 img/render.py`, or `py img/render.py` on Windows (needs Node.js and Chrome) to refresh these files. Colours and fonts are set in `theme.json`.

| Image | Shows | Source |
|---|---|---|
| [01-system-context](01-system-context.png) | Users and outside services | [System description](../docs/01-system-description.md) |
| [02-use-cases](02-use-cases.png) | Who does what | [Requirements](../docs/02-requirements-model.md) |
| [03-conceptual-model](03-conceptual-model.png) | Business concepts and how they relate | Requirements |
| [04-order-item-states](04-order-item-states.png) | Life of an order item, coloured by where the money is | Requirements |
| [05-listing-states](05-listing-states.png) | Life of a listing | Requirements |
| [06-quote-states](06-quote-states.png) | Life of a quote | Requirements |
| [07-architecture](07-architecture.png) | Running parts and outside services | [Design](../docs/03-design-model.md) |
| [08-modules](08-modules.png) | Modules and their dependencies | Design |
| [09-data-sellers-listings](09-data-sellers-listings.png) | Tables: sellers, listings, scheduling | Design |
| [10-data-buying](10-data-buying.png) | Tables: checkout, orders, quotes, claims | Design |
| [11-data-money](11-data-money.png) | Tables: payments and ledger | Design |
| [12-checkout-flow](12-checkout-flow.png) | Checkout, step by step | Design |
| [13-quote-flow](13-quote-flow.png) | From quote to staged order | Design |
| [14-data-overview](14-data-overview.png) | The main tables on one page | [Data model](../docs/04-data-model.md) |

## Recommendations

1. **For a non-technical audience, use 01, 02 and 04.** The others are for developers.
2. **Print 09 and 10 on A3, or split them.** They hold the most detail and are hard to read on a slide. 09 divides naturally into sellers and listings, and scheduling.
3. **Use the page drafts to show what people will see.** The [design model](../docs/03-design-model.md#page-designs) lists a working draft of every main page for buyers and sellers. The admin pages are not drawn yet.
4. **Keep product photos out of this repository.** Sellers' photos belong in file storage, as the design describes.
5. **Set photo rules for sellers before launch.** Suggested: at least 1600 px on the long side; a plain front view, one in a room, one close-up of the material, and one showing dimensions; clear photos of any damage on pre-owned items; before-and-after photos for services.
