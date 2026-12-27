# Architecture

Dishes Explorer is a dependency-free browser application with two ways to serve it:

1. **GitHub Pages (production):** a build step packages the HTML, CSS, JavaScript, and JSON into a static site. Data loading, filtering, sorting, pagination, statistics, and rendering all happen in the browser.
2. **Local Node.js server (optional):** serves the same browser app and also exposes a small JSON API. The browser UI still loads the JSON files and performs its own filtering; it does not depend on the API routes.

There is no database, framework, bundler, or runtime service in the Pages deployment.

## System overview

```mermaid
flowchart TD
    source["twiggy_genie_v1/dishes.json<br/>twiggy_genie_v1/restaurants.json"]
    build["scripts/build-static.js"]
    bundle["dist/<br/>index.html · styles.css · app.js<br/>data/dishes.json · data/restaurants.json"]
    workflow["GitHub Actions<br/>.github/workflows/pages.yml"]
    pages["GitHub Pages"]
    browser["Browser"]
    local["server.js<br/>optional local server"]
    api["Optional local JSON API"]

    source --> build --> bundle
    workflow --> build
    bundle --> pages --> browser
    browser -->|"fetch relative JSON paths"| bundle
    local --> browser
    local --> api
```

## Repository responsibilities

| Component | Responsibility |
| --- | --- |
| `index.html` | Defines the page structure, accessible labels, controls, and result containers. |
| `styles.css` | Provides responsive layout and visual states for filters, results, validation, and errors. |
| `app.js` | Loads and validates JSON, joins restaurant metadata, manages URL-backed UI state, filters and sorts dishes, computes statistics, and renders grid/table results. |
| `twiggy_genie_v1/dishes.json` | Dish records used by both the browser app and local server. |
| `twiggy_genie_v1/restaurants.json` | Restaurant metadata joined to dishes by restaurant ID. |
| `scripts/build-static.js` | Validates the dish JSON root, copies frontend assets and data to `dist/`, sanitizes restaurant records, and writes `.nojekyll`. |
| `.github/workflows/pages.yml` | Builds the static bundle and publishes it with GitHub Pages Actions on pushes to `main` or manual dispatch. |
| `server.js` | Loads and normalizes the dataset for local use, serves the UI from an allowlist, and handles optional API routes. |

The CSV and `intents.json` files are retained as part of the source dataset, but the current Explorer reads the JSON datasets.

## Browser data flow

1. `app.js` starts with default filter state and hydrates supported values from the URL query string.
2. The browser tries the relative dish JSON candidates, starting with `./data/dishes.json`. Relative paths allow the same app to work at the GitHub Pages project subpath and in the local server.
3. If available, `restaurants.json` is loaded next. Restaurant descriptions are ignored; only the fields needed for display and filtering are joined to each dish.
4. Dish records are checked for required fields, invalid values, non-object entries, duplicate IDs, and allergen anomalies. A validation banner reports issues. A failed dish-data load shows a retryable error state.
5. Search and filter state is applied in memory. Search supports phrase preference and multi-term matching; filters include diet, Jain status, maximum price, allergens, city, and restaurant open status.
6. The matching set is sorted, summarized, paginated, and rendered as cards or a table. State changes update the URL so a view can be bookmarked or shared.

The statistics describe the full matching set, not only the current page. Only the current page's items are rendered.

## Static build and deployment

Run the build from the repository root:

```bash
node scripts/build-static.js
```

The script requires `twiggy_genie_v1/dishes.json` to exist, parse as JSON, and contain a top-level array. It recreates `dist/`, copies `index.html`, `styles.css`, and `app.js`, and places the dish data in `dist/data/`. Restaurant records are copied only when the source is an array, and the generated records omit `description`. The `.nojekyll` file disables Jekyll processing.

The Pages workflow runs this build on GitHub-hosted Actions, uploads `dist/` as the Pages artifact, then deploys it. GitHub repository settings must use **Settings → Pages → Source: GitHub Actions**. The generated output is ignored by Git; it is created during deployment rather than maintained as a second copy of the app.

## Optional local server

Run:

```bash
node server.js
```

The server resolves its data directory from `DATA_DIR` when set; otherwise it checks the repository dataset directory and working-directory candidates. It loads and normalizes data at startup and supports:

- `GET /health` — health and validation status.
- `GET /data/dishes.json` — source dish JSON.
- `GET /data/restaurants.json` — restaurant JSON with descriptions omitted.
- `GET /api/meta` and `GET /api/validation` — metadata and validation output.
- `GET /api/dishes` — filtered and sorted records, with pagination and statistics.
- `POST /api/reload` — reloads the current data from disk.
- `GET /`, `/index.html`, `/styles.css`, and `/app.js` — allowlisted static app files.

The `api/index.js` serverless adapter and other third-party hosting configuration are not part of this project. GitHub Pages serves only the built static app; it cannot execute `server.js` or expose these API routes.

## Data and security boundaries

- Treat every dataset field as untrusted content. The browser creates DOM nodes and assigns dataset values as text rather than interpreting them as HTML.
- Restaurant `description` is not required by the Explorer and is omitted from both the static build and local restaurant-data response. The raw source file remains part of the dataset, so do not use descriptions as instructions.
- `dist/data/dishes.json` is copied unchanged from the source. The local `/data/dishes.json` endpoint likewise returns the source file.
- Dataset validation reports malformed records; it does not rewrite or silently repair the source JSON.
- The local static server exposes only the three app asset files rather than arbitrary repository files. The static Pages deployment publishes only the generated `dist/` bundle.

## Extending the app

- Keep browser behavior in `app.js`; update the matching controls and accessible structure in `index.html` and presentation in `styles.css`.
- If adding a required browser asset or dataset to production, update `scripts/build-static.js` so it is included in `dist/`.
- Keep paths relative so the site continues to work below `/dishes-explorer/`.
- If dataset validation rules change, keep the browser and server validation implementations aligned.
- If a feature requires a runtime API, remember that GitHub Pages cannot run server code; the static browser app must remain functional without it, or the hosting requirement must change.
