# Dishes Explorer

A zero-dependency Dishes Explorer for `twiggy_genie_v1/dishes.json` (enriched with restaurant names, cities, cuisines, and open status from `restaurants.json`). Runs purely as a **static site** on Cloudflare Pages, GitHub Pages, or Netlify — and also includes a local Node.js server (`server.js`).

## Features

- **Search** across dish name, dish ID, restaurant name, restaurant ID, city, and cuisine (press `/` to focus search).
- **Filters**:
  - `veg_type`: All, Veg, Egg, Non-veg
  - `jain_friendly`: Any, Jain only, Non-Jain
  - **Max price**: Range slider (`step="1"`) and numeric input (`₹92`–`₹706`)
  - **Allergens**: Multi-select chips (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`) with **Exclude** (default) or **Contain** mode
  - **City** and **Open restaurants only** filters (when `restaurants.json` is available)
- **Live summary stats**: Matching dish & restaurant counts, average price and range, average rating and prep time, Jain-friendly count/percentage, allergen-free count, and a proportional veg/egg/non-veg breakdown bar.
- **Sorting, views & pagination**: Sort by ID, rating (high/low), price (low/high), prep time (fastest/slowest), or name; switch between Grid and Table views; paginate (`24` / `48` / `96` per page); shareable URL query state.
- **Validation, Data Notes & error states**: Validates `dishes.json` for missing/invalid fields, non-object entries, and duplicate IDs; handles empty or malformed `allergens` arrays safely; displays a clear error card with a **Retry loading** button if `dishes.json` fails to load; renders all dataset text safely via `textContent` and ignores restaurant `description` fields (dataset notes flag prompt injections).

## Local Development

Requires **Node.js 18+** (no `npm install` needed — zero external dependencies).

```bash
node server.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

*(On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `node server.js` or `npm.cmd start`.)*

### Build Static Bundle (`dist/`)

```bash
node scripts/build-static.js
```

This copies `public/{index.html,styles.css,app.js}`, `twiggy_genie_v1/dishes.json`, a sanitized `restaurants.json` (without `description`), and `.nojekyll` into `dist/` using relative `./data/` paths so it works on root domains and subpaths (such as GitHub Pages `/dishes-explorer/`).

## Free Static Hosting (No Lock-In)

### Cloudflare Pages (Recommended)
1. Push this repo to GitHub (`main`).
2. Go to Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select `darshan1924/dishes-explorer` and set:
   - **Production branch:** `main`
   - **Build command:** `node scripts/build-static.js`
   - **Build output directory:** `dist`
4. Click **Save and Deploy** — live at `https://<project>.pages.dev`.

### GitHub Pages (Backup)
1. On GitHub, open **Settings** → **Pages** → **Build and deployment** → **Source: GitHub Actions**.
2. Push to `main` (or trigger the **Deploy Dishes Explorer to GitHub Pages** workflow in the **Actions** tab).
3. `.github/workflows/pages.yml` builds `dist/` and deploys it to `https://darshan1924.github.io/dishes-explorer/`.

### Netlify (Backup)
Import the repo in Netlify — `netlify.toml` is preconfigured (`node scripts/build-static.js` → `dist`).

## Project Structure

```text
.
├── scripts/build-static.js      # Builds self-contained static site into dist/
├── public/
│   ├── index.html               # App layout (relative ./ asset paths)
│   ├── styles.css               # Responsive light theme styling
│   └── app.js                   # Client loader, validator, filter/sort/stats engine
├── server.js                    # Optional zero-dependency local Node server & API
├── api/index.js & vercel.json   # Optional Vercel serverless adapter
├── netlify.toml                 # Netlify static build config
├── .github/workflows/pages.yml  # GitHub Pages CI/CD workflow
├── package.json                 # build / start / dev scripts
├── .gitignore                   # Ignores node_modules/, dist/, .vercel/, env/logs
└── twiggy_genie_v1/             # Original dataset (left untouched)
```

## Optional Local Server Endpoints (`node server.js`)

- `GET /health` — Health check (`{ ok, dishes, validationValid }`)
- `GET /data/dishes.json` — Raw `dishes.json`
- `GET /data/restaurants.json` — Sanitized `restaurants.json` (no `description`)
- `GET /api/meta`, `GET /api/validation`, `GET /api/dishes`, `POST /api/reload` — Server-side API routes
