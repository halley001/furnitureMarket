# Furniture Market web app

The real site, in [Next.js](https://nextjs.org). It has the public pages so far: home, search, furniture and carpenter services, in English, French and Simplified Chinese. The listings are samples, and nothing can be ordered yet.

You need Node.js 22.18 or later.

| Command, in this folder | What it does |
|---|---|
| `npm install` | Installs the packages, once |
| `npm run dev` | Opens the site at http://localhost:3000 and updates it as you edit |
| `npm test` | Runs the tests |
| `npm run types` | Checks the types |
| `npm run build`, then `npm start` | Builds and runs the site as visitors get it |

| Folder | What is in it |
|---|---|
| `app/[lang]` | The pages. Each address starts with its language, such as `/fr/search` |
| `components` | Parts used by the pages. Only files starting with `'use client'` send their code to the phone |
| `lib/messages` | Every text, by key. A test fails when a language misses one |
| `lib/shop.ts` | The only way pages get listings. It reads `lib/sample.ts` until the API exists |
| `lib/search.ts` | Reads the search from the address, and finds and sorts the listings |
| `scripts/photos.ts` | Copies the sample photos from `img/products` before each build |

To publish it on Vercel, add a second project from this repository with **Root Directory** set to `web`. The design drafts in `site` keep their own project.
