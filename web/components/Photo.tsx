import {photo, photoSet} from '../lib/photos.ts';

/** A listing photo in the smallest size that is sharp enough. */
export function Photo({name, alt, sizes, first = false, full = false}: {name: string; alt: string; sizes: string; first?: boolean; full?: boolean}) {
  // Most large photos are 736 px wide.
  return <img src={photo(name, 600)} srcSet={photoSet(name) + (full ? `, ${photo(name, 'full')} 736w` : '')} sizes={sizes} alt={alt} width={600} height={600} loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : 'auto'} />;
}
