'use strict';

// BEGIN cars-data-core (generated)
// The release tool embeds this block in each site's existing JavaScript bundle.
const CarsCore = (() => {
  function groupEvidence(facts, keyOf, scopeOf) {
    const groups = new Map();
    const byScope = new Map();
    for (const fact of facts) {
      const key = keyOf(fact);
      const scope = scopeOf(fact);
      if (!byScope.has(scope)) byScope.set(scope, new Set());
      byScope.get(scope).add(key);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(fact.source);
    }
    return { groups, byScope };
  }

  function hasConflict(byScope) {
    return Array.from(byScope.values()).some(values => values.size > 1);
  }

  function withinBounds(values, lower, upper) {
    const min = String(lower ?? '').trim();
    const max = String(upper ?? '').trim();
    return Boolean(values && values.length && values.every(value =>
      (!min || value >= Number(min)) && (!max || value <= Number(max))));
  }

  function sortRows(rows, levels, sourceCount, compare, sourceField) {
    const bySource = levels.find(level => level.field === sourceField);
    const counts = new Map();
    if (bySource || !levels.length) {
      for (const row of rows) counts.set(row, sourceCount(row));
    }
    return rows.slice().sort((left, right) => {
      if (bySource || !levels.length) {
        const delta = counts.get(left) - counts.get(right);
        if (delta) return bySource?.dir === 'asc' ? delta : -delta;
      }
      for (const level of levels) {
        if (level.field === sourceField) continue;
        const order = compare(left, right, level);
        if (order) return order;
      }
      return 0;
    });
  }

  const groupEnds = { '(': ')）', '（': ')）', '[': ']］', '［': ']］', '【': '】' };

  // Adapters can add boundaries using offsets in the decoded text. Never
  // delegate characters inside a group, even when separators are nested.
  function splitEnumList(report, extraBoundary) {
    const text = report.replace(/／/g, '/').replace(/＋/g, '+')
      .replace(/＆|&amp;/gi, '&').replace(/&nbsp;/gi, ' ');
    const parts = [];
    const closers = [];
    let start = 0;
    for (let index = 0; index < text.length; index++) {
      const ch = text[index];
      if (groupEnds[ch]) {
        closers.push(groupEnds[ch]);
        continue;
      }
      if (')）]］】'.includes(ch)) {
        if (closers.at(-1)?.includes(ch)) closers.pop();
        continue;
      }
      if (closers.length) continue;
      const boundary = /[、，;；\n]/.test(ch)
        || (ch === ',' && !(/\d/.test(text[index - 1]) && /\d/.test(text[index + 1])))
        || (ch === '/' && (/\s/.test(text[index - 1]) || /\s/.test(text[index + 1])))
        || (extraBoundary && extraBoundary(ch, text, start, index));
      if (boundary) {
        parts.push(text.slice(start, index).trim());
        start = index + 1;
      }
    }
    parts.push(text.slice(start).trim());
    return parts.filter(Boolean);
  }

  function enumMembers(reports, split, normalize) {
    const terms = new Set();
    for (const report of reports) {
      for (const part of split(report)) {
        const facets = normalize(part, report);
        for (const facet of Array.isArray(facets) ? facets : [facets]) {
          if (typeof facet === 'string' && facet.trim()) terms.add(facet);
        }
      }
    }
    return Array.from(terms);
  }

  // Pass normalized members directly or supply the same hooks as enumMembers.
  // Sort a fresh array for evidence comparison and encode member boundaries.
  function enumSetKey(reports, split = report => [report], normalize = part => part) {
    return JSON.stringify(enumMembers(reports, split, normalize).sort());
  }

  function matchesEnum(choices, members, previousReports = []) {
    // A saved compound selection keeps its original exact-match semantics.
    const matches = term => choices.includes(term);
    return members.some(matches) || previousReports.some(matches);
  }

  return { groupEvidence, hasConflict, withinBounds, sortRows, splitEnumList, enumMembers, enumSetKey, matchesEnum };
})();
// END cars-data-core

