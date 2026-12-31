/** The sample photos, copied from img/products by scripts/photos.ts, in three sizes. */
export const photo = (name: string, size: 300 | 600 | 'full') => `/photos/${name}${size === 'full' ? '' : `-${size}`}.jpg`;
export const photoSet = (name: string) => `${photo(name, 300)} 300w, ${photo(name, 600)} 600w`;
