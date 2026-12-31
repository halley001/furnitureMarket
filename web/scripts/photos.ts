// Copies the photos the samples use from img/products, so they are not kept twice. Runs before every dev and build.
import {copyFileSync, mkdirSync, rmSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {listings} from '../lib/sample.ts';

const from = join(import.meta.dirname, '../../img/products'), to = join(import.meta.dirname, '../public/photos');
rmSync(to, {recursive: true, force: true});
const names = new Set(listings.flatMap(l => l.photos));
for (const name of names) for (const end of ['', '-600', '-300']) {
  mkdirSync(dirname(join(to, name)), {recursive: true});
  copyFileSync(join(from, `${name}${end}.jpg`), join(to, `${name}${end}.jpg`));
}
console.log(`${names.size} photos ready`);