const statusLine = document.querySelector('#status');
const results = document.querySelector('#results');
const search = document.querySelector('#search');
const year = document.querySelector('#year');
const fuel = document.querySelector('#fuel');
const bodyType = document.querySelector('#body');
const clear = document.querySelector('#clear');
const budget = document.querySelector('#budget');
const order = document.querySelector('#order');
const keyOptions = document.querySelector('#key-options');
const more = document.querySelector('#more');
const comparison = document.querySelector('#comparison');
const compareTable = document.querySelector('#compare-table');
const selected = new Set();
const aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const rowsPerPage = 50;
let limit = rowsPerPage;
let fleetMode = false;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function title(variant) {
  if (variant.id.startsWith('aaa:')) return variant.trim;
  return `${variant.make} ${variant.model} ${variant.trim}`;
}

function fullTitle(row) {
  return title(row) + (row.model_year ? ` (${row.model_year})` : '');
}

function keyMembers(value) {
  const reports = (value || '').split('|').map(item => item
    .replace(/NFC\s*[／/]\s*RFID/gi, 'NFC/RFID')
    .replace(/smartwatch\s*[／/]\s*wristband/gi, 'Smartwatch/wristband'));
  return CarsCore.enumMembers(reports, report => CarsCore.splitEnumList(report, (ch, text, start, index) =>
    (ch === '/' || ch === '+') && /\bkeys?$/i.test(text.slice(start, index).trim())
  ), part => {
    if (/^(?:[-—]+|n\/a|unknown|none)$/i.test(part)) return '';
    const optional = /^(?:○|optional\b)|\(optional\)$/i.test(part);
    const name = part.replace(/^(?:[●○]|optional\b|standard\b)\s*:?\s*/i, '')
      .replace(/\((?:optional|standard)\)$/i, '').trim();
    return name && optional ? name + ' (optional)' : name;
  });
}

function setupKeyFilter(catalogue) {
  const choices = new Set();
  for (const variant of catalogue.variants) {
    variant.keyChoices = variant.observations.flatMap(obs => keyMembers(obs.specs.key_types));
    for (const choice of variant.keyChoices) choices.add(choice);
  }
  document.querySelector('#key-filter').hidden = !choices.size;
  for (const choice of [...choices].sort((a, b) => a.localeCompare(b, 'en-AU'))) {
    const label = element('label');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.value = choice;
    label.append(checkbox, choice);
    keyOptions.append(label);
  }
}

function displaySpec(specs, field) {
  const value = specs[field];
  if (value === undefined) return undefined;
  if (field === 'price_aud') {
    if (specs.price_basis === 'drive_away_estimate') return `${aud.format(value)} (drive-away estimate)`;
    const basis = specs.price_basis === 'drive_away' ? `drive-away, ${specs.price_location}` : 'MSRP excl. on-road costs';
    return `${aud.format(value)} (${basis})`;
  }
  if (['range_km', 'fuel_l_100km', 'energy_kwh_100km'].includes(field) && specs.test_cycle) {
    return `${value} (${specs.test_cycle})`;
  }
  return value;
}

function scopeOf(specs, field) {
  if (field === 'price_aud') return JSON.stringify([specs.price_basis, specs.price_location]);
  if (['range_km', 'fuel_l_100km', 'energy_kwh_100km'].includes(field)) {
    return (specs.test_cycle || '').toUpperCase();
  }
  return field;
}

function specCell(catalogue, variant, field) {
  const cell = element('td');
  const list = element('ul');
  const facts = variant.observations.filter(obs => obs.specs[field] !== undefined);
  const { byScope } = CarsCore.groupEvidence(facts, obs => field === 'key_types'
    ? CarsCore.enumSetKey(keyMembers(obs.specs[field])) : obs.specs[field], obs => scopeOf(obs.specs, field));
  if (CarsCore.hasConflict(byScope)) {
    const warning = element('strong', 'Sources disagree');
    warning.className = 'conflict';
    cell.append(warning);
  }
  for (const observation of facts) {
    const value = displaySpec(observation.specs, field);
    const { name, url } = catalogue.sources[observation.source];
    const link = element('a', name);
    link.href = url;
    const item = element('li');
    item.append(`${value} · `, link);
    if (observation.batch && observation.batch !== catalogue.batch) {
      item.append(` · from ${observation.batch.slice(0, 8)}`);
    }
    list.append(item);
  }
  if (list.childElementCount) cell.append(list);
  else cell.textContent = '—';
  return cell;
}

