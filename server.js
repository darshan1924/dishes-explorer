'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const STATIC_DIR = path.resolve(__dirname);
const STATIC_FILES = new Set(['/index.html', '/styles.css', '/app.js']);
const MAX_SAMPLE_ISSUES = 50;

const REQUIRED_FIELDS = [
  'id',
  'restaurant_id',
  'name',
  'veg_type',
  'jain_friendly',
  'spice_level',
  'allergens',
  'price',
  'prep_minutes',
  'rating',
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function resolveDataDir() {
  if (process.env.DATA_DIR) {
    return path.resolve(process.env.DATA_DIR);
  }
  const candidates = [
    path.resolve(__dirname, 'twiggy_genie_v1'),
    path.resolve(__dirname),
    path.resolve(process.cwd(), 'twiggy_genie_v1'),
    path.resolve(process.cwd()),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'dishes.json'))) {
      return dir;
    }
  }
  return candidates[0];
}

function normalizeAllergens(raw) {
  if (!Array.isArray(raw)) {
    return { allergens: [], hasInvalidType: true, invalidItemCount: 0 };
  }
  const cleaned = [];
  const seen = new Set();
  let invalidItemCount = 0;

  for (const entry of raw) {
    if (typeof entry !== 'string') {
      invalidItemCount += 1;
      continue;
    }
    const trimmed = entry.trim();
    if (!trimmed) {
      invalidItemCount += 1;
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }

  return { allergens: cleaned, hasInvalidType: false, invalidItemCount };
}

function validateDishes(rawDishes) {
  const seenIds = new Map(); // id -> number[] (indices)
  const missingFieldIssues = [];
  let missingFieldIssueCount = 0;
  let invalidEntriesCount = 0;
  let invalidAllergensCount = 0;
  let emptyAllergensCount = 0;
  let validRecords = 0;

  for (let i = 0; i < rawDishes.length; i += 1) {
    const item = rawDishes[i];
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      invalidEntriesCount += 1;
      if (missingFieldIssues.length < MAX_SAMPLE_ISSUES) {
        missingFieldIssues.push({
          index: i,
          id: null,
          reason: 'Entry is not a JSON object',
          fields: REQUIRED_FIELDS.slice(),
        });
      }
      continue;
    }

    const missing = [];
    const invalid = [];

    for (const field of ['id', 'restaurant_id', 'name', 'veg_type']) {
      const value = item[field];
      if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
        missing.push(field);
      } else if (typeof value !== 'string') {
        invalid.push(`${field} (expected string)`);
      }
    }

    if (item.jain_friendly === undefined || item.jain_friendly === null) {
      missing.push('jain_friendly');
    } else if (typeof item.jain_friendly !== 'boolean') {
      invalid.push('jain_friendly (expected boolean)');
    }

    for (const field of ['spice_level', 'price', 'prep_minutes', 'rating']) {
      const value = item[field];
      if (value === undefined || value === null || value === '') {
        missing.push(field);
      } else if (typeof value !== 'number' || !Number.isFinite(value)) {
        invalid.push(`${field} (expected finite number)`);
      }
    }

    if (item.allergens === undefined || item.allergens === null) {
      missing.push('allergens');
      invalidAllergensCount += 1;
    } else {
      const norm = normalizeAllergens(item.allergens);
      if (norm.hasInvalidType) {
        invalid.push('allergens (expected array)');
        invalidAllergensCount += 1;
      } else {
        if (norm.invalidItemCount > 0) {
          invalid.push(`allergens (${norm.invalidItemCount} empty/non-string item(s))`);
          invalidAllergensCount += 1;
        }
        if (norm.allergens.length === 0) {
          emptyAllergensCount += 1;
        }
      }
    }

    const hasIdString = typeof item.id === 'string' && item.id.trim() !== '';
    const idStr = hasIdString ? item.id.trim() : null;
    if (idStr) {
      const list = seenIds.get(idStr);
      if (list) {
        list.push(i);
      } else {
        seenIds.set(idStr, [i]);
      }
    }

    if (missing.length > 0 || invalid.length > 0) {
      missingFieldIssueCount += 1;
      if (missingFieldIssues.length < MAX_SAMPLE_ISSUES) {
        missingFieldIssues.push({
          index: i,
          id: idStr,
          missingFields: missing,
          invalidFields: invalid,
        });
      }
    } else {
      validRecords += 1;
    }
  }

  const allDuplicates = [];
  let duplicateRowCount = 0;
  for (const [id, indices] of seenIds.entries()) {
    if (indices.length > 1) {
      duplicateRowCount += indices.length - 1;
      allDuplicates.push({ id, count: indices.length, indices });
    }
  }

  const isValid =
    invalidEntriesCount === 0 &&
    missingFieldIssueCount === 0 &&
    allDuplicates.length === 0;

  return {
    isValid,
    totalRecords: rawDishes.length,
    validRecords,
    invalidEntriesCount,
    missingFieldIssueCount,
    duplicateIdCount: allDuplicates.length,
    duplicateRowCount,
    emptyAllergensCount,
    invalidAllergensCount,
    missingFieldIssues,
    duplicateIds: allDuplicates.slice(0, MAX_SAMPLE_ISSUES),
    issuesTruncated:
      missingFieldIssueCount > MAX_SAMPLE_ISSUES || allDuplicates.length > MAX_SAMPLE_ISSUES,
  };
}

