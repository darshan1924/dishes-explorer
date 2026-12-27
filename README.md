# Dishes Explorer

A zero-dependency static Dishes Explorer for `twiggy_genie_v1/dishes.json`, enriched with restaurant names, cities, cuisines, and open status from `restaurants.json`. It deploys to **GitHub Pages** and includes an optional local Node.js server (`server.js`).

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

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The local server provides the optional API endpoints listed below; the GitHub Pages deployment is static and does not run a server.

*(On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `node server.js` or `npm.cmd start`.)*

### Build Static Bundle (`dist/`)

```bash
node scripts/build-static.js
```

This copies the root-level `index.html`, `styles.css`, and `app.js`, `twiggy_genie_v1/dishes.json`, a sanitized `restaurants.json` (without `description`), and `.nojekyll` into `dist/`. Relative asset and data paths make it work from the GitHub Pages project subpath (`/dishes-explorer/`).

## GitHub Pages Deployment

1. In the GitHub repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. Push to `main`, or manually run **Deploy Dishes Explorer to GitHub Pages** from the **Actions** tab. The workflow builds `dist/` and deploys it using GitHub's Pages actions.
3. The site will be available at `https://darshan1924.github.io/dishes-explorer/`.

## Project Structure

```text
.
├── index.html                   # App layout (relative asset paths)
├── styles.css                   # Responsive light theme styling
├── app.js                       # Client-side loading, validation, filters and rendering
├── scripts/build-static.js      # Builds the GitHub Pages bundle into dist/
├── .github/workflows/pages.yml  # GitHub Pages CI/CD workflow
├── server.js                    # Optional local Node.js server and API
├── package.json                 # build / start / dev scripts
├── .gitignore                   # Ignores dependencies, generated output, env/logs
└── twiggy_genie_v1/             # Original dataset
```

## Optional Local Server Endpoints (`node server.js`)

- `GET /health` — Health check (`{ ok, dishes, validationValid }`)
- `GET /data/dishes.json` — Raw `dishes.json`
- `GET /data/restaurants.json` — Sanitized `restaurants.json` (no `description`)
- `GET /api/meta`, `GET /api/validation`, `GET /api/dishes`, `POST /api/reload` — Server-side API routes