function renderComparison(catalogue) {
  comparison.hidden = selected.size === 0;
  const variants = catalogue.variants.filter((variant) => selected.has(variant.id));
  const head = element('thead');
  const header = element('tr');
  for (const label of ['Specification', ...variants.map(fullTitle)]) {
    const cell = element('th', label);
    cell.scope = 'col';
    header.append(cell);
  }
  head.append(header);
  const body = element('tbody');
  const fields = [['body', 'Body'], ['powertrain', 'Powertrain'], ['drivetrain', 'Drivetrain'],
    ['transmission', 'Transmission'], ['key_types', 'Key types'], ['seats', 'Seats'],
    ['power_kw', 'Power (kW)'], ['fuel_l_100km', 'Fuel (L/100 km)'],
    ['energy_kwh_100km', 'Energy (kWh/100 km)'], ['range_km', 'Electric range (km)'],
    ['charge', 'Charging time and conditions'], ['safety', 'ANCAP · as reported'], ['price_aud', 'Price (AUD)']];
  for (const [field, label] of fields) {
    if (!variants.some(row => row.observations.some(obs => obs.specs[field] !== undefined))) continue;
    const row = element('tr');
    const heading = element('th', label);
    heading.scope = 'row';
    row.append(heading, ...variants.map((variant) => specCell(catalogue, variant, field)));
    body.append(row);
  }
  if (variants.some(row => row.registrations)) {
    const row = element('tr');
    row.append(element('th', 'Registered · model and fuel, built 2022–26'));
    for (const variant of variants) {
      const total = variant.registrations;
      row.append(element('td', total ? `${total.count.toLocaleString('en-AU')} · ${total.fuel}` : '—'));
    }
    body.append(row);
  }
  compareTable.replaceChildren(head, body);
}

function withinBudget(variant) {
  if (!budget.value) return true;
  const prices = variant.observations
    .filter(obs => obs.specs.price_basis === 'msrp_excl_on_roads' && obs.specs.price_aud !== undefined)
    .map(obs => obs.specs.price_aud);
  return CarsCore.withinBounds(prices, null, budget.value);
}

function firstSpec(row, field) {
  return row.observations.find(obs => obs.specs[field] !== undefined)?.specs[field];
}

function sortBy(left, right, level) {
  if (level.field === 'year') return (right.model_year || 0) - (left.model_year || 0);
  if (!['price', 'range'].includes(level.field)) return 0;
  function value(row) {
    if (level.field === 'range') return firstSpec(row, 'range_km');
    return row.observations.find(obs => obs.specs.price_basis === 'msrp_excl_on_roads')?.specs.price_aud;
  }
  const a = value(left);
  const b = value(right);
  if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined);
  return level.field === 'price' ? a - b : b - a;
}

function headings(labels) {
  document.querySelector('#columns').replaceChildren(...labels.map(label => {
    const cell = element('th', label);
    cell.scope = 'col';
    return cell;
  }));
}

function showFleet(catalogue, terms) {
  headings(['Make', 'Model', 'Powertrain breakdown', 'Registered']);
  const rows = catalogue.fleet.filter(row =>
    terms.every(term => (row.make + ' ' + row.model).toLowerCase().includes(term)) &&
    (!fuel.value || row.fuels[fuel.value]));
  const count = row => fuel.value ? row.fuels[fuel.value] : row.total;
  rows.sort((left, right) => count(right) - count(left));
  results.replaceChildren(...rows.slice(0, limit).map(row => {
    const tr = element('tr');
    const details = Object.entries(row.fuels).filter(([key]) => !fuel.value || key === fuel.value)
      .map(([key, n]) => `${key} ${n.toLocaleString('en-AU')}`).join(' · ');
    tr.append(element('th', row.make), element('td', row.model), element('td', details),
      element('td', count(row).toLocaleString('en-AU')));
    return tr;
  }));
  comparison.hidden = clear.hidden = true;
  more.hidden = rows.length <= limit;
  statusLine.textContent = `${rows.length} models · ${rows.reduce((n, row) => n + count(row), 0).toLocaleString('en-AU')} registered vehicles`;
}