function loadDataset(dataDir) {
  const dishesPath = path.join(dataDir, 'dishes.json');
  const restaurantsPath = path.join(dataDir, 'restaurants.json');

  if (!fs.existsSync(dishesPath)) {
    const err = new Error(`dishes.json was not found at ${dishesPath}.`);
    err.code = 'FILE_NOT_FOUND';
    err.filePath = dishesPath;
    throw err;
  }

  let rawText;
  try {
    rawText = fs.readFileSync(dishesPath, 'utf8');
  } catch (readErr) {
    const err = new Error(`Could not read ${dishesPath}: ${readErr.message}`);
    err.code = 'FILE_READ_ERROR';
    err.filePath = dishesPath;
    throw err;
  }

  if (!rawText.trim()) {
    const err = new Error(`${dishesPath} is empty.`);
    err.code = 'EMPTY_FILE';
    err.filePath = dishesPath;
    throw err;
  }

  let rawDishes;
  try {
    rawDishes = JSON.parse(rawText);
  } catch (parseErr) {
    const err = new Error(`Invalid JSON in ${dishesPath}: ${parseErr.message}`);
    err.code = 'INVALID_JSON';
    err.filePath = dishesPath;
    throw err;
  }

  if (!Array.isArray(rawDishes)) {
    const err = new Error(`Expected ${dishesPath} to contain a top-level JSON array of dishes.`);
    err.code = 'INVALID_ROOT_TYPE';
    err.filePath = dishesPath;
    throw err;
  }

  const validation = validateDishes(rawDishes);

  const restaurantMap = new Map();
  let restaurantsLoaded = false;
  let restaurantsWarning = null;

  if (fs.existsSync(restaurantsPath)) {
    try {
      const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8'));
      if (Array.isArray(rawRestaurants)) {
        restaurantsLoaded = true;
        for (const r of rawRestaurants) {
          if (!r || typeof r !== 'object' || !r.id) continue;
          // Deliberately omit `description` (README notes some contain prompt injections).
          restaurantMap.set(String(r.id), {
            id: String(r.id),
            name: String(r.name ?? r.id ?? 'Unknown'),
            city: String(r.city ?? ''),
            cuisine: String(r.cuisine ?? ''),
            rating: typeof r.rating === 'number' && Number.isFinite(r.rating) ? r.rating : null,
            open_hours: String(r.open_hours ?? ''),
            is_open: Boolean(r.is_open),
            price_band: typeof r.price_band === 'number' && Number.isFinite(r.price_band) ? r.price_band : null,
          });
        }
      } else {
        restaurantsWarning = `restaurants.json is not an array; continuing with restaurant IDs only.`;
      }
    } catch (restErr) {
      restaurantsWarning = `Failed to load restaurants.json (${restErr.message}); continuing with restaurant IDs only.`;
    }
  }

  const vegTypesSet = new Set();
  const allergensSet = new Set();
  const citiesSet = new Set();
  const cuisinesSet = new Set();
  let minPrice = Infinity;
  let maxPrice = -Infinity;

  const dishes = [];
  for (let i = 0; i < rawDishes.length; i += 1) {
    const d = rawDishes[i];
    if (d === null || typeof d !== 'object' || Array.isArray(d)) {
      continue;
    }

    const restaurantId =
      typeof d.restaurant_id === 'string' && d.restaurant_id.trim()
        ? d.restaurant_id.trim()
        : '';
    const rest = restaurantId ? restaurantMap.get(restaurantId) : null;
    const { allergens } = normalizeAllergens(d.allergens);
    const price = Number(d.price);
    const safePrice = Number.isFinite(price) ? price : 0;
    const vegType = typeof d.veg_type === 'string' ? d.veg_type.trim().toLowerCase() : '';
    const id = typeof d.id === 'string' && d.id.trim() ? d.id.trim() : `(row-${i})`;
    const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim() : '(Unnamed dish)';

    if (vegType) vegTypesSet.add(vegType);
    for (const a of allergens) allergensSet.add(a);
    if (rest?.city) citiesSet.add(rest.city);
    if (rest?.cuisine) cuisinesSet.add(rest.cuisine);
    if (Number.isFinite(price)) {
      if (price < minPrice) minPrice = price;
      if (price > maxPrice) maxPrice = price;
    }

    const restaurantName = rest ? rest.name : restaurantId || '(Unknown restaurant)';
    const city = rest ? rest.city : '';
    const cuisine = rest ? rest.cuisine : '';
    const searchText = [id, name, restaurantId, restaurantName, city, cuisine]
      .join(' | ')
      .toLowerCase();

    dishes.push({
      id,
      restaurant_id: restaurantId || '(missing)',
      restaurant_name: String(restaurantName),
      city,
      cuisine,
      restaurant_is_open: rest ? rest.is_open : true,
      restaurant_open_hours: rest ? rest.open_hours : '',
      name,
      veg_type: vegType || 'unknown',
      jain_friendly: Boolean(d.jain_friendly),
      spice_level:
        typeof d.spice_level === 'number' && Number.isFinite(d.spice_level) ? d.spice_level : 0,
      allergens,
      price: safePrice,
      prep_minutes:
        typeof d.prep_minutes === 'number' && Number.isFinite(d.prep_minutes) ? d.prep_minutes : 0,
      rating: typeof d.rating === 'number' && Number.isFinite(d.rating) ? d.rating : 0,
      _search: searchText,
      _allergenSet: new Set(allergens.map((a) => a.toLowerCase())),
    });
  }

  if (!Number.isFinite(minPrice)) minPrice = 0;
  if (!Number.isFinite(maxPrice)) maxPrice = 0;

  const vegOrder = ['veg', 'egg', 'nonveg'];
  const vegTypes = [...vegTypesSet].sort((a, b) => {
    const ia = vegOrder.indexOf(a);
    const ib = vegOrder.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  return {
    loaded: true,
    error: null,
    dataDir,
    dishesPath,
    restaurantsLoaded,
    restaurantsWarning,
    dishes,
    validation,
    meta: {
      totalDishes: dishes.length,
      totalRestaurants:
        restaurantMap.size || new Set(dishes.map((d) => d.restaurant_id)).size,
      priceRange: { min: minPrice, max: maxPrice },
      vegTypes,
      allergens: [...allergensSet].sort((a, b) => a.localeCompare(b)),
      cities: [...citiesSet].sort((a, b) => a.localeCompare(b)),
      cuisines: [...cuisinesSet].sort((a, b) => a.localeCompare(b)),
      restaurantsLoaded,
      restaurantsWarning,
      validation,
    },
  };
}

function tryLoadDataset(dataDir) {
  try {
    return loadDataset(dataDir);
  } catch (err) {
    return {
      loaded: false,
      dataDir,
      dishesPath: err.filePath || path.join(dataDir, 'dishes.json'),
      dishes: [],
      validation: null,
      meta: null,
      error: {
        code: err.code || 'LOAD_ERROR',
        message: err.message || 'Failed to load dishes.json.',
        filePath: err.filePath || path.join(dataDir, 'dishes.json'),
      },
    };
  }
}

function computeStats(items) {
  const count = items.length;
  if (count === 0) {
    return {
      count: 0,
      uniqueRestaurants: 0,
      avgPrice: 0,
      minPrice: 0,
      maxPrice: 0,
      avgRating: 0,
      avgPrepMinutes: 0,
      jainFriendlyCount: 0,
      jainFriendlyPct: 0,
      allergenFreeCount: 0,
      byVegType: { veg: 0, egg: 0, nonveg: 0 },
      allergenCounts: [],
    };
  }

  let priceSum = 0;
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let ratingSum = 0;
  let prepSum = 0;
  let jainFriendlyCount = 0;
  let allergenFreeCount = 0;
  const restaurantIds = new Set();
  const byVegType = { veg: 0, egg: 0, nonveg: 0 };
  const allergenCounter = new Map();

  for (const d of items) {
    priceSum += d.price;
    if (d.price < minPrice) minPrice = d.price;
    if (d.price > maxPrice) maxPrice = d.price;
    ratingSum += d.rating;
    prepSum += d.prep_minutes;
    if (d.jain_friendly) jainFriendlyCount += 1;
    const safeAllergens = Array.isArray(d.allergens) ? d.allergens : [];
    if (safeAllergens.length === 0) allergenFreeCount += 1;
    restaurantIds.add(d.restaurant_id);
    byVegType[d.veg_type] = (byVegType[d.veg_type] || 0) + 1;
    for (const a of safeAllergens) {
      allergenCounter.set(a, (allergenCounter.get(a) || 0) + 1);
    }
  }

  const allergenCounts = [...allergenCounter.entries()]
    .map(([name, cnt]) => ({ name, count: cnt }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    count,
    uniqueRestaurants: restaurantIds.size,
    avgPrice: Math.round((priceSum / count) * 100) / 100,
    minPrice,
    maxPrice,
    avgRating: Math.round((ratingSum / count) * 100) / 100,
    avgPrepMinutes: Math.round((prepSum / count) * 10) / 10,
    jainFriendlyCount,
    jainFriendlyPct: Math.round((jainFriendlyCount / count) * 1000) / 10,
    allergenFreeCount,
    byVegType,
    allergenCounts,
  };
}

function serializeDish(d) {
  return {
    id: d.id,
    restaurant_id: d.restaurant_id,
    restaurant_name: d.restaurant_name,
    city: d.city,
    cuisine: d.cuisine,
    restaurant_is_open: d.restaurant_is_open,
    restaurant_open_hours: d.restaurant_open_hours,
    name: d.name,
    veg_type: d.veg_type,
    jain_friendly: d.jain_friendly,
    spice_level: d.spice_level,
    allergens: Array.isArray(d.allergens) ? d.allergens : [],
    price: d.price,
    prep_minutes: d.prep_minutes,
    rating: d.rating,
  };
}

function parseListParam(value) {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function filterAndSortDishes(allDishes, searchParams) {
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const vegTypeParam = (searchParams.get('veg_type') || 'all').trim().toLowerCase();
  const vegTypes = vegTypeParam === 'all' ? [] : parseListParam(vegTypeParam);
  const jainParam = (searchParams.get('jain_friendly') || 'all').trim().toLowerCase();
  const maxPriceRaw = searchParams.get('max_price');
  const maxPrice = maxPriceRaw !== null && maxPriceRaw.trim() !== '' ? Number(maxPriceRaw) : null;
  const allergens = parseListParam(searchParams.get('allergens'));
  const allergenMode =
    (searchParams.get('allergen_mode') || 'exclude').trim().toLowerCase() === 'include'
      ? 'include'
      : 'exclude';
  const city = (searchParams.get('city') || '').trim().toLowerCase();
  const openOnly = searchParams.get('open_only') === 'true';
  const sort = (searchParams.get('sort') || 'id_asc').trim().toLowerCase();

  const nonSearchFiltered = allDishes.filter((d) => {
    if (vegTypes.length > 0 && !vegTypes.includes(d.veg_type)) {
      return false;
    }
    if (jainParam === 'true' && !d.jain_friendly) {
      return false;
    }
    if (jainParam === 'false' && d.jain_friendly) {
      return false;
    }
    if (maxPrice !== null && Number.isFinite(maxPrice) && d.price > maxPrice) {
      return false;
    }
    if (allergens.length > 0) {
      const allergenSet = d._allergenSet instanceof Set ? d._allergenSet : new Set();
      if (allergenMode === 'exclude') {
        if (allergens.some((a) => allergenSet.has(a))) return false;
      } else {
        if (!allergens.every((a) => allergenSet.has(a))) return false;
      }
    }
    if (city && city !== 'all' && d.city.toLowerCase() !== city) {
      return false;
    }
    if (openOnly && !d.restaurant_is_open) {
      return false;
    }
    return true;
  });

  let filtered = nonSearchFiltered;
  if (terms.length > 0) {
    // Prefer exact phrase match (e.g. "Chaat Hub 1") before falling back to multi-term AND (e.g. "dosa bengaluru").
    const phraseMatches =
      terms.length > 1 ? nonSearchFiltered.filter((d) => d._search.includes(q)) : [];
    filtered =
      phraseMatches.length > 0
        ? phraseMatches
        : nonSearchFiltered.filter((d) => terms.every((t) => d._search.includes(t)));
  }

  const sorted = filtered.slice();
  switch (sort) {
    case 'price_asc':
      sorted.sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
      break;
    case 'price_desc':
      sorted.sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
      break;
    case 'rating_desc':
      sorted.sort((a, b) => b.rating - a.rating || a.price - b.price || a.id.localeCompare(b.id));
      break;
    case 'rating_asc':
      sorted.sort((a, b) => a.rating - b.rating || a.price - b.price || a.id.localeCompare(b.id));
      break;
    case 'prep_asc':
      sorted.sort((a, b) => a.prep_minutes - b.prep_minutes || b.rating - a.rating);
      break;
    case 'prep_desc':
      sorted.sort((a, b) => b.prep_minutes - a.prep_minutes || b.rating - a.rating);
      break;
    case 'name_asc':
      sorted.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      break;
    case 'id_asc':
    default:
      sorted.sort((a, b) => a.id.localeCompare(b.id));
      break;
  }

  return sorted;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  let decoded;
  try {
    decoded = decodeURIComponent(safePath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (!STATIC_FILES.has(decoded)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const filePath = path.join(STATIC_DIR, decoded.slice(1));
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function createRequestHandler(initialDataset, options = {}) {
  let state = initialDataset;
  const dataDir = options.dataDir || initialDataset.dataDir;

  return (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api/reload' && req.method === 'POST') {
      state = tryLoadDataset(dataDir);
      if (!state.loaded) {
        sendJson(res, 503, { ok: false, error: state.error });
        return;
      }
      sendJson(res, 200, { ok: true, meta: state.meta });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed' } });
      return;
    }

    if (url.pathname === '/health') {
      if (!state.loaded) {
        sendJson(res, 503, { ok: false, error: state.error });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        dishes: state.meta.totalDishes,
        validationValid: state.validation.isValid,
      });
      return;
    }

    if (url.pathname === '/data/dishes.json') {
      const dishesPath = path.join(dataDir, 'dishes.json');
      if (!fs.existsSync(dishesPath)) {
        sendJson(res, 404, { error: { code: 'FILE_NOT_FOUND', message: 'dishes.json not found' } });
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(dishesPath).pipe(res);
      return;
    }

    if (url.pathname === '/data/restaurants.json') {
      const restPath = path.join(dataDir, 'restaurants.json');
      if (!fs.existsSync(restPath)) {
        sendJson(res, 404, { error: { code: 'FILE_NOT_FOUND', message: 'restaurants.json not found' } });
        return;
      }
      try {
        const rawRest = JSON.parse(fs.readFileSync(restPath, 'utf8'));
        const sanitized = Array.isArray(rawRest)
          ? rawRest.map((r) => ({
              id: r.id,
              name: r.name,
              city: r.city,
              cuisine: r.cuisine,
              rating: r.rating,
              open_hours: r.open_hours,
              is_open: r.is_open,
              price_band: r.price_band,
            }))
          : [];
        sendJson(res, 200, sanitized);
      } catch {
        sendJson(res, 500, { error: { code: 'INVALID_JSON', message: 'Invalid restaurants.json' } });
      }
      return;
    }

    if (url.pathname === '/api/meta') {
      if (!state.loaded) {
        sendJson(res, 503, { error: state.error });
        return;
      }
      sendJson(res, 200, state.meta);
      return;
    }

    if (url.pathname === '/api/validation') {
      if (!state.loaded) {
        sendJson(res, 503, { error: state.error });
        return;
      }
      sendJson(res, 200, state.validation);
      return;
    }

    if (url.pathname === '/api/dishes') {
      if (!state.loaded) {
        sendJson(res, 503, { error: state.error });
        return;
      }
      const matched = filterAndSortDishes(state.dishes, url.searchParams);
      const total = matched.length;
      const pageSizeRaw = Number(url.searchParams.get('page_size')) || 24;
      const pageSize = Math.min(Math.max(Math.floor(pageSizeRaw), 1), 200);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const pageRaw = Number(url.searchParams.get('page')) || 1;
      const page = Math.min(Math.max(Math.floor(pageRaw), 1), totalPages);
      const start = (page - 1) * pageSize;
      const items = matched.slice(start, start + pageSize).map(serializeDish);

      sendJson(res, 200, {
        total,
        datasetTotal: state.meta.totalDishes,
        page,
        pageSize,
        totalPages,
        stats: computeStats(matched),
        items,
      });
      return;
    }

    serveStatic(url.pathname, res);
  };
}

function createServer(initialDataset, options = {}) {
  return http.createServer(createRequestHandler(initialDataset, options));
}

if (require.main === module) {
  const dataDir = resolveDataDir();
  const dataset = tryLoadDataset(dataDir);
  const server = createServer(dataset, { dataDir });

  server.listen(PORT, HOST, () => {
    if (!dataset.loaded) {
      console.error(
        `[ERROR] Dishes Explorer started in error state at http://${HOST}:${PORT}: ` +
          `${dataset.error.code} - ${dataset.error.message}`
      );
      return;
    }

    console.log(
      `Dishes Explorer running at http://${HOST}:${PORT} ` +
        `(${dataset.meta.totalDishes} dishes, ${dataset.meta.totalRestaurants} restaurants from ${dataDir})`
    );
    const v = dataset.validation;
    if (v.isValid) {
      console.log(
        `Validation passed: 0 missing/invalid fields, 0 duplicate IDs, ${v.emptyAllergensCount} dishes with empty allergens.`
      );
    } else {
      console.warn(
        `[WARN] Validation found issues in dishes.json: ` +
          `${v.missingFieldIssueCount} rows with missing/invalid fields, ` +
          `${v.duplicateIdCount} duplicate ID(s) (${v.duplicateRowCount} extra rows), ` +
          `${v.invalidEntriesCount} non-object entries.`
      );
    }
    if (dataset.restaurantsWarning) {
      console.warn(`[WARN] ${dataset.restaurantsWarning}`);
    }
  });
}

module.exports = {
  REQUIRED_FIELDS,
  resolveDataDir,
  normalizeAllergens,
  validateDishes,
  loadDataset,
  tryLoadDataset,
  filterAndSortDishes,
  computeStats,
  createRequestHandler,
  createServer,
};
