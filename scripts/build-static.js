'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DATA_DIR = path.join(ROOT, 'twiggy_genie_v1');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function build() {
  const dishesSrc = path.join(DATA_DIR, 'dishes.json');
  const restaurantsSrc = path.join(DATA_DIR, 'restaurants.json');
  const siteFiles = ['index.html', 'styles.css', 'app.js'];

  if (!fs.existsSync(dishesSrc)) {
    throw new Error(`Missing required dataset file: ${dishesSrc}`);
  }

  for (const file of siteFiles) {
    const source = path.join(ROOT, file);
    if (!fs.existsSync(source)) {
      throw new Error(`Missing required site file: ${source}`);
    }
  }

  // Validate dishes.json is parseable JSON before copying
  const dishesRaw = fs.readFileSync(dishesSrc, 'utf8');
  const dishesParsed = JSON.parse(dishesRaw);
  if (!Array.isArray(dishesParsed)) {
    throw new Error('Expected twiggy_genie_v1/dishes.json to be a JSON array.');
  }

  // Clean and recreate dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(path.join(DIST_DIR, 'data'));

  // Copy static frontend assets
  for (const file of siteFiles) {
    fs.copyFileSync(path.join(ROOT, file), path.join(DIST_DIR, file));
  }

  // Copy dishes.json unchanged
  fs.copyFileSync(dishesSrc, path.join(DIST_DIR, 'data', 'dishes.json'));

  // Copy sanitized restaurants.json (omit description per dataset README prompt-injection warning)
  if (fs.existsSync(restaurantsSrc)) {
    const restParsed = JSON.parse(fs.readFileSync(restaurantsSrc, 'utf8'));
    if (Array.isArray(restParsed)) {
      const sanitized = restParsed.map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        open_hours: r.open_hours,
        is_open: r.is_open,
        price_band: r.price_band,
      }));
      fs.writeFileSync(
        path.join(DIST_DIR, 'data', 'restaurants.json'),
        JSON.stringify(sanitized),
        'utf8'
      );
    }
  }

  // Disable Jekyll processing on GitHub Pages (safe on all static hosts)
  fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

  console.log(
    `Built static site into dist/ (${dishesParsed.length} dishes, relative ./data/ paths ready).`
  );
}

build();