function render(catalogue) {
  const terms = search.value.trim().toLowerCase().split(/\s+/);
  if (fleetMode) return showFleet(catalogue, terms);
  const showYear = year.options.length > 1;
  headings(['Compare', 'Variant', ...(showYear ? ['Model year'] : ['Body']), 'Powertrain', 'EV range', 'Price (AUD)']);
  clear.hidden = selected.size === 0;
  const keys = Array.from(keyOptions.querySelectorAll('input:checked'), input => input.value);
  const filtered = catalogue.variants.filter((row) => (
    (!year.value || String(row.model_year) === year.value)
    && (!fuel.value || row.observations.some(obs => obs.specs.powertrain === fuel.value))
    && (!bodyType.value || row.observations.some(obs => obs.specs.body === bodyType.value))
    && (!keys.length || CarsCore.matchesEnum(keys, row.keyChoices))
    && withinBudget(row)
    && terms.every(term => [row.make, row.model, row.trim].join(' ').toLowerCase().includes(term))
  ));
  const matches = CarsCore.sortRows(filtered, [{ field: order.value, dir: 'desc' }],
    row => row.observations.length,
    sortBy, 'sources');
  const rows = matches.slice(0, limit).map((variant) => {
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', 'Compare ' + fullTitle(variant));
    checkbox.checked = selected.has(variant.id);
    checkbox.disabled = selected.size === 3 && !checkbox.checked;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(variant.id);
      else selected.delete(variant.id);
      render(catalogue);
      results.querySelectorAll('input')[matches.indexOf(variant)]?.focus();
    });
    const pick = element('td');
    pick.append(checkbox);
    const variantName = element('th', title(variant));
    variantName.scope = 'row';
    const power = firstSpec(variant, 'powertrain');
    const range = firstSpec(variant, 'range_km');
    const cell = element('td');
    if (power) cell.append(element('span', power));
    else cell.textContent = '—';
    const row = element('tr');
    row.append(pick, variantName, element('td', showYear ? variant.model_year : firstSpec(variant, 'body') || '—'),
      catalogue.fleet ? cell : specCell(catalogue, variant, 'powertrain'),
      element('td', range == null ? '—' : range + ' km'), specCell(catalogue, variant, 'price_aud'));
    return row;
  });
  results.replaceChildren(...rows);
  more.hidden = matches.length <= limit;
  const demo = catalogue.demo ? 'Demo data. ' : '';
  const showing = matches.length > limit ? `Showing ${limit} of ${matches.length}` : `${matches.length}`;
  const label = matches.length === 1 ? 'variant' : 'variants';
  statusLine.textContent = `${demo}${showing} ${label} · ${selected.size} of 3 selected`;
  renderComparison(catalogue);
}

function fillFilter(select, values, label) {
  const choices = [...new Set(values.filter(Boolean))].sort();
  select.replaceChildren(new Option(label, ''), ...choices.map(value => new Option(value, value)));
}

function sourceLink(name, url) {
  const link = element('a', name);
  link.href = url;
  return link;
}

