# Dishes Explorer

A lightweight, zero-dependency Node.js server and web UI for exploring `twiggy_genie_v1/dishes.json` (enriched with restaurant names, cities, cuisines, and open status from `restaurants.json`).

## Features

- **Search** across dish name, dish ID, restaurant name, restaurant ID, city, and cuisine (press `/` to focus the search box).
- **Filters**:
  - `veg_type`: All, Veg, Egg, Non-veg
  - `jain_friendly`: Any, Jain only, Non-Jain
  - **Max price**: Range slider and numeric input (`₹92`–`₹706`)
  - **Allergens**: Multi-select chips (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`) with **Exclude** (default) or **Contain** mode
  - **City** and **Open restaurants only** filters (when `restaurants.json` is present)
- **Live summary stats** updated on every filter change: matching dish & restaurant counts, average price and range, average rating and prep time, Jain-friendly count/percentage, allergen-free count, and a proportional veg/egg/non-veg breakdown bar.
- **Views & sorting**: Grid and Table views, pagination (`24` / `48` / `96` per page), and sorting by ID, price, rating, prep time, or name.
- **Shareable URL state**: Active filters and pagination are synced to query parameters.
- **Validation & error states**: Validates `dishes.json` for missing/invalid fields, non-object entries, and duplicate IDs; handles empty or malformed `allergens` arrays safely; and starts in a clear UI error state with a **Retry loading** button if `dishes.json` is missing, empty, or invalid JSON.
- **Safe rendering**: All dataset strings are rendered with `textContent` (no `innerHTML`), and restaurant `description` fields are omitted by the API.

## Requirements

- **Node.js 18+** (tested on Node `v26.15.1`)
- No `npm install` needed — zero external dependencies.

## How to Run

1. Open a terminal in this folder (`d:\Project`).
2. Start the server:

   ```bash
   node server.js
   ```

   *(Or `npm start` — on Windows PowerShell where `npm.ps1` is blocked by execution policy, use `npm.cmd start` or `node server.js`.)*

3. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) in your browser.

### Optional Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port to listen on |
| `HOST` | `127.0.0.1` | Host interface to bind |
| `DATA_DIR` | `./twiggy_genie_v1` (or `.`) | Directory containing `dishes.json` (and optional `restaurants.json`) |

Example (PowerShell):

```powershell
$env:PORT = 4000; node server.js
```

## API Endpoints

- `GET /health` — Health check (`{ ok, dishes, validationValid }`, or `503` if loading failed)
- `GET /api/meta` — Dataset counts, price range, `veg_type` values, allergens, cities, cuisines, and `validation` summary
- `GET /api/validation` — Full validation report (missing/invalid fields, duplicate IDs, non-object entries, empty `allergens` count)
- `POST /api/reload` — Re-reads and re-validates `dishes.json` without restarting the server
- `GET /api/dishes` — Filtered/sorted/paginated dishes and live summary stats
  - Query params: `q`, `veg_type`, `jain_friendly`, `max_price`, `allergens` (comma-separated), `allergen_mode` (`exclude` | `include`), `city`, `open_only` (`true`), `sort` (`id_asc` | `rating_desc` | `rating_asc` | `price_asc` | `price_desc` | `prep_asc` | `prep_desc` | `name_asc`), `page`, `page_size` (max `200`)

## Project Structure

```text
.
├── server.js            # Zero-dependency Node HTTP server & JSON API
├── api/index.js         # Vercel serverless entry point (reuses server.js)
├── vercel.json          # Vercel routing & dataset bundling config
├── package.json         # Project metadata & start scripts
├── .gitignore           # Ignores node_modules, .vercel, env files, logs, OS files
├── README.md            # Setup and usage instructions
├── public/
│   ├── index.html       # App layout
│   ├── styles.css       # Responsive light theme styling
│   └── app.js           # Client state, live stats, filtering, grid/table views
└── twiggy_genie_v1/     # Original dataset (left untouched)
```

## Deploying to Vercel

1. Log in (first time only): `npx vercel login`
2. Deploy to production: `npx vercel --prod` (or import the GitHub repo in the Vercel dashboard; `vercel.json` is preconfigured to serve `public/` and route `/api/*` and `/health` to `api/index.js` with `twiggy_genie_v1/*.json` bundled).

## Dataset Snapshot (`twiggy_genie_v1/dishes.json`)

- **3,000 dishes** across **120 restaurants** in 6 cities (Bengaluru, Chennai, Delhi, Hyderabad, Mumbai, Pune)
- **Veg types**: `veg` (2,032), `nonveg` (775), `egg` (193)
- **Jain-friendly**: 768 dishes (`true`), 2,232 (`false`)
- **Price range**: `₹92`–`₹706` (avg `₹288.74`)
- **Prep time**: `10`–`30` min (avg `18.55` min)
- **Rating**: `3.0`–`4.9` (avg `3.94`)
- **Spice level**: `0`–`5` (avg `2.29`)
- **Allergens**: `dairy` (860), `gluten` (732), `soy` (375), `peanut` (372), `tree_nut` (348), `egg` (255), `shellfish` (191); 875 dishes list no allergens
