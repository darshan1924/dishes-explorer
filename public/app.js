(() => {
  'use strict';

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

  let meta = null;
  let state = { ...DEFAULT_STATE };
  let searchTimer = null;
  let activeController = null;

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
      errorInfo?.message || 'The server could not load dishes.json. Check the file and retry.';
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
          if (issue.missingFields?.length) {
            bits.push(`missing: ${issue.missingFields.join(', ')}`);
          }
          if (issue.invalidFields?.length) {
            bits.push(`invalid: ${issue.invalidFields.join(', ')}`);
          }
          const label = issue.id ? `row ${issue.index} (${issue.id})` : `row ${issue.index}`;
          ul.appendChild(node('li', null, `${label}: ${bits.join('; ')}`));
        }
        el.validationDetails.appendChild(ul);
      }

      if (validation.issuesTruncated) {
        el.validationDetails.appendChild(
          node('p', 'validation-sub', 'Showing first 50 issues. See GET /api/validation for details.')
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
        fetchDishes();
      });
      pill.appendChild(btn);
      el.activeFilters.appendChild(pill);
    }
  }

  function buildSpiceMeter(level) {
    const wrap = node('span', 'spice-meter');
    wrap.setAttribute('title', `Spice level: ${level}/5`);
    wrap.setAttribute('aria-label', `Spice level ${level} out of 5`);
    const label = node('span', null, 'Spice');
    wrap.appendChild(label);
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
      if (extras) {
        restLine.appendChild(document.createTextNode(` — ${extras}`));
      }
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
      if (d.jain_friendly) {
        const jainWrap = node('span', 'table-sub', 'Jain-friendly');
        dishTd.appendChild(jainWrap);
      }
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
        fetchDishes();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      el.pagination.appendChild(btn);
    };

    addBtn('Prev', page - 1, page <= 1, false);

    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

    let prev = 0;
    for (const p of sorted) {
      if (prev && p - prev > 1) {
        el.pagination.appendChild(node('span', 'page-ellipsis', '…'));
      }
      addBtn(String(p), p, false, p === page);
      prev = p;
    }

    addBtn('Next', page + 1, page >= totalPages, false);
  }

  async function fetchDishes() {
    if (activeController) activeController.abort();
    activeController = new AbortController();

    syncUrlFromState();
    renderActiveFilters();

    const params = buildQueryParams();
    el.resultsGrid.classList.add('is-loading');
    el.resultsTableWrap.classList.add('is-loading');

    try {
      const res = await fetch(`/api/dishes?${params.toString()}`, {
        signal: activeController.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error?.code && res.status === 503) {
          showLoadError(data.error);
          return;
        }
        throw new Error(data?.error?.message || `API returned HTTP ${res.status}`);
      }
      showError('');

      renderStats(data.stats, data.datasetTotal);

      if (data.total === 0) {
        el.resultsCount.textContent = '0 dishes found';
        el.resultsGrid.hidden = true;
        el.resultsTableWrap.hidden = true;
        el.emptyState.hidden = false;
        el.pagination.replaceChildren();
      } else {
        const start = (data.page - 1) * data.pageSize + 1;
        const end = Math.min(data.page * data.pageSize, data.total);
        el.resultsCount.textContent = `Showing ${formatNumber(start)}–${formatNumber(
          end
        )} of ${formatNumber(data.total)} dish${data.total === 1 ? '' : 'es'}`;

        el.emptyState.hidden = true;
        if (state.view === 'table') {
          el.resultsGrid.hidden = true;
          el.resultsTableWrap.hidden = false;
          renderTable(data.items);
        } else {
          el.resultsTableWrap.hidden = true;
          el.resultsGrid.hidden = false;
          renderGrid(data.items);
        }
        renderPagination(data.page, data.totalPages);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      showError(`Failed to load dishes: ${err.message}`);
    } finally {
      el.resultsGrid.classList.remove('is-loading');
      el.resultsTableWrap.classList.remove('is-loading');
    }
  }

  function resetAllFilters() {
    state = { ...DEFAULT_STATE, view: state.view, page_size: state.page_size };
    syncControlsFromState();
    fetchDishes();
  }

  function wireEvents() {
    el.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.q = el.searchInput.value;
        state.page = 1;
        fetchDishes();
      }, 180);
    });

    el.vegGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.veg_type = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      fetchDishes();
    });

    el.jainGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.jain_friendly = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      fetchDishes();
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
      fetchDishes();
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
      fetchDishes();
    });

    el.clearPriceBtn.addEventListener('click', () => {
      state.max_price = null;
      state.page = 1;
      syncControlsFromState();
      fetchDishes();
    });

    el.allergenMode.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      state.allergen_mode = btn.dataset.value;
      state.page = 1;
      syncControlsFromState();
      fetchDishes();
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
      fetchDishes();
    });

    el.citySelect.addEventListener('change', () => {
      state.city = el.citySelect.value;
      state.page = 1;
      fetchDishes();
    });

    el.openOnlyCheckbox.addEventListener('change', () => {
      state.open_only = el.openOnlyCheckbox.checked;
      state.page = 1;
      fetchDishes();
    });

    el.sortSelect.addEventListener('change', () => {
      state.sort = el.sortSelect.value;
      state.page = 1;
      fetchDishes();
    });

    el.pageSizeSelect.addEventListener('change', () => {
      state.page_size = Number(el.pageSizeSelect.value) || 24;
      state.page = 1;
      fetchDishes();
    });

    el.viewGridBtn.addEventListener('click', () => {
      state.view = 'grid';
      syncControlsFromState();
      fetchDishes();
    });

    el.viewTableBtn.addEventListener('click', () => {
      state.view = 'table';
      syncControlsFromState();
      fetchDishes();
    });

    el.headerResetBtn.addEventListener('click', resetAllFilters);
    el.panelResetBtn.addEventListener('click', resetAllFilters);
    el.emptyResetBtn.addEventListener('click', resetAllFilters);

    el.retryLoadBtn.addEventListener('click', async () => {
      el.retryLoadBtn.disabled = true;
      el.retryLoadBtn.textContent = 'Retrying…';
      try {
        const res = await fetch('/api/reload', { method: 'POST' });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          showLoadError(payload?.error || { code: `HTTP_${res.status}`, message: 'Reload failed.' });
          return;
        }
        await initDataset();
      } catch (err) {
        showLoadError({ code: 'NETWORK_ERROR', message: err.message });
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
    try {
      const res = await fetch('/api/meta');
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        showLoadError(
          payload?.error || {
            code: `HTTP_${res.status}`,
            message: `Metadata request failed (HTTP ${res.status}).`,
          }
        );
        return;
      }

      hideLoadError();
      showError('');
      meta = payload;

      el.subtitle.textContent = `${formatNumber(meta.totalDishes)} dishes across ${formatNumber(
        meta.totalRestaurants
      )} restaurants${meta.cities.length ? ` in ${meta.cities.length} cities` : ''}`;

      renderValidationBanner(meta.validation, meta.restaurantsWarning);

      if (meta.validation) {
        el.dataNotesStatus.textContent = `${formatNumber(meta.validation.totalRecords)} dishes audited`;
        el.noteAllergens.replaceChildren();
        el.noteAllergens.appendChild(
          document.createTextNode(
            `${formatNumber(meta.validation.emptyAllergensCount)} dishes have `
          )
        );
        el.noteAllergens.appendChild(node('code', null, 'allergens: []'));
        el.noteAllergens.appendChild(
          document.createTextNode(' and are shown as ')
        );
        el.noteAllergens.appendChild(node('em', null, 'No listed allergens'));
        el.noteAllergens.appendChild(
          document.createTextNode('. Values use snake_case (e.g., ')
        );
        el.noteAllergens.appendChild(node('code', null, 'tree_nut'));
        el.noteAllergens.appendChild(document.createTextNode(').'));
      }

      el.maxPriceRange.min = String(meta.priceRange.min);
      el.maxPriceRange.max = String(meta.priceRange.max);
      el.maxPriceRange.step = '1';
      el.priceHintMin.textContent = formatCurrency(meta.priceRange.min);
      el.priceHintMax.textContent = formatCurrency(meta.priceRange.max);

      el.allergenChips.replaceChildren();
      const allergenList = Array.isArray(meta.allergens) ? meta.allergens : [];
      if (allergenList.length === 0) {
        el.allergenChips.appendChild(
          node('span', 'allergen-none', 'No allergen tags in this dataset.')
        );
      } else {
        for (const a of allergenList) {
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
      await fetchDishes();
    } catch (err) {
      showLoadError({
        code: 'NETWORK_ERROR',
        message: `Could not connect to the Dishes Explorer server: ${err.message}`,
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
