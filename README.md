# Dishes Explorer

Explore 3,000 dishes from the Twiggy Genie dataset with fast, shareable search and filters. This zero-dependency web app is built for **GitHub Pages**: the browser loads a static bundle, so deployment needs no hosted server or third-party platform.

**Live site:** [darshan1924.github.io/dishes-explorer](https://darshan1924.github.io/dishes-explorer/)
**System design:** [ARCHITECTURE.md](./ARCHITECTURE.md)

## What you can do

- Search dishes and restaurants by name, ID, city, or cuisine.
- Filter by diet, Jain-friendly status, price, allergens, city, and restaurant open status.
- Compare live counts, price and rating summaries, prep times, and diet mix.
- Sort results, switch between grid and table views, and choose page size.
- Share a URL that preserves your current filters, sort, and page.
- Review data validation warnings and safely handle incomplete dataset entries.

## Run locally

Requires **Node.js 18 or later**. No package installation is needed.

```bash
node server.js
```

Then open [http://127.0.0.1:3000](http://127.0.0.1:3000). This starts the optional local server and API; the GitHub Pages app itself runs entirely as a static site.

To build the deployable bundle locally:

```bash
node scripts/build-static.js
```

The build creates `dist/` with the site assets, dishes data, a sanitized restaurant dataset, and `.nojekyll`. `dist/` is generated output and is not committed.

## Deploy to GitHub Pages

1. In repository **Settings → Pages**, set the source to **GitHub Actions**.
2. Push to `main`, or manually run **Deploy Dishes Explorer to GitHub Pages** in the **Actions** tab.
3. The workflow builds `dist/` and publishes it to [the live site](https://darshan1924.github.io/dishes-explorer/).

## Project map

| Path | Purpose |
| --- | --- |
| [`index.html`](./index.html) | Accessible app layout and UI controls |
| [`styles.css`](./styles.css) | Responsive presentation |
| [`app.js`](./app.js) | Browser-side data loading, validation, filtering, URL state, and rendering |
| [`twiggy_genie_v1/`](./twiggy_genie_v1/) | Source dataset files |
| [`scripts/build-static.js`](./scripts/build-static.js) | Creates the GitHub Pages bundle in `dist/` |
| [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) | Builds and deploys the site on pushes to `main` |
| [`server.js`](./server.js) | Optional zero-dependency local server and JSON API |

For component responsibilities, data flow, validation, security boundaries, and deployment details, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Dataset and safety notes

The app joins dishes to restaurant names, cities, cuisines, and open status using their restaurant IDs. The static build omits restaurant `description` fields; the dataset notes identify descriptions containing prompt-injection text. Dataset values are treated as data and rendered as text, not as markup or instructions.

The dataset includes quirks such as `spice_level: 0`, empty allergen arrays, and repeated dish names. Dish IDs are unique; the app validates required fields and duplicate IDs and reports issues rather than assuming every record is well-formed.

## Optional local API

When `node server.js` is running:

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Dataset health and validation status |
| `GET /data/dishes.json` | Raw dishes dataset |
| `GET /data/restaurants.json` | Sanitized restaurant data |
| `GET /api/meta` | Dataset metadata |
| `GET /api/validation` | Dish validation report |
| `GET /api/dishes` | Filtered, sorted, paginated results and summary stats |
| `POST /api/reload` | Reload data from disk |

These server endpoints are for local use; GitHub Pages does not run Node.js or provide this API.
