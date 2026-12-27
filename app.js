(() => {
  'use strict';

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

  const MAX_SAMPLE_ISSUES = 50;

  // Relative paths only — works on root domains and subpaths (e.g. GitHub Pages /dishes-explorer/).
  const DISHES_CANDIDATES = [
    './data/dishes.json',
    '../twiggy_genie_v1/dishes.json',
    './dishes.json',
  ];

  const DEFAULT_STATE = {
    q: '',
    veg_type: 'all',
    jain_friendly: 'all',
    max_price: null,
    allergens: [],
    allergen_mode: 'exclude',
    city: 'all',
    open_only: false,
    sort: 'id_asc',
    page: 1,
    page_size: 24,
    view: 'grid',
  };

  let allDishes = [];
  let meta = null;
  let state = { ...DEFAULT_STATE };
  let searchTimer = null;

  const el = {
    subtitle: document.getElementById('dataset-subtitle'),
    errorBanner: document.getElementById('error-banner'),
    loadErrorState: document.getElementById('load-error-state'),
    loadErrorTitle: document.getElementById('load-error-title'),
    loadErrorMessage: document.getElementById('load-error-message'),
    loadErrorMeta: document.getElementById('load-error-meta'),
    retryLoadBtn: document.getElementById('retry-load-btn'),
    validationBanner: document.getElementById('validation-banner'),
    validationSummary: document.getElementById('validation-summary'),
    validationSub: document.getElementById('validation-sub'),
    validationToggleBtn: document.getElementById('validation-toggle-btn'),
    validationDetails: document.getElementById('validation-details'),
    appContent: document.getElementById('app-content'),
    statCount: document.getElementById('stat-count'),
    statRestaurants: document.getElementById('stat-restaurants'),
    statAvgPrice: document.getElementById('stat-avg-price'),
    statPriceRange: document.getElementById('stat-price-range'),
    statAvgRating: document.getElementById('stat-avg-rating'),
    statAvgPrep: document.getElementById('stat-avg-prep'),
    statJain: document.getElementById('stat-jain'),
    statAllergenFree: document.getElementById('stat-allergen-free'),
    vegLegend: document.getElementById('veg-legend'),
    segVeg: document.getElementById('seg-veg'),
    segEgg: document.getElementById('seg-egg'),
    segNonveg: document.getElementById('seg-nonveg'),
    searchInput: document.getElementById('search-input'),
    vegGroup: document.getElementById('veg-group'),
    jainGroup: document.getElementById('jain-group'),
    maxPriceRange: document.getElementById('max-price-range'),
    maxPriceInput: document.getElementById('max-price-input'),
    clearPriceBtn: document.getElementById('clear-price-btn'),
    priceHintMin: document.getElementById('price-hint-min'),
    priceHintMax: document.getElementById('price-hint-max'),
    allergenMode: document.getElementById('allergen-mode'),
    allergenHelp: document.getElementById('allergen-help'),
    allergenChips: document.getElementById('allergen-chips'),
    cityGroup: document.getElementById('city-group'),
    citySelect: document.getElementById('city-select'),
    openGroup: document.getElementById('open-group'),
    openOnlyCheckbox: document.getElementById('open-only-checkbox'),
    sortSelect: document.getElementById('sort-select'),
    pageSizeSelect: document.getElementById('page-size-select'),
    viewGridBtn: document.getElementById('view-grid-btn'),
    viewTableBtn: document.getElementById('view-table-btn'),
    resultsCount: document.getElementById('results-count'),
    activeFilters: document.getElementById('active-filters'),
    resultsGrid: document.getElementById('results-grid'),
    resultsTableWrap: document.getElementById('results-table-wrap'),
    resultsTableBody: document.getElementById('results-table-body'),
    emptyState: document.getElementById('empty-state'),
    pagination: document.getElementById('pagination'),
    filtersPanel: document.querySelector('.filters-panel'),
    mobileFilterToggle: document.getElementById('mobile-filter-toggle'),
    activeFilterBadge: document.getElementById('active-filter-badge'),
    dataNotesStatus: document.getElementById('data-notes-status'),
    noteSpice: document.getElementById('note-spice'),
    noteAllergens: document.getElementById('note-allergens'),
    headerResetBtn: document.getElementById('header-reset-btn'),
    panelResetBtn: document.getElementById('panel-reset-btn'),
    emptyResetBtn: document.getElementById('empty-reset-btn'),
  };

  function node(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function formatLabel(value) {
    return String(value)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function formatCurrency(val) {
    return `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }

  function formatNumber(val) {
    return Number(val).toLocaleString('en-IN');
  }

  function vegLabel(type) {
    if (type === 'veg') return 'Veg';
    if (type === 'egg') return 'Egg';
    if (type === 'nonveg') return 'Non-veg';
    return formatLabel(type);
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
    const seenIds = new Map();
    const missingFieldIssues = [];
    let missingFieldIssueCount = 0;
    let invalidEntriesCount = 0;
    let invalidAllergensCount = 0;
    let emptyAllergensCount = 0;
    let validRecords = 0;
    let zeroSpiceCount = 0;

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

      if (item.spice_level === 0) zeroSpiceCount += 1;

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

    return {
      isValid:
        invalidEntriesCount === 0 &&
        missingFieldIssueCount === 0 &&
        allDuplicates.length === 0,
      totalRecords: rawDishes.length,
      validRecords,
      invalidEntriesCount,
      missingFieldIssueCount,
      duplicateIdCount: allDuplicates.length,
      duplicateRowCount,
      emptyAllergensCount,
      invalidAllergensCount,
      zeroSpiceCount,
      missingFieldIssues,
      duplicateIds: allDuplicates.slice(0, MAX_SAMPLE_ISSUES),
      issuesTruncated:
        missingFieldIssueCount > MAX_SAMPLE_ISSUES || allDuplicates.length > MAX_SAMPLE_ISSUES,
    };
  }

  async function fetchFirstAvailableJson(candidates) {
    let lastError = null;
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) {
          lastError = new Error(`HTTP ${res.status} loading ${url}`);
          continue;
        }
        const text = await res.text();
        if (!text.trim()) {
          const err = new Error(`${url} is empty.`);
          err.code = 'EMPTY_FILE';
          err.filePath = url;
          throw err;
        }
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch (parseErr) {
          const err = new Error(`Invalid JSON in ${url}: ${parseErr.message}`);
          err.code = 'INVALID_JSON';
          err.filePath = url;
          throw err;
        }
        return { url, data: parsed };
      } catch (err) {
        if (err.code === 'EMPTY_FILE' || err.code === 'INVALID_JSON') throw err;
        lastError = err;
      }
    }
    const err = new Error(
      lastError
        ? `Could not load dishes.json (${lastError.message}). Checked: ${candidates.join(', ')}.`
        : `dishes.json could not be found. Checked: ${candidates.join(', ')}.`
    );
    err.code = 'FILE_NOT_FOUND';
    err.filePath = candidates[0];
    throw err;
  }

  async function loadRestaurantsRelative(dishesUrl) {
    const restUrl = dishesUrl.replace(/dishes\.json$/i, 'restaurants.json');
    try {
      const res = await fetch(restUrl, { cache: 'no-store' });
      if (!res.ok) return { restaurants: [], loaded: false, warning: null };
      const raw = await res.json();
      if (!Array.isArray(raw)) {
        return {
          restaurants: [],
          loaded: false,
          warning: 'restaurants.json is not an array; continuing with restaurant IDs only.',
        };
      }
      return { restaurants: raw, loaded: true, warning: null };
    } catch {
      return {
        restaurants: [],
        loaded: false,
        warning: null,
      };
    }
  }

  function buildDataset(rawDishes, rawRestaurants, restaurantsLoaded, restaurantsWarning) {
    const validation = validateDishes(rawDishes);
    const restaurantMap = new Map();

    for (const r of rawRestaurants) {
      if (!r || typeof r !== 'object' || !r.id) continue;
      // Deliberately ignore `description` (dataset README flags prompt injections).
      restaurantMap.set(String(r.id), {
        id: String(r.id),
        name: String(r.name ?? r.id ?? 'Unknown'),
        city: String(r.city ?? ''),
        cuisine: String(r.cuisine ?? ''),
        open_hours: String(r.open_hours ?? ''),
        is_open: Boolean(r.is_open),
      });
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
      if (d === null || typeof d !== 'object' || Array.isArray(d)) continue;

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
      dishes,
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

  function filterAndSortDishes() {
    const q = state.q.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    const vegType = state.veg_type;
    const jainParam = state.jain_friendly;
    const maxPrice = state.max_price;
    const selectedAllergens = state.allergens.map((a) => a.toLowerCase());
    const allergenMode = state.allergen_mode;
    const city = state.city.toLowerCase();
    const openOnly = state.open_only;

    const nonSearchFiltered = allDishes.filter((d) => {
      if (vegType !== 'all' && d.veg_type !== vegType) return false;
      if (jainParam === 'true' && !d.jain_friendly) return false;
      if (jainParam === 'false' && d.jain_friendly) return false;
      if (maxPrice !== null && Number.isFinite(maxPrice) && d.price > maxPrice) return false;
      if (selectedAllergens.length > 0) {
        if (allergenMode === 'exclude') {
          if (selectedAllergens.some((a) => d._allergenSet.has(a))) return false;
        } else if (!selectedAllergens.every((a) => d._allergenSet.has(a))) {
          return false;
        }
      }
      if (city !== 'all' && d.city.toLowerCase() !== city) return false;
      if (openOnly && !d.restaurant_is_open) return false;
      return true;
    });

    let filtered = nonSearchFiltered;
    if (terms.length > 0) {
      // Prefer exact phrase match (e.g. "Chaat Hub 1") before falling back to multi-term AND.
      const phraseMatches =
        terms.length > 1 ? nonSearchFiltered.filter((d) => d._search.includes(q)) : [];
      filtered =
        phraseMatches.length > 0
          ? phraseMatches
          : nonSearchFiltered.filter((d) => terms.every((t) => d._search.includes(t)));
    }

    const sorted = filtered.slice();
    switch (state.sort) {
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

    for (const d of items) {
      priceSum += d.price;
      if (d.price < minPrice) minPrice = d.price;
      if (d.price > maxPrice) maxPrice = d.price;
      ratingSum += d.rating;
      prepSum += d.prep_minutes;
      if (d.jain_friendly) jainFriendlyCount += 1;
      if (!Array.isArray(d.allergens) || d.allergens.length === 0) allergenFreeCount += 1;
      restaurantIds.add(d.restaurant_id);
      byVegType[d.veg_type] = (byVegType[d.veg_type] || 0) + 1;
    }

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
    };
  }

  function showError(message) {
    if (!message) {
      el.errorBanner.hidden = true;
      el.errorBanner.textContent = '';
      return;
    }
    el.errorBanner.hidden = false;
    el.errorBanner.textContent = message;
  }

  function showLoadError(errorInfo) {
    el.appContent.hidden = true;
    el.validationBanner.hidden = true;
    el.headerResetBtn.disabled = true;
    el.loadErrorState.hidden = false;
    el.subtitle.textContent = 'Failed to load dishes.json';

    const code = errorInfo?.code || 'LOAD_ERROR';
    const message =
      errorInfo?.message || 'Could not load dishes.json. Check the file path and retry.';
    const filePath = errorInfo?.filePath || '';

    el.loadErrorTitle.textContent =
      code === 'INVALID_JSON'
        ? 'dishes.json contains invalid JSON'
        : code === 'FILE_NOT_FOUND'
          ? 'dishes.json could not be found'
          : code === 'EMPTY_FILE'
            ? 'dishes.json is empty'
            : code === 'INVALID_ROOT_TYPE'
              ? 'dishes.json has an unexpected format'
              : 'Could not load dishes.json';

    el.loadErrorMessage.textContent = message;

    const metaParts = [`Code: ${code}`];
    if (filePath) metaParts.push(`File: ${filePath}`);
    el.loadErrorMeta.textContent = metaParts.join(' · ');
    el.loadErrorMeta.hidden = false;
  }

  function hideLoadError() {
    el.loadErrorState.hidden = true;
    el.appContent.hidden = false;
    el.headerResetBtn.disabled = false;
  }

  function renderValidationBanner(validation, restaurantsWarning) {
    const hasValidationIssues = validation && !validation.isValid;
    if (!hasValidationIssues && !restaurantsWarning) {
      el.validationBanner.hidden = true;
      return;
    }

    el.validationBanner.hidden = false;
    const summaryParts = [];
    if (validation && validation.missingFieldIssueCount > 0) {
      summaryParts.push(`${validation.missingFieldIssueCount} row(s) with missing/invalid fields`);
    }
    if (validation && validation.invalidEntriesCount > 0) {
      summaryParts.push(`${validation.invalidEntriesCount} non-object entry(ies) skipped`);
    }
    if (validation && validation.duplicateIdCount > 0) {
      summaryParts.push(
        `${validation.duplicateIdCount} duplicate ID(s) (${validation.duplicateRowCount} extra row(s))`
      );
    }
    if (restaurantsWarning) {
      summaryParts.push(restaurantsWarning);
    }

    el.validationSummary.textContent = hasValidationIssues
      ? 'Data quality issues detected in dishes.json'
      : 'Warning loading companion data';
    el.validationSub.textContent = summaryParts.join(' · ');

    el.validationDetails.replaceChildren();
    if (validation && (validation.duplicateIds?.length || validation.missingFieldIssues?.length)) {
      el.validationToggleBtn.hidden = false;
      if (validation.duplicateIds.length > 0) {
        el.validationDetails.appendChild(node('strong', null, 'Duplicate IDs'));
        const ul = node('ul', 'validation-list');
        for (const dup of validation.duplicateIds) {
          ul.appendChild(
            node(
              'li',
              null,
              `ID "${dup.id}" appears ${dup.count} times at row indices [${dup.indices.join(', ')}]`
            )
          );
        }
        el.validationDetails.appendChild(ul);
      }

      if (validation.missingFieldIssues.length > 0) {
        el.validationDetails.appendChild(node('strong', null, 'Missing / invalid fields'));
        const ul = node('ul', 'validation-list');
        for (const issue of validation.missingFieldIssues) {
          const bits = [];
          if (issue.reason) bits.push(issue.reason);
          if (issue.missingFields?.length) bits.push(`missing: ${issue.missingFields.join(', ')}`);
          if (issue.invalidFields?.length) bits.push(`invalid: ${issue.invalidFields.join(', ')}`);
          const label = issue.id ? `row ${issue.index} (${issue.id})` : `row ${issue.index}`;
          ul.appendChild(node('li', null, `${label}: ${bits.join('; ')}`));
        }
        el.validationDetails.appendChild(ul);
      }

      if (validation.issuesTruncated) {
        el.validationDetails.appendChild(
          node('p', 'validation-sub', 'Showing first 50 issues.')
        );
      }
    } else {
      el.validationToggleBtn.hidden = true;
    }
  }

  function buildQueryParams() {
    const params = new URLSearchParams();
    if (state.q.trim()) params.set('q', state.q.trim());
    if (state.veg_type !== 'all') params.set('veg_type', state.veg_type);
    if (state.jain_friendly !== 'all') params.set('jain_friendly', state.jain_friendly);
    if (state.max_price !== null && Number.isFinite(state.max_price)) {
      params.set('max_price', String(state.max_price));
    }
    if (state.allergens.length > 0) {
      params.set('allergens', state.allergens.join(','));
      if (state.allergen_mode !== 'exclude') {
        params.set('allergen_mode', state.allergen_mode);
      }
    }
    if (state.city !== 'all') params.set('city', state.city);
    if (state.open_only) params.set('open_only', 'true');
    if (state.sort !== 'id_asc') params.set('sort', state.sort);
    if (state.page !== 1) params.set('page', String(state.page));
    if (state.page_size !== 24) params.set('page_size', String(state.page_size));
    return params;
  }

  function syncUrlFromState() {
    const params = buildQueryParams();
    if (state.view !== 'grid') params.set('view', state.view);
    const qs = params.toString();
    const target = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', target);
  }

  function hydrateStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    state.q = params.get('q') || '';
    state.veg_type = params.get('veg_type') || 'all';
    state.jain_friendly = params.get('jain_friendly') || 'all';
    const mp = params.get('max_price');
    state.max_price = mp !== null && mp !== '' && Number.isFinite(Number(mp)) ? Number(mp) : null;
    const al = params.get('allergens');
    state.allergens = al ? al.split(',').map((s) => s.trim()).filter(Boolean) : [];
    state.allergen_mode = params.get('allergen_mode') === 'include' ? 'include' : 'exclude';
    state.city = params.get('city') || 'all';
    state.open_only = params.get('open_only') === 'true';
    state.sort = params.get('sort') || 'id_asc';
    const pageNum = Number(params.get('page'));
    state.page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
    const ps = Number(params.get('page_size'));
    state.page_size = [24, 48, 96].includes(ps) ? ps : 24;
    state.view = params.get('view') === 'table' ? 'table' : 'grid';
  }

  function syncControlsFromState() {
    el.searchInput.value = state.q;
    el.sortSelect.value = state.sort;
    el.pageSizeSelect.value = String(state.page_size);
    el.citySelect.value = state.city;
    el.openOnlyCheckbox.checked = state.open_only;

    for (const btn of el.vegGroup.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('is-active', btn.dataset.value === state.veg_type);
    }
    for (const btn of el.jainGroup.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('is-active', btn.dataset.value === state.jain_friendly);
    }
    for (const btn of el.allergenMode.querySelectorAll('.mode-btn')) {
      btn.classList.toggle('is-active', btn.dataset.value === state.allergen_mode);
    }
    el.allergenHelp.textContent =
      state.allergen_mode === 'exclude'
        ? 'Hide dishes containing selected allergens.'
        : 'Show only dishes containing all selected allergens.';

    const maxBound = meta ? meta.priceRange.max : 1000;
    if (state.max_price === null) {
      el.maxPriceRange.value = String(maxBound);
      el.maxPriceInput.value = '';
      el.clearPriceBtn.hidden = true;
    } else {
      el.maxPriceRange.value = String(Math.min(state.max_price, maxBound));
      el.maxPriceInput.value = String(state.max_price);
      el.clearPriceBtn.hidden = false;
    }

    for (const chip of el.allergenChips.querySelectorAll('.chip')) {
      const selected = state.allergens.includes(chip.dataset.value);
      chip.classList.toggle('is-selected-exclude', selected && state.allergen_mode === 'exclude');
      chip.classList.toggle('is-selected-include', selected && state.allergen_mode === 'include');
      chip.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }

    el.viewGridBtn.classList.toggle('is-active', state.view === 'grid');
    el.viewTableBtn.classList.toggle('is-active', state.view === 'table');
  }

  function renderStats(stats, datasetTotal) {
    el.statCount.textContent = `${formatNumber(stats.count)} / ${formatNumber(datasetTotal)}`;
    el.statRestaurants.textContent = `Across ${formatNumber(stats.uniqueRestaurants)} restaurant${
      stats.uniqueRestaurants === 1 ? '' : 's'
    }`;

    if (stats.count === 0) {
      el.statAvgPrice.textContent = '—';
      el.statPriceRange.textContent = 'No matching dishes';
      el.statAvgRating.textContent = '—';
      el.statAvgPrep.textContent = '—';
      el.statJain.textContent = '0';
      el.statAllergenFree.textContent = '0 allergen-free';
    } else {
      el.statAvgPrice.textContent = formatCurrency(stats.avgPrice);
      el.statPriceRange.textContent = `Range: ${formatCurrency(stats.minPrice)} – ${formatCurrency(
        stats.maxPrice
      )}`;
      el.statAvgRating.textContent = `★ ${stats.avgRating.toFixed(2)}`;
      el.statAvgPrep.textContent = `Avg prep: ${stats.avgPrepMinutes} min`;
      el.statJain.textContent = `${formatNumber(stats.jainFriendlyCount)} (${stats.jainFriendlyPct}%)`;
      el.statAllergenFree.textContent = `${formatNumber(stats.allergenFreeCount)} with no listed allergens`;
    }

    const total = stats.count || 1;
    const vegCount = stats.byVegType.veg || 0;
    const eggCount = stats.byVegType.egg || 0;
    const nonvegCount = stats.byVegType.nonveg || 0;

    el.segVeg.style.width = `${stats.count ? (vegCount / total) * 100 : 0}%`;
    el.segEgg.style.width = `${stats.count ? (eggCount / total) * 100 : 0}%`;
    el.segNonveg.style.width = `${stats.count ? (nonvegCount / total) * 100 : 0}%`;

    el.vegLegend.replaceChildren();
    const parts = [
      ['Veg', vegCount, 'dot-veg'],
      ['Egg', eggCount, 'dot-egg'],
      ['Non-veg', nonvegCount, 'dot-nonveg'],
    ];
    for (const [label, cnt, dotClass] of parts) {
      const pct = stats.count ? Math.round((cnt / stats.count) * 100) : 0;
      const item = node('span', 'legend-item');
      item.appendChild(node('span', `diet-dot ${dotClass}`));
      item.appendChild(document.createTextNode(`${label}: ${formatNumber(cnt)} (${pct}%)`));
      el.vegLegend.appendChild(item);
    }
  }

  function renderActiveFilters() {
    el.activeFilters.replaceChildren();
    const pills = [];

    if (state.q.trim()) {
      pills.push([`Search: "${state.q.trim()}"`, () => { state.q = ''; }]);
    }
    if (state.veg_type !== 'all') {
      pills.push([`Diet: ${vegLabel(state.veg_type)}`, () => { state.veg_type = 'all'; }]);
    }
    if (state.jain_friendly !== 'all') {
      pills.push([
        state.jain_friendly === 'true' ? 'Jain-friendly only' : 'Non-Jain only',
        () => { state.jain_friendly = 'all'; },
      ]);
    }
    if (state.max_price !== null) {
      pills.push([`Max ${formatCurrency(state.max_price)}`, () => { state.max_price = null; }]);
    }
    for (const allergen of state.allergens) {
      const prefix = state.allergen_mode === 'exclude' ? 'No' : 'Has';
      pills.push([
        `${prefix} ${formatLabel(allergen)}`,
        () => {
          state.allergens = state.allergens.filter((a) => a !== allergen);
        },
      ]);
    }
    if (state.city !== 'all') {
      pills.push([`City: ${state.city}`, () => { state.city = 'all'; }]);
    }
    if (state.open_only) {
      pills.push(['Open restaurants only', () => { state.open_only = false; }]);
    }

    if (pills.length === 0) {
      el.activeFilters.hidden = true;
      el.activeFilterBadge.hidden = true;
      el.activeFilterBadge.textContent = '0';
      return;
    }

    el.activeFilterBadge.hidden = false;
    el.activeFilterBadge.textContent = String(pills.length);
    el.activeFilters.hidden = false;
    for (const [label, clearFn] of pills) {
      const pill = node('span', 'active-pill', label);
      const btn = node('button', null, '×');
      btn.type = 'button';
      btn.setAttribute('aria-label', `Remove filter ${label}`);
      btn.addEventListener('click', () => {
        clearFn();
        state.page = 1;
        syncControlsFromState();
        renderResults();
      });
      pill.appendChild(btn);
      el.activeFilters.appendChild(pill);
    }
  }

  function buildSpiceMeter(level) {
    const wrap = node('span', 'spice-meter');
    wrap.setAttribute('title', `Spice level: ${level}/5`);
    wrap.setAttribute('aria-label', `Spice level ${level} out of 5`);
    wrap.appendChild(node('span', null, 'Spice'));
    for (let i = 1; i <= 5; i += 1) {
      wrap.appendChild(node('span', i <= level ? 'spice-bar is-filled' : 'spice-bar'));
    }
    return wrap;
  }

  function buildBadgeRow(dish) {
    const badges = node('div', 'badge-row');
    const vegClass =
      dish.veg_type === 'veg'
        ? 'badge-veg'
        : dish.veg_type === 'egg'
          ? 'badge-egg'
          : 'badge-nonveg';
    badges.appendChild(node('span', `badge ${vegClass}`, vegLabel(dish.veg_type)));
    if (dish.jain_friendly) {
      badges.appendChild(node('span', 'badge badge-jain', 'Jain'));
    }
    if (!dish.restaurant_is_open) {
      badges.appendChild(node('span', 'badge badge-closed', 'Closed'));
    }
    return badges;
  }

  function renderGrid(items) {
    el.resultsGrid.replaceChildren();
    for (const d of items) {
      const card = node('article', 'dish-card');

      const top = node('div', 'card-top');
      top.appendChild(buildBadgeRow(d));
      top.appendChild(node('span', 'dish-price', formatCurrency(d.price)));
      card.appendChild(top);

      const titleWrap = node('div');
      titleWrap.appendChild(node('h3', 'dish-title', d.name));
      titleWrap.appendChild(node('span', 'dish-id', d.id));
      card.appendChild(titleWrap);

      const restLine = node('div', 'restaurant-line');
      restLine.appendChild(node('strong', null, d.restaurant_name));
      const extras = [d.restaurant_id, d.city, d.cuisine].filter(Boolean).join(' · ');
      if (extras) restLine.appendChild(document.createTextNode(` — ${extras}`));
      card.appendChild(restLine);

      const metaRow = node('div', 'meta-row');
      metaRow.appendChild(node('span', null, `★ ${d.rating.toFixed(1)}`));
      metaRow.appendChild(node('span', null, `${d.prep_minutes} min`));
      metaRow.appendChild(buildSpiceMeter(d.spice_level));
      card.appendChild(metaRow);

      const allergenRow = node('div', 'allergen-row');
      const dishAllergens = Array.isArray(d.allergens) ? d.allergens : [];
      if (dishAllergens.length === 0) {
        allergenRow.appendChild(node('span', 'allergen-none', 'No listed allergens'));
      } else {
        for (const a of dishAllergens) {
          allergenRow.appendChild(node('span', 'allergen-pill', formatLabel(a)));
        }
      }
      card.appendChild(allergenRow);

      el.resultsGrid.appendChild(card);
    }
  }

  function renderTable(items) {
    el.resultsTableBody.replaceChildren();
    for (const d of items) {
      const tr = node('tr');
      tr.appendChild(node('td', 'dish-id', d.id));

      const dishTd = node('td');
      dishTd.appendChild(node('strong', null, d.name));
      if (d.jain_friendly) dishTd.appendChild(node('span', 'table-sub', 'Jain-friendly'));
      tr.appendChild(dishTd);

      const restTd = node('td');
      restTd.appendChild(document.createTextNode(d.restaurant_name));
      const restMeta = [d.restaurant_id, d.city, !d.restaurant_is_open ? 'Closed' : '']
        .filter(Boolean)
        .join(' · ');
      if (restMeta) restTd.appendChild(node('span', 'table-sub', restMeta));
      tr.appendChild(restTd);

      const dietTd = node('td');
      const vegClass =
        d.veg_type === 'veg' ? 'badge-veg' : d.veg_type === 'egg' ? 'badge-egg' : 'badge-nonveg';
      dietTd.appendChild(node('span', `badge ${vegClass}`, vegLabel(d.veg_type)));
      tr.appendChild(dietTd);

      const spiceTd = node('td');
      spiceTd.appendChild(node('span', null, `${d.spice_level}/5`));
      tr.appendChild(spiceTd);

      const alTd = node('td');
      const dishAllergens = Array.isArray(d.allergens) ? d.allergens : [];
      if (dishAllergens.length === 0) {
        alTd.appendChild(node('span', 'allergen-none', 'None'));
      } else {
        alTd.appendChild(document.createTextNode(dishAllergens.map(formatLabel).join(', ')));
      }
      tr.appendChild(alTd);

      tr.appendChild(node('td', 'num', `${d.prep_minutes} min`));
      tr.appendChild(node('td', 'num', `★ ${d.rating.toFixed(1)}`));
      tr.appendChild(node('td', 'num', formatCurrency(d.price)));

      el.resultsTableBody.appendChild(tr);
    }
  }

  function renderPagination(page, totalPages) {
    el.pagination.replaceChildren();
    if (totalPages <= 1) return;

    const addBtn = (label, targetPage, disabled, active) => {
      const btn = node('button', active ? 'page-btn is-active' : 'page-btn', label);
      btn.type = 'button';
      btn.disabled = disabled;
      if (active) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () => {
        state.page = targetPage;
        renderResults();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      el.pagination.appendChild(btn);
    };

    addBtn('Prev', page - 1, page <= 1, false);

    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

    let prev = 0;
    for (const p of sorted) {
      if (prev && p - prev > 1) el.pagination.appendChild(node('span', 'page-ellipsis', '…'));
      addBtn(String(p), p, false, p === page);
      prev = p;
    }

    addBtn('Next', page + 1, page >= totalPages, false);
  }

  function renderResults() {
    if (!meta) return;

    const matched = filterAndSortDishes();
    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / state.page_size));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    syncUrlFromState();
    renderActiveFilters();
    renderStats(computeStats(matched), meta.totalDishes);

    if (total === 0) {
      el.resultsCount.textContent = '0 dishes found';
      el.resultsGrid.hidden = true;
      el.resultsTableWrap.hidden = true;
      el.emptyState.hidden = false;
      el.pagination.replaceChildren();
      return;
    }

    const start = (state.page - 1) * state.page_size;
    const pageItems = matched.slice(start, start + state.page_size);
    const displayStart = start + 1;
    const displayEnd = Math.min(start + state.page_size, total);

    el.resultsCount.textContent = `Showing ${formatNumber(displayStart)}–${formatNumber(
      displayEnd
    )} of ${formatNumber(total)} dish${total === 1 ? '' : 'es'}`;

    el.emptyState.hidden = true;
    if (state.view === 'table') {
      el.resultsGrid.hidden = true;
      el.resultsTableWrap.hidden = false;
      renderTable(pageItems);
    } else {
      el.resultsTableWrap.hidden = true;
      el.resultsGrid.hidden = false;
      renderGrid(pageItems);
    }

    renderPagination(state.page, totalPages);
  }

  function resetAllFilters() {
    state = { ...DEFAULT_STATE, view: state.view, page_size: state.page_size };
    syncControlsFromState();
    renderResults();
  }

  function wireEvents() {
    el.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.q = el.searchInput.value;
        state.page = 1;
        renderResults();
      }, 150);
    });

    el.vegGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.veg_type = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      renderResults();
    });

    el.jainGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.jain_friendly = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      renderResults();
    });

    el.maxPriceRange.addEventListener('input', () => {
      const val = Number(el.maxPriceRange.value);
      const maxBound = meta ? meta.priceRange.max : 1000;
      if (val >= maxBound) {
        state.max_price = null;
        el.maxPriceInput.value = '';
        el.clearPriceBtn.hidden = true;
      } else {
        state.max_price = val;
        el.maxPriceInput.value = String(val);
        el.clearPriceBtn.hidden = false;
      }
      state.page = 1;
      renderResults();
    });

    el.maxPriceInput.addEventListener('input', () => {
      const raw = el.maxPriceInput.value.trim();
      if (raw === '') {
        state.max_price = null;
        el.clearPriceBtn.hidden = true;
        if (meta) el.maxPriceRange.value = String(meta.priceRange.max);
      } else {
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0) return;
        state.max_price = val;
        el.clearPriceBtn.hidden = false;
        if (meta) el.maxPriceRange.value = String(Math.min(val, meta.priceRange.max));
      }
      state.page = 1;
      renderResults();
    });

    el.clearPriceBtn.addEventListener('click', () => {
      state.max_price = null;
      state.page = 1;
      syncControlsFromState();
      renderResults();
    });

    el.allergenMode.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      state.allergen_mode = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      renderResults();
    });

    el.allergenChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const val = chip.dataset.value;
      if (state.allergens.includes(val)) {
        state.allergens = state.allergens.filter((a) => a !== val);
      } else {
        state.allergens = [...state.allergens, val];
      }
      state.page = 1;
      syncControlsFromState();
      renderResults();
    });

    el.citySelect.addEventListener('change', () => {
      state.city = el.citySelect.value;
      state.page = 1;
      renderResults();
    });

    el.openOnlyCheckbox.addEventListener('change', () => {
      state.open_only = el.openOnlyCheckbox.checked;
      state.page = 1;
      renderResults();
    });

    el.sortSelect.addEventListener('change', () => {
      state.sort = el.sortSelect.value;
      state.page = 1;
      renderResults();
    });

    el.pageSizeSelect.addEventListener('change', () => {
      state.page_size = Number(el.pageSizeSelect.value) || 24;
      state.page = 1;
      renderResults();
    });

    el.viewGridBtn.addEventListener('click', () => {
      state.view = 'grid';
      syncControlsFromState();
      renderResults();
    });

    el.viewTableBtn.addEventListener('click', () => {
      state.view = 'table';
      syncControlsFromState();
      renderResults();
    });

    el.headerResetBtn.addEventListener('click', resetAllFilters);
    el.panelResetBtn.addEventListener('click', resetAllFilters);
    el.emptyResetBtn.addEventListener('click', resetAllFilters);

    el.retryLoadBtn.addEventListener('click', async () => {
      el.retryLoadBtn.disabled = true;
      el.retryLoadBtn.textContent = 'Retrying…';
      try {
        await initDataset();
      } finally {
        el.retryLoadBtn.disabled = false;
        el.retryLoadBtn.textContent = 'Retry loading';
      }
    });

    el.validationToggleBtn.addEventListener('click', () => {
      const willOpen = el.validationDetails.hidden;
      el.validationDetails.hidden = !willOpen;
      el.validationToggleBtn.setAttribute('aria-expanded', String(willOpen));
      el.validationToggleBtn.textContent = willOpen ? 'Hide details' : 'View details';
    });

    el.mobileFilterToggle.addEventListener('click', () => {
      const isOpen = el.filtersPanel.classList.toggle('is-open');
      el.mobileFilterToggle.setAttribute('aria-expanded', String(isOpen));
      el.mobileFilterToggle.textContent = isOpen ? 'Hide filters' : 'Show filters';
    });

    document.addEventListener('keydown', (e) => {
      if (
        e.key === '/' &&
        document.activeElement !== el.searchInput &&
        !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        el.searchInput.focus();
      }
    });
  }

  async function initDataset() {
    el.subtitle.textContent = 'Loading dataset…';
    try {
      const { url: dishesUrl, data: rawDishes } = await fetchFirstAvailableJson(DISHES_CANDIDATES);
      if (!Array.isArray(rawDishes)) {
        const err = new Error(`Expected ${dishesUrl} to contain a top-level JSON array of dishes.`);
        err.code = 'INVALID_ROOT_TYPE';
        err.filePath = dishesUrl;
        throw err;
      }

      const restResult = await loadRestaurantsRelative(dishesUrl);
      const built = buildDataset(
        rawDishes,
        restResult.restaurants,
        restResult.loaded,
        restResult.warning
      );

      allDishes = built.dishes;
      meta = built.meta;

      hideLoadError();
      showError('');

      el.subtitle.textContent = `${formatNumber(meta.totalDishes)} dishes across ${formatNumber(
        meta.totalRestaurants
      )} restaurants${meta.cities.length ? ` in ${meta.cities.length} cities` : ''}`;

      renderValidationBanner(meta.validation, meta.restaurantsWarning);

      if (meta.validation) {
        el.dataNotesStatus.textContent = `${formatNumber(meta.validation.totalRecords)} dishes audited`;

        if (el.noteSpice) {
          el.noteSpice.replaceChildren();
          el.noteSpice.appendChild(document.createTextNode('Dataset notes describe a 1–5 scale, but values actually span '));
          el.noteSpice.appendChild(node('strong', null, '0–5'));
          el.noteSpice.appendChild(
            document.createTextNode(` (${formatNumber(meta.validation.zeroSpiceCount)} dishes have `)
          );
          el.noteSpice.appendChild(node('code', null, 'spice_level: 0'));
          el.noteSpice.appendChild(document.createTextNode(').'));
        }

        el.noteAllergens.replaceChildren();
        el.noteAllergens.appendChild(
          document.createTextNode(`${formatNumber(meta.validation.emptyAllergensCount)} dishes have `)
        );
        el.noteAllergens.appendChild(node('code', null, 'allergens: []'));
        el.noteAllergens.appendChild(document.createTextNode(' and are shown as '));
        el.noteAllergens.appendChild(node('em', null, 'No listed allergens'));
        el.noteAllergens.appendChild(document.createTextNode('. Values use snake_case (e.g., '));
        el.noteAllergens.appendChild(node('code', null, 'tree_nut'));
        el.noteAllergens.appendChild(document.createTextNode(').'));
      }

      el.maxPriceRange.min = String(meta.priceRange.min);
      el.maxPriceRange.max = String(meta.priceRange.max);
      el.maxPriceRange.step = '1';
      el.priceHintMin.textContent = formatCurrency(meta.priceRange.min);
      el.priceHintMax.textContent = formatCurrency(meta.priceRange.max);

      el.allergenChips.replaceChildren();
      if (meta.allergens.length === 0) {
        el.allergenChips.appendChild(
          node('span', 'allergen-none', 'No allergen tags in this dataset.')
        );
      } else {
        for (const a of meta.allergens) {
          const chip = node('button', 'chip', formatLabel(a));
          chip.type = 'button';
          chip.dataset.value = a;
          chip.setAttribute('aria-pressed', 'false');
          el.allergenChips.appendChild(chip);
        }
      }

      el.citySelect.replaceChildren();
      const allOpt = node('option', null, 'All cities');
      allOpt.value = 'all';
      el.citySelect.appendChild(allOpt);
      if (meta.cities.length > 0) {
        el.cityGroup.hidden = false;
        for (const city of meta.cities) {
          const opt = node('option', null, city);
          opt.value = city;
          el.citySelect.appendChild(opt);
        }
      } else {
        el.cityGroup.hidden = true;
      }

      el.openGroup.hidden = !meta.restaurantsLoaded;

      syncControlsFromState();
      renderResults();
    } catch (err) {
      showLoadError({
        code: err.code || 'LOAD_ERROR',
        message: err.message || 'Could not load dishes.json.',
        filePath: err.filePath || DISHES_CANDIDATES[0],
      });
    }
  }

  async function init() {
    hydrateStateFromUrl();
    wireEvents();
    await initDataset();
  }

  init();
})();