function setupViews(catalogue) {
  const specs = document.querySelector('#specs-view');
  const fleet = document.querySelector('#fleet-view');
  const scope = document.querySelector('#scope');
  const footer = document.querySelector('#sources');
  const rows = catalogue.variants.flatMap(v => v.observations.map(o => o.specs));
  fillFilter(bodyType, rows.map(row => row.body), 'All bodies');
  const hasFleet = Boolean(catalogue.fleet?.length);
  document.querySelector('#views').hidden = !hasFleet;
  if (hasFleet) {
    const { aaa, bitre } = catalogue.sources;
    scope.hidden = false;
    footer.append(element('h2', 'Data sources'));
    const prices = element('p');
    prices.append(sourceLink(aaa.name, aaa.url), ' · ' + aaa.observed +
      '. List prices include GST and applicable luxury car tax. Delivery, stamp duty and registration are excluded unless marked as a drive-away estimate. The MSRP limit only includes list prices.');
    const counts = element('p');
    counts.append(sourceLink(bitre.name, bitre.url), ' · ' + bitre.observed +
      '. Passenger vehicle registrations grouped by make, model and fuel for vehicles built since 2022. Unknown makes, models and years excluded. Counts cover the whole model and fuel group, across trims. ',
      sourceLink('CC BY 3.0 AU', bitre.license));
    footer.append(prices, counts);
  } else {
    footer.append(catalogue.demo ? 'Demo data · synthetic vehicles' : 'See individual specifications for sources.');
  }
  function switchView(fleetModeSelected) {
    fleetMode = fleetModeSelected;
    limit = rowsPerPage;
    search.value = budget.value = year.value = bodyType.value = '';
    order.value = 'name';
    for (const input of keyOptions.querySelectorAll('input')) input.checked = false;
    specs.setAttribute('aria-pressed', String(!fleetMode));
    fleet.setAttribute('aria-pressed', String(fleetMode));
    document.querySelector('#heading').textContent = fleetMode ? 'Registered passenger cars' : 'Compare car specs';
    document.querySelector('#year-label').hidden = fleetMode || year.options.length < 2;
    document.querySelector('#body-label').hidden = fleetMode || bodyType.options.length < 2;
    document.querySelector('#budget-label').hidden = fleetMode;
    document.querySelector('#order-label').hidden = fleetMode;
    document.querySelector('#key-filter').hidden = fleetMode || !keyOptions.childElementCount;
    order.querySelector('option[value="year"]').hidden = year.options.length < 2;
    order.querySelector('option[value="sources"]').hidden = hasFleet;
    search.placeholder = fleetMode ? 'Make or model' : 'Make, model or trim';
    const values = fleetMode ? catalogue.fleet.flatMap(row => Object.keys(row.fuels)) : rows.map(row => row.powertrain);
    fillFilter(fuel, values, 'All types');
    if (hasFleet) {
      scope.textContent = fleetMode
        ? 'BITRE · ' + catalogue.sources.bitre.observed + ' · Passenger cars built from 2022, ranked by registrations.'
        : 'AAA EV Index · ' + catalogue.period + ' · Battery electric and plug-in hybrid variants. Range figures may use different test cycles.';
    }
    render(catalogue);
  }
  specs.addEventListener('click', () => switchView(false));
  fleet.addEventListener('click', () => switchView(true));
  document.querySelector('#reset').addEventListener('click', () => switchView(fleetMode));
  clear.addEventListener('click', () => { selected.clear(); render(catalogue); });
  switchView(false);
}

fetch('./catalogue.json').then((response) => {
  if (!response.ok) throw new Error('Could not load the catalogue');
  return response.json();
}).then((catalogue) => {
  setupKeyFilter(catalogue);
  const years = [...new Set(catalogue.variants.map(row => row.model_year).filter(Boolean))].sort((a, b) => b - a);
  year.append(...years.map((value) => new Option(value, value)));
  for (const [node, event] of [[search, 'input'], [year, 'change'], [budget, 'input'], [order, 'change'], [fuel, 'change'], [bodyType, 'change'], [keyOptions, 'change']]) {
    node.addEventListener(event, () => { limit = rowsPerPage; render(catalogue); });
  }
  more.addEventListener('click', () => { limit += rowsPerPage; render(catalogue); });
  setupViews(catalogue);
}).catch(() => {
  statusLine.textContent = 'The vehicle catalogue is currently unavailable.';
});
