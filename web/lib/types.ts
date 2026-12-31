export const LANGS = ['en', 'fr', 'zh'] as const;
export type Lang = (typeof LANGS)[number];
export type Words = Record<Lang, string>;

export const PRODUCT_CATEGORIES = ['beds', 'kids-beds', 'wardrobes', 'dressers', 'dining-sets', 'coffee-tables', 'tv-units', 'kitchens', 'shelves', 'shoe-racks', 'doors'] as const;
export const SERVICE_CATEGORIES = ['assembly', 'door-fitting', 'repair'] as const;
export const KINDS = ['ready_stock', 'made_to_order', 'pre_owned'] as const;
export const CONDITIONS = ['like_new', 'good', 'fair', 'for_repair'] as const;
export const MATERIALS = ['solid_wood', 'plywood', 'mdf', 'metal', 'glass', 'fabric'] as const;
export type Category = (typeof PRODUCT_CATEGORIES)[number] | (typeof SERVICE_CATEGORIES)[number];
export type Kind = (typeof KINDS)[number];
export type Condition = (typeof CONDITIONS)[number];
export type Material = (typeof MATERIALS)[number];
export type Minutes = 30 | 60 | 90 | 120 | 180 | 240 | 480;

/** One version of a product. Sizes in cm, weight in kg, price in whole francs. */
export type Version = {w: number; d: number; h: number; kg: number; price: number; stock?: number; lead?: number};

type Base = {id: string; seller: string; status: 'active' | 'paused'; title: Words; text: Words; category: Category; photos: string[]};
export type Product = Base & {type: 'product'; kind: Kind; condition?: Condition; materials: Material[]; apart: boolean; versions: Version[]};
export type Service = Base & {type: 'service'; price: number; minutes: Minutes; areas: string[]; included: Words[]; excluded: Words[]};
export type Listing = Product | Service;

/** fees: delivery near the seller, in the rest of the region, in the rest of Cameroon; null when they do not go there. */
export type Seller = {id: string; name: string; town: string; fees: (number | null)[]; towns: string[]; pickup: boolean; hours: (string[] | null)[]};
export type Review = {listing: string; who: string; stars: number; on: string; text: Words; reply?: {on: string; text: Words}};
export type Rating = {counts: number[]; n: number; avg: number};
