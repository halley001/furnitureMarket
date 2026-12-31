// The only way pages get listings. Today it reads the samples; later the same functions call the API (docs/03, section 6).
import {listings, ratings, reviews, sellers} from './sample.ts';
import {find} from './search.ts';
import type {Listing, Product, Rating, Review, Seller, Service} from './types.ts';
import type {Search} from './search.ts';

const onSale = (l: Listing) => l.status === 'active';   // BR-01
const sellerOf = (l: Listing): Seller => {
  const s = sellers.find(x => x.id === l.seller);
  if (!s) throw new Error(`Listing ${l.id} has no seller`);
  return s;
};
const ratingOf = (id: string): Rating | null => {
  const counts = ratings[id];
  if (!counts) return null;
  const n = counts.reduce((a, b) => a + b, 0);
  return {counts, n, avg: Math.round(counts.reduce((a, x, k) => a + x * (k + 1), 0) / n * 10) / 10};
};

export type Found<T extends Listing = Listing> = {listing: T; seller: Seller; rating: Rating | null};
const full = <T extends Listing>(listing: T): Found<T> => ({listing, seller: sellerOf(listing), rating: ratingOf(listing.id)});

export async function getProduct(id: string): Promise<Found<Product> | null> {
  const l = listings.find(x => x.id === id && onSale(x));
  return l?.type === 'product' ? full(l) : null;
}
export async function getService(id: string): Promise<Found<Service> | null> {
  const l = listings.find(x => x.id === id && onSale(x));
  return l?.type === 'service' ? full(l) : null;
}
export async function getReviews(id: string): Promise<Review[]> {
  return reviews.filter(r => r.listing === id).sort((a, b) => b.on.localeCompare(a.on));
}
export async function moreFrom(l: Listing): Promise<Listing[]> {
  return listings.filter(x => x.seller === l.seller && x.id !== l.id && onSale(x)).slice(0, 3);
}
export async function featured(): Promise<Product[]> {
  return listings.filter(l => l.type === 'product' && onSale(l) && ['L-3', 'L-5', 'L-4', 'L-6'].includes(l.id)) as Product[];
}
export async function search(s: Search) {
  return find(listings.filter(onSale).map(full), s);
}
