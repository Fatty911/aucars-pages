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

  // Resolve one member of a group. classify(fact) returns [key, state] or
  // null to skip. A null key denotes the whole group and can only veto.
  // Keep optional qualification on mixed reports. No evidence returns null.
  function resolveAvailability(facts, target, classify) {
    let result = null;
    for (const fact of facts) {
      const evidence = classify(fact);
      if (evidence == null) continue;
      const [key, state] = evidence;
      if (state === 'absent' && (key === null || key === target)) return 'absent';
      if (key == null || key !== target) continue;
      if (state === 'optional' || (state === 'standard' && result === null)) result = state;
    }
    return result;
  }

  // Adapters supply eligible candidates and their scoped keys. Keep collisions
  // distinct from absent keys so a lookup can reject an ambiguous fallback.
  function uniqueIndex(candidates, keyOf) {
    const index = new Map();
    for (const candidate of candidates) {
      const key = keyOf(candidate);
      if (key == null || key === '') continue;
      index.set(key, index.has(key) ? null : candidate);
    }
    return index;
  }

  function withinBounds(values, lower, upper) {
    const min = String(lower ?? '').trim();
    const max = String(upper ?? '').trim();
    return Boolean(values && values.length && values.every(value =>
      (!min || value >= Number(min)) && (!max || value <= Number(max))));
  }

  // Assess ordered [key, rule] pairs. valuesOf returns comparable reports
  // as an array. Empty or missing reports go to allowMissing. Ordinary filters
  // go straight to matches(row, key, rule, undefined) and never count as checked.
  // Any failure returns null, even after earlier gaps have been recorded.
  function assessConditions(row, rules, {
    isCondition = () => true,
    applicable = () => true,
    valuesOf,
    allowMissing = () => true,
    matches,
  }) {
    const pending = [];
    let checked = 0;
    for (const [key, rule] of rules) {
      let values;
      if (isCondition(row, key, rule)) {
        if (!applicable(row, key, rule)) continue;
        values = valuesOf(row, key, rule);
        if (!values?.length) {
          if (!allowMissing(row, key, rule, values)) return null;
          pending.push(key);
          continue;
        }
        checked++;
      }
      if (!matches(row, key, rule, values)) return null;
    }
    return {pending, checked};
  }

  // assess(row) returns an assessConditions result or null. Keep input order
  // so callers can sort exact matches independently of the review list.
  function partitionMatches(rows, assess, {
    isReview = (_, {pending, checked}) => pending.length === 1 && checked > 0,
    project = (row, {pending}) => ({...row, pending}),
  } = {}) {
    const exact = [];
    const review = [];
    const gaps = [];
    for (const row of rows) {
      const result = assess(row);
      if (result == null) continue;
      if (!result.pending.length) exact.push(project(row, result));
      else if (isReview(row, result)) review.push(project(row, result));
      else gaps.push(result.pending);
    }
    return {exact, review, gaps};
  }

  // Filter one group's partition -> member -> count records. Only partitions
  // with surviving members contribute to the result. An empty subset is null.
  function subsetCounts(breakdown, {acceptPartition = () => true, acceptMember = () => true} = {}) {
    const partitions = [];
    const counts = Object.create(null);
    let total = 0;
    for (const [key, members] of Object.entries(breakdown)) {
      if (!acceptPartition(key)) continue;
      const before = total;
      for (const [member, count] of Object.entries(members)) {
        if (!acceptMember(member)) continue;
        if (!Number.isSafeInteger(count) || count <= 0) throw new RangeError('invalid member count');
        counts[member] = (counts[member] ?? 0) + count;
        total += count;
      }
      if (total > before) partitions.push(key);
    }
    if (!Number.isSafeInteger(total)) throw new RangeError('unsafe total count');
    return total ? {partitions, counts, total} : null;
  }

  // Preserve selected descriptors and their order. An empty search can keep
  // the selected fields available for editing filters.
  function populatedFields(fields, rows, hasValue, { keepWhenEmpty = false } = {}) {
    if (!rows.length && keepWhenEmpty) return fields.slice();
    return fields.filter(field => rows.some(row => hasValue(row, field)));
  }

  // Discover fields across reports without a predefined column list.
  // Check each original value before collapsing aliases across reports.
  function countReportedFields(reports, {
    fieldsOf = report => report,
    isPresent = value => value != null && value !== '',
    keyOf = key => key,
  } = {}) {
    const keys = new Set();
    for (const report of reports) {
      const fields = fieldsOf(report);
      if (fields == null) continue;
      for (const key of Object.keys(fields)) {
        if (isPresent(fields[key], key, report)) keys.add(keyOf(key, report));
      }
    }
    return keys.size;
  }

  // Build a sortRows comparator. Adapters apply direction and priority only
  // to present values. Two missing values tie so the next level can decide.
  function compareByValue(valueOf, compare, isPresent = value => value != null) {
    return (left, right, level) => {
      const a = valueOf(left, level);
      const b = valueOf(right, level);
      const hasA = Boolean(isPresent(a, level));
      const hasB = Boolean(isPresent(b, level));
      if (!hasA || !hasB) return Number(hasB) - Number(hasA);
      return compare(a, b, level);
    };
  }

  // identityOf returns {key, name}. Keep members in input order. Among all
  // values yielded by valuesOf(row), the first row with the best value under
  // compare represents the group. Unranked groups use their first row and
  // sort last. With no valuesOf, breakTies can order groups by name alone.
  function groupRows(rows, identityOf, {
    valuesOf, compare = (a, b) => a - b, isPresent = Number.isFinite, breakTies,
  } = {}) {
    const groups = new Map();
    for (const row of rows) {
      const {key, name} = identityOf(row);
      let group = groups.get(key);
      if (!group) {
        group = {key, name, rows: [], representative: row, rank: null, order: groups.size};
        groups.set(key, group);
      }
      group.rows.push(row);
      if (!valuesOf) continue;
      for (const value of valuesOf(row) ?? []) {
        if (value == null || !isPresent(value)) continue;
        if (group.rank === null || compare(value, group.rank) < 0) {
          group.rank = value;
          group.representative = row;
        }
      }
    }
    const list = Array.from(groups.values());
    if (!valuesOf && !breakTies) return list;
    const compareRank = compareByValue(group => group.rank, compare);
    return list.sort((a, b) => compareRank(a, b) || breakTies?.(a, b) || 0);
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

  // For conditions where one unselected report vetoes the entire choice.
  function matchesAllChoices(choices, values) {
    return values.length > 0 && values.every(value => choices.includes(value));
  }

  return {
    groupEvidence, hasConflict, resolveAvailability, uniqueIndex, withinBounds, assessConditions, partitionMatches,
    subsetCounts, populatedFields, countReportedFields, compareByValue, groupRows, sortRows,
    splitEnumList, enumMembers, enumSetKey, matchesEnum, matchesAllChoices,
  };
})();
// END cars-data-core

const $ = selector => document.querySelector(selector);
const aud = new Intl.NumberFormat('en-AU', {style: 'currency', currency: 'AUD', minimumFractionDigits: 0});
const fmt = number => number.toLocaleString('en-AU');
const norm = value => String(value).normalize('NFKC').trim().toLowerCase();
const uniq = values => [...new Set(values)];
const valid = value => value !== undefined && value !== null && value !== '';
const selected = new Set();
let lang = 'both';
let data, comparisons, rows, fields, state, view = 'specs', mode = 'center', limit = 30;
let page=1, pageSize=100, allRows=false, collapsed=false, activeCategory='', mobile;
let matches=[], modelGroups=[], oneMissing=[];
const expanded=new Set();
const views = {};

// BEGIN AU urban assist references
const urbanRegister = {
  "market": "AU",
  "reviewed": "2026-12-15",
  "reviewBy": "2027-03-15",
  "definition": "https://evkx.net/technology/point-to-point-level-2/",
  "comparison": "https://www.ai.cars/compare",
  "models": [
    {
      "make": "Tesla",
      "model": "Model 3",
      "power": "BEV",
      "years": [
        2026,
        2027
      ],
      "trims": [
        "Performance",
        "Performance All-Wheel Drive",
        "Rear-Wheel Drive",
        "Premium Rear-Wheel Drive",
        "Premium Long Range Rear-Wheel Drive",
        "Tesla Model 3 Premium Long Range RWD (18\" wheels)"
      ],
      "system": "FSD (Supervised)",
      "decision": "subscription",
      "scope": "model-offer",
      "monthlyAUD": 149,
      "requirements": [
        "HW4",
        "OTA",
        "active_subscription",
        "driver_supervision"
      ],
      "oem": [
        "https://www.tesla.com/en_au/support/fsd",
        "https://www.tesla.com/ownersmanual/model3/en_au/GUID-2CB60804-9CEA-4F4B-8B04-09B991368DC5.html",
        "https://www.tesla.com/en_au/model3/design"
      ],
      "ek": "tesla/model_3",
      "ai": "tesla-model-3",
      "technical": "urban-supervised",
      "context": "supervised"
    },
    {
      "make": "Tesla",
      "model": "Model Y",
      "power": "BEV",
      "years": [
        2026,
        2027
      ],
      "trims": [
        "L Premium",
        "L Premium Long Range",
        "Performance",
        "Premium Long Range",
        "Premium Rear-Wheel Drive",
        "Tesla Model Y Premium Long Range AWD"
      ],
      "system": "FSD (Supervised)",
      "decision": "subscription",
      "scope": "model-offer",
      "monthlyAUD": 149,
      "requirements": [
        "HW4",
        "OTA",
        "active_subscription",
        "driver_supervision"
      ],
      "oem": [
        "https://www.tesla.com/en_au/support/fsd",
        "https://www.tesla.com/ownersmanual/modely/en_au/GUID-2CB60804-9CEA-4F4B-8B04-09B991368DC5.html",
        "https://www.tesla.com/en_au/modely/design"
      ],
      "ek": "tesla/model_y",
      "ai": "tesla-model-y",
      "aiL": "tesla-model-y-l",
      "technical": "urban-supervised",
      "context": "supervised"
    },
    {
      "make": "XPeng",
      "model": "G6",
      "power": "BEV",
      "system": "NGP / VLA 2.0",
      "decision": "announced",
      "scope": "brand-roadmap",
      "targetYear": 2027,
      "oem": [
        "https://www.xpeng.com/au/news/019fa21eb07f9f8481378a02820600a9",
        "https://store.xpeng.com/au/configurator/NEW_G6R"
      ],
      "ek": "xpeng/g6",
      "ai": "xpeng-g6",
      "technical": "urban-china",
      "context": "china-g6"
    },
    {
      "make": "XPeng",
      "model": "L03",
      "power": "BEV",
      "system": "NGP / VLA 2.0",
      "decision": "announced",
      "scope": "brand-roadmap",
      "targetYear": 2027,
      "oem": [
        "https://www.xpeng.com/au/news/019fa21eb07f9f8481378a02820600a9",
        "https://www.xpeng.com/au/model/L03"
      ],
      "ek": "xpeng/l03",
      "technical": "urban-china",
      "context": "rollout"
    },
    {
      "make": "XPeng",
      "model": "X9",
      "power": "BEV",
      "system": "NGP / VLA 2.0",
      "decision": "announced",
      "scope": "brand-roadmap",
      "targetYear": 2027,
      "oem": [
        "https://www.xpeng.com/au/news/019fa21eb07f9f8481378a02820600a9",
        "https://www.xpeng.com/au/model/X9"
      ],
      "ek": "xpeng/x9",
      "technical": "urban-china",
      "context": "rollout"
    },
    {
      "make": "BYD",
      "model": "Atto 2",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://bydautomotive.com.au/atto-2"
      ],
      "ek": "byd/atto_2",
      "ai": "byd-atto-2",
      "technical": "reference",
      "context": "australia-diff"
    },
    {
      "make": "BYD",
      "model": "Atto 3",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://bydautomotive.com.au/atto-3-evo"
      ],
      "ek": "byd/atto_3",
      "ai": "byd-atto-3",
      "technical": "reference",
      "context": "export-diff"
    },
    {
      "make": "BYD",
      "model": "Atto 3 EV",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://bydautomotive.com.au/atto-3-evo"
      ],
      "ek": "byd/atto_3",
      "ai": "byd-atto-3",
      "technical": "reference",
      "context": "export-diff"
    },
    {
      "make": "BYD",
      "model": "Sealion 7",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://bydautomotive.com.au/sealion-7"
      ],
      "ek": "byd/sealion_7",
      "ai": "byd-sealion-7",
      "technical": "reference",
      "context": "export-diff"
    },
    {
      "make": "BYD",
      "model": "Shark 6",
      "power": "PHEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://bydautomotive.com.au/shark-6"
      ],
      "ek": null,
      "ai": "byd-shark-6",
      "technical": "reference",
      "context": "australia-diff"
    },
    {
      "make": "Zeekr",
      "model": "7X",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [],
      "ek": "zeekr/7x",
      "ai": "zeekr-7x",
      "technical": "reference",
      "context": "export-diff"
    },
    {
      "make": "BMW",
      "model": "iX3",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://www.bmw.com.au/en/models/x-series/ix3/bmw-ix3.html"
      ],
      "ek": "bmw/ix3",
      "ai": "bmw-ix3",
      "technical": "reference",
      "context": "highway"
    },
    {
      "make": "Volvo",
      "model": "EX90",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [
        "https://www.volvocars.com/au/cars/ex90-electric/"
      ],
      "ek": "volvo/ex90",
      "ai": "volvo-ex90",
      "technical": "reference",
      "context": "sensors"
    }
  ]
};
// END AU urban assist references

// Keep the regional review separate from portal observations, prices and source counts.
const urbanFields = new Set(['city_noa','noa_status','noa_system','noa_monthly','noa_sources','noa_evkx','noa_ai']);
const techScopes = {
  'urban-supervised':'Supervised city navigation',
  'urban-china':'City navigation in China',
  reference:'Model reference only'
};
const marketScopes = {
  supervised:'Supervised FSD', 'china-g6':'China-market XNGP', 'export-diff':'Regional differences',
  'australia-diff':'AU driver aids, city scope unknown', highway:'Motorway assistance', sensors:'Hardware and software'
};
const urbanLabels = {
  'AU subscription (HW4 + OTA)':'澳洲可订阅（需 HW4 和软件开通）',
  'Announced for AU':'澳洲已公布计划',
  'Reference only':'仅供参考，澳洲未核实',
  'Needs review':'待重新核实',
  'Conflicting evidence':'来源有分歧',
  'HW3 rollout unconfirmed':'HW3 开放时间未确定',
  'Hardware unverified':'硬件资格待核实',
  'Supervised city navigation':'受监督的城市领航',
  'City navigation in China':'中国市场城市领航',
  'Model reference only':'仅有车系资料',
  'Supervised FSD':'受监督的 FSD',
  'China-market XNGP':'中国版 XNGP',
  'Regional differences':'各市场配置不同',
  'AU driver aids, city scope unknown':'澳版辅助驾驶，城市领航待核实',
  'Motorway assistance':'高速辅助',
  'Hardware and software':'软硬件信息',
  'AU manufacturer':'澳洲车企官网'
};
const urbanCases = {
  supervised:['AI.Cars distinguishes supervised FSD from driverless service. Australian pricing and eligibility follow Tesla Australia.',
    'AI.Cars 区分受监督 FSD 和无人驾驶服务。费用和资格依据特斯拉澳洲官网。'],
  'china-g6':['AI.Cars describes urban XNGP in China. This does not establish Australian G6 eligibility.',
    'AI.Cars 描述的是中国版 G6 的城市 XNGP，无法据此确认澳洲版可用。'],
  rollout:['XPENG announced a 2027 Australian rollout. Model, hardware and software eligibility remain unconfirmed.',
    '小鹏公布了 2027 年澳洲引入计划，具体车型、硬件和软件范围仍待确认。'],
  'australia-diff':['AI.Cars describes the Australian driver aids without confirming navigation through city intersections.',
    'AI.Cars 列出的澳洲驾驶辅助功能没有证实能够按导航通过城市路口。'],
  'export-diff':['AI.Cars reports market-specific driver assistance. Overseas features do not establish Australian availability.',
    'AI.Cars 提到不同市场的辅助驾驶存在差异，海外功能不能直接认定为澳洲配置。'],
  highway:['AI.Cars discusses motorway assistance. Hands-free motorway driving does not establish urban route guidance.',
    'AI.Cars 介绍的是高速辅助，不能据此认定可在城市按导航路线行驶。'],
  sensors:['AI.Cars highlights hardware and software changes. Sensors alone do not confirm city navigation.',
    'AI.Cars 记录了软硬件变化，不能仅凭传感器配置判定城市领航可用。']
};
const urbanToday = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Sydney'}).format(new Date());
const urbanIndex = new Map(urbanRegister.models.map(r=>[norm(r.make+'|'+r.model),r]));
function urbanReview(row,market,today) {
  if (market!=='AU' || row.fuels || !row.observations?.length) return null;
  const ref=urbanIndex.get(norm(row.make+'|'+row.model));
  if (!ref) return null;
  const power=uniq(row.observations.map(o=>o.specs.powertrain).filter(valid));
  if (power.length!==1 || power[0]!==ref.power) return null;
  const links=[];
  for (const [i,url] of ref.oem.entries()) links.push({
    source:'AU manufacturer',url,
    label:ref.decision==='subscription' ? [['Eligibility','开通条件'],['Owner’s manual','车主手册'],['Order options','选配页']][i]
      : ref.decision==='announced' && !i ? ['AU announcement','澳洲公告'] : ['AU model page','澳洲车型页']
  });
  if (ref.ek) links.push({source:'EVKX',label:['Model family','车系资料'],url:'https://evkx.net/models/'+ref.ek+'/'});
  if (ref.technical!=='reference') links.push({source:'EVKX',label:['Urban assistance','城市领航定义'],url:urbanRegister.definition});
  const reviewSlug=ref.aiL && /^L Premium\b/i.test(row.trim) ? ref.aiL : ref.ai;
  if (reviewSlug) links.push(
    {source:'AI.Cars',label:['Market review','市场差异'],url:'https://www.ai.cars/reviews/'+reviewSlug},
    {source:'AI.Cars',label:['Compare','站内对比'],url:urbanRegister.comparison+'?v='+encodeURIComponent(reviewSlug)}
  );
  const specs={noa_status:'Reference only',noa_sources:uniq(links.map(l=>l.source))};
  if (ref.ek) specs.noa_evkx=techScopes[ref.technical];
  if (reviewSlug) specs.noa_ai=marketScopes[ref.context];
  const review={market,scope:ref.scope,reviewed:urbanRegister.reviewed,reviewBy:urbanRegister.reviewBy,
    technical:ref.technical,context:ref.context,reviewSlug,links,specs};
  if (today<urbanRegister.reviewed || today>urbanRegister.reviewBy) {
    specs.noa_status='Needs review';
    return review;
  }
  if (ref.decision==='announced') {
    specs.noa_status='Announced for AU';
    review.plan={system:ref.system,year:ref.targetYear,scope:ref.scope};
  }
  if (ref.decision!=='subscription' || !ref.years.includes(row.model_year) ||
      !ref.trims.includes(row.trim)) return review;
  const conflicting=row.observations.some(o=>valid(o.specs.city_noa) && o.specs.city_noa!=='AU subscription (HW4 + OTA)');
  const hw=row.observations.flatMap(o=>[o.specs.fsd_hardware,o.specs.autopilot_hardware]).filter(valid);
  if (hw.some(v=>['hw3','ai3','3','3.0'].includes(norm(v)))) {
    specs.noa_status='HW3 rollout unconfirmed';
  } else if (hw.some(v=>!['hw4','ai4','4','4.0'].includes(norm(v)))) {
    specs.noa_status='Hardware unverified';
  } else if (conflicting) {
    specs.noa_status='Conflicting evidence';
  } else {
    specs.city_noa=specs.noa_status='AU subscription (HW4 + OTA)';
    specs.noa_system=ref.system;
    specs.noa_monthly=ref.monthlyAUD;
    review.requirements=ref.requirements;
  }
  return review;
}
function reviewCatalogue(catalogue,today=urbanToday()) {
  for (const v of catalogue.variants) {
    delete v.urbanReview;
    const review=!catalogue.demo && urbanReview(v,catalogue.market,today);
    if (review) v.urbanReview=review;
  }
}

function element(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function plain(en, zh) {
  return !zh || zh === en || lang === 'en' ? en : lang === 'zh' ? zh : en + ' · ' + zh;
}
function label(el, en, zh) {
  el.textContent = lang === 'zh' && zh ? zh : en;
  if (lang === 'both' && zh && zh !== en) {
    const sub = element('small', zh);
    sub.lang = 'zh-CN';
    el.append(sub);
  }
  return el;
}
const bi = (tag, en, zh) => label(element(tag), en, zh);
function button(en, zh, click, pressed) {
  const el = bi('button', en, zh);
  el.type = 'button';
  el.addEventListener('click', click);
  if (pressed !== undefined) el.setAttribute('aria-pressed', String(pressed));
  return el;
}
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem('aucars.' + key)) ?? fallback; }
  catch { return fallback; }
}
function storeLocal(key, value) {
  try { localStorage.setItem('aucars.' + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

const brands = {
  'ALFA ROMEO':'阿尔法·罗密欧', 'ASTON MARTIN':'阿斯顿·马丁', AUDI:'奥迪', BENTLEY:'宾利',
  BMW:'宝马', BUICK:'别克', BYD:'比亚迪', CADILLAC:'凯迪拉克', CATERHAM:'卡特汉姆',
  CHERY:'奇瑞', CHEVROLET:'雪佛兰', CHRYSLER:'克莱斯勒', CITROEN:'雪铁龙', DAIHATSU:'大发',
  DEEPAL:'深蓝', DENZA:'腾势', DODGE:'道奇', FARIZON:'远程', FERRARI:'法拉利', FIAT:'菲亚特',
  FORD:'福特', GAC:'广汽', GEELY:'吉利', GENESIS:'捷尼赛思', GWM:'长城', HAVAL:'哈弗',
  HOLDEN:'霍顿', HONDA:'本田', HYUNDAI:'现代', 'INDEPENDENT CONSTRUCTOR':'独立制造商',
  INEOS:'英力士', ISUZU:'五十铃', JAGUAR:'捷豹', JEEP:'吉普', KIA:'起亚', LAMBORGHINI:'兰博基尼',
  'LAND ROVER':'路虎', LDV:'上汽大通', LEAPMOTOR:'零跑', LEXUS:'雷克萨斯', LOTUS:'路特斯',
  MAHINDRA:'马恒达', MASERATI:'玛莎拉蒂', MAZDA:'马自达', MCLAREN:'迈凯伦',
  'MERCEDES-BENZ':'奔驰', MG:'名爵', MITSUBISHI:'三菱', MORGAN:'摩根', NISSAN:'日产',
  ORA:'欧拉', PEUGEOT:'标致', POLESTAR:'极星', PORSCHE:'保时捷', RENAULT:'雷诺',
  'ROLLS-ROYCE':'劳斯莱斯', SAAB:'萨博', SKODA:'斯柯达', SSANGYONG:'双龙', SUBARU:'斯巴鲁',
  SUZUKI:'铃木', TANK:'坦克', TESLA:'特斯拉', TOYOTA:'丰田', VOLKSWAGEN:'大众', VOLVO:'沃尔沃',
  XPENG:'小鹏', ZEEKR:'极氪'
};
const meanings = {
  'CarExpert':'CarExpert 澳洲车型库','carsales':'carsales 澳洲车型库','CarsGuide':'CarsGuide 澳洲车型库',
  'CarFitt Australia':'CarFitt 澳洲车型库','Australian BEV Directory':'澳洲纯电车型库',
  'Supported':'支持', 'Not supported':'不支持', 'Ute':'皮卡','Wagon':'旅行车','Coupe':'轿跑',
  'Cab chassis':'底盘车','Convertible':'敞篷车','People mover':'多座 MPV',
  EREV:'增程', Other:'其他', Yes:'是',
  'Kia Australia':'起亚澳大利亚', Standard:'标配', 'Not fitted':'未配备', Detailed:'详细参数', Summary:'基础参数',
  MHEV:'轻混', Sedan:'三厢轿车', Hatchback:'两厢车', MacPherson:'麦弗逊', 'Multi-link':'多连杆',
  'Torsion beam':'扭力梁', '5MT':'5 速手动','4AT':'4 速自动','8AT':'8 速自动','6AT':'6 速自动',
  '8DCT':'8 速双离合','6DCT':'6 速双离合','7DCT':'7 速双离合', CVT:'无级变速',
  BEV:'纯电动', PHEV:'插电混动', HEV:'油电混动', 'BEV/FCEV':'纯电动或燃料电池',
  Diesel:'柴油', Petrol:'汽油', 'Other / Dual fuel':'其他或双燃料', Electric:'纯电动', Hybrid:'混动',
  'Small Car':'小型车', 'Medium Car':'中型车', 'Large Car':'大型车', 'Small SUV':'小型 SUV',
  'Medium SUV':'中型 SUV', 'Large SUV':'大型 SUV', 'People Mover':'多座 MPV', Van:'厢式车',
  'Sports Car':'跑车', 'Ute (4WD)':'四驱皮卡', AWD:'全轮驱动', RWD:'后驱', FWD:'前驱', '4WD':'四驱',
  Unrated:'未评级', Platinum:'白金', Gold:'金', Silver:'银', Bronze:'铜',
  'Remote key':'遥控钥匙', 'Bluetooth key':'蓝牙钥匙', 'UWB digital key':'UWB 数字钥匙',
  'NFC/RFID key':'NFC/RFID 钥匙', 'Smartwatch/wristband key':'智能手表/手环钥匙',
  'Australian Automobile Association · EV Index':'澳大利亚汽车协会 · 电动车指数',
  'BITRE · Road Vehicles Australia':'BITRE · 澳大利亚道路车辆登记数据'
};
const priceTypes = {
  msrp_excl_on_roads:['MSRP excl. on-road costs', '指导价，不含上路费用'],
  drive_away_estimate:['Drive-away estimate','预估落地价'], drive_away:['Drive-away','落地价']
};
function words(key, value) {
  const en = String(value);
  if (urbanFields.has(key) && Object.hasOwn(urbanLabels,en)) return [en,urbanLabels[en]];
  if (key==='noa_monthly') return [aud.format(value)+'/month',aud.format(value)+'/月'];
  if (key === 'make') return [en, brands[en.toUpperCase()]];
  if (key === 'price_basis' && Object.hasOwn(priceTypes, en)) return priceTypes[en];
  if (key === 'charge') return [en, en.replace(/hrs?\s*/g,'小时').replace(/\s*mins?/g,'分钟')
    .replace('details unspecified','未注明条件').replace(/ charge\b/,' 电量')
    .replace(' range',' 续航').replace(/ charger\)$/, ' 充电桩)')];
  if (key === 'safety' || key === 'rating') return [en, en.replace(/(\d) star/,'$1 星')
    .replace(/Unrated|Platinum|Gold|Silver|Bronze/, s => meanings[s]).replace(/, (\d{4})$/, '，$1 年')];
  if (key === 'key_types') return [en, en.replace(/\b(Remote|Bluetooth|UWB digital|NFC\/RFID|Smartwatch\/wristband) key/g,
    s => meanings[s]).replaceAll('(optional)', '（选装）')];
  return [en, Object.hasOwn(meanings, en) ? meanings[en] : undefined];
}
function title(row) {
  if (row.id?.startsWith('aaa:')) return row.trim;
  const prefix = row.make+' '+row.model;
  if (norm(row.trim).startsWith(norm(prefix)+' ')) return row.trim;
  return norm(row.trim).startsWith(norm(row.model)+' ') ? row.make+' '+row.trim : prefix+' '+row.trim;
}
function names(row) {
  const en = title(row) + (row.model_year ? ' (' + row.model_year + ')' : '');
  const make = brands[row.make.toUpperCase()];
  if (!make) return [en];
  const zh = en.toLowerCase().startsWith(row.make.toLowerCase())
    ? make + ' ' + en.slice(row.make.length).trim() : make + ' ' + en;
  return [en,lang === 'zh' ? zh : make + ' ' + row.model];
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

function scopeOf(specs, field) {
  if (field === 'price_aud') return JSON.stringify([specs.price_basis, specs.price_location]);
  if (['range_km', 'fuel_l_100km', 'energy_kwh_100km'].includes(field)) {
    return (specs.test_cycle || '').toUpperCase();
  }
  return field;
}

// Field names, units and provenance are specific to the Australian catalogue.
// An empty field stays out of the picker until a feed actually reports it.
const groups = [
  ['Vehicle','车型'], ['Price','价格'], ['Performance','动力与能耗'],
  ['Charging','充电'], ['Safety & equipment','安全与配置'], ['Registration & sources','登记与来源'],
  ['Dimensions & capacity','车身与空间'], ['Chassis & tyres','底盘与轮胎'], ['Driver assistance','驾驶辅助'],
  ['Exterior & access','外观与进出'], ['Seats & climate','座椅与空调'], ['Cabin technology','座舱与多媒体']
];
const definitions = [
  ['engine_l',2,'Engine size (L)','发动机排量（升）',1],
  ['turbo',2,'Turbocharged','涡轮增压'],
  ['power_hp',2,'Power (hp)','功率（英制马力）',1],
  ['reported_mass_kg',6,'Reported mass (kg)','来源所列质量（千克）',1],
  ['usable_kwh',2,'Usable battery (kWh)','可用电量（度）',1],
  ['gross_kwh',2,'Gross battery (kWh)','电池总容量（度）',1],
  ['ac_kw',3,'AC charging (kW)','交流充电功率（千瓦）',1],
  ['dc_kw',3,'DC charging (kW)','直流充电功率（千瓦）',1],
  ['v2l',3,'Vehicle-to-load','对外放电'],
  ['ex_lct_aud',1,'List before LCT (AUD)','未计豪车税标价（澳元）',1],
  ['service_5yr_aud',1,'Five-year servicing (AUD)','五年保养费用（澳元）',1],
  ...['NSW','VIC','QLD','WA','SA','TAS','ACT','NT'].map(code =>
    ['da_'+code.toLowerCase(),1,code+' drive-away (AUD)',code+' 落地价（澳元）',1]),
  ['pedestrian_aeb',8,'Pedestrian braking','行人自动紧急制动'],
  ['connected_services',11,'Connected services','车联网服务'],
  ['keyless_entry',9,'Keyless entry','无钥匙进入'],
  ['power_seat',10,'Power seats','电动座椅'],
  ['heated_seats',10,'Heated seats','座椅加热'],
  ['ventilated_seats',10,'Ventilated seats','座椅通风'],
  ['massage_seats',10,'Massaging seats','座椅按摩'],
  ['apple_carplay',11,'Apple CarPlay','苹果 CarPlay'],
  ['android_auto',11,'Android Auto','安卓 Auto'],
  ['premium_audio',11,'Premium audio','高级音响'],
  ['tow_hitch',7,'Tow hitch','拖车钩'],
  ['led_headlights',9,'LED headlights','LED 前大灯'],
  ['make',0,'Make','品牌'], ['model',0,'Model','车系'], ['trim',0,'Variant','车型版本'],
  ['grade',0,'Grade','配置等级'],
  ['accel_s',2,'0–100 km/h (s)','百公里加速（秒）',1],
  ['top_kmh',2,'Top speed (km/h)','最高车速（公里/时）',1],
  ['drag_cd',6,'Drag coefficient (Cd)','风阻系数',1],
  ['turn_radius_m',7,'Turning radius (m)','转弯半径（米）',1],
  ['rear_steer',7,'Rear-wheel steering','后轮转向'],
  ['city_noa',8,'City NOA incl. subscriptions','城市 NOA（含订阅）'],
  ['noa_status',8,'City NOA · AU status','城市领航 · 澳洲状态'],
  ['noa_system',8,'City NOA system','城市领航系统'],
  ['noa_monthly',8,'City NOA per month (AUD)','城市领航月费（澳元）',1],
  ['noa_sources',8,'City NOA references','城市领航核验渠道'],
  ['noa_evkx',8,'EVKX · technical scope','EVKX · 技术范围'],
  ['noa_ai',8,'AI.Cars · review scope','AI.Cars · 评测范围'],
  ['app_control',9,'Remote app control','手机远程控制'],
  ['phone_key',9,'Bluetooth or UWB key','手机蓝牙或 UWB 钥匙'],
  ['mirror_memory',9,'Mirror memory','外后视镜记忆'],
  ['sentry',4,'Sentry mode','哨兵模式'],
  ['pressure_display',7,'Tyre pressure display','胎压显示'],
  ['flat_front',10,'Fold-flat front seats','前排座椅放平'],
  ['bev_heat_pump',10,'Heat pump on BEVs','纯电车型需热泵空调'],
  ['isofix',4,'ISOFIX anchors','ISOFIX 儿童座椅接口'],
  ['knee_airbag',4,'Driver knee airbag','驾驶员膝部气囊'],
  ['multi_brake',4,'Multi-collision braking','二次碰撞制动'],
  ['blind_detect',8,'Blind spot detection','盲区监测'],
  ['side_sensors',8,'Side parking sensors','侧向驻车雷达'],
  ['cabin_camera',8,'Cabin safety camera','车内安全摄像头'],
  ['sunroof',9,'Sunroof','天窗'],
  ['heated_mirror',9,'Heated mirrors','后视镜加热'],
  ['remote_start',9,'Remote engine start','远程启动发动机'],
  ['passenger_electric',10,'Power passenger seat','副驾电动调节'],
  ['rear_climate',10,'Rear climate control','后排独立空调'],
  ['sun_blinds',10,'Rear sunshades','后排遮阳帘'],
  ['coverage',0,'Specification coverage','参数完整度'],
  ['count',0,'Reported fields','已收录参数数',1],
  ['length_mm',6,'Length (mm)','车长（毫米）',1],
  ['width_mm',6,'Width (mm)','车宽（毫米）',1],
  ['height_mm',6,'Height (mm)','车高（毫米）',1],
  ['wheelbase_mm',6,'Wheelbase (mm)','轴距（毫米）',1],
  ['clearance_mm',6,'Clearance (mm)','最小离地间隙（毫米）',1],
  ['boot_l',6,'Boot, all seats up (L)','常规行李厢（升）',1],
  ['boot_folded_l',6,'Boot, rear seats down (L)','后排放倒容积（升）',1],
  ['boot_five_l',6,'Boot, five seats up (L)','五座状态行李厢（升）',1],
  ['tare_kg',6,'Tare (kg)','空车质量（千克）',1],
  ['kerb_kg',6,'Kerb weight (kg)','整备质量（千克）',1],
  ['max_kerb_kg',6,'Max kerb weight (kg)','最大整备质量（千克）',1],
  ['gvm_kg',6,'Gross vehicle mass (kg)','最大允许总质量（千克）',1],
  ['braked_kg',6,'Braked towing (kg)','带制动拖挂（千克）',1],
  ['unbraked_kg',6,'Unbraked towing (kg)','无制动拖挂（千克）',1],
  ['displacement_cc',2,'Displacement (cc)','发动机排量（毫升）',1],
  ['cylinders',2,'Cylinders','气缸数',1],
  ['bore_mm',2,'Bore (mm)','缸径（毫米）',1],
  ['stroke_mm',2,'Stroke (mm)','活塞行程（毫米）',1],
  ['compression',2,'Compression ratio','压缩比',1],
  ['engine_kw',2,'Engine power (kW)','发动机功率（千瓦）',1],
  ['torque_nm',2,'Engine torque (Nm)','发动机扭矩（牛米）',1],
  ['motor_kw',2,'Motor power (kW)','主电机功率（千瓦）',1],
  ['motor_nm',2,'Motor torque (Nm)','主电机扭矩（牛米）',1],
  ['rear_motor_kw',2,'Rear motor (kW)','后电机功率（千瓦）',1],
  ['rear_motor_nm',2,'Rear motor (Nm)','后电机扭矩（牛米）',1],
  ['system_kw',2,'System power (kW)','系统综合功率（千瓦）',1],
  ['system_nm',2,'System torque (Nm)','系统综合扭矩（牛米）',1],
  ['battery_v',2,'Battery (V)','电池电压（伏）',1],
  ['tank_l',2,'Fuel tank (L)','油箱容积（升）',1],
  ['urban_l',2,'Urban (L/100 km)','市区百公里油耗（升）',1],
  ['extra_l',2,'Extra-urban (L/100 km)','市郊百公里油耗（升）',1],
  ['co2',2,'CO₂ (g/km)','每公里二氧化碳（克）',1],
  ['front_axle',7,'Front suspension','前悬架'],
  ['rear_axle',7,'Rear suspension','后悬架'],
  ['front_disc',7,'Front discs (mm)','前制动盘直径（毫米）',1],
  ['rear_disc',7,'Rear discs (mm)','后制动盘直径（毫米）',1],
  ['tyre_mm',7,'Tyre width (mm)','轮胎宽度（毫米）',1],
  ['profile_pct',7,'Tyre profile (%)','轮胎扁平比（%）',1],
  ['wheel_in',7,'Wheel size (in)','轮毂尺寸（英寸）',1],
  ['tpms',7,'Tyre pressure monitor','胎压监测'],
  ['auto_hold',7,'Auto hold with EPB','电子驻车及自动驻车'],
  ['abs',4,'ABS','防抱死制动'],
  ['esc',4,'Stability control','车身稳定控制'],
  ['child_lock',4,'Child locks','儿童锁'],
  ['front_airbags',4,'Front airbags','前排正面气囊'],
  ['side_airbags',4,'Front side airbags','前排侧气囊'],
  ['curtain',4,'Curtain airbags','侧气帘'],
  ['centre_airbag',4,'Centre airbag','前排中央气囊'],
  ['aeb',8,'Emergency braking','主动刹车'],
  ['lane_keep',8,'Lane keeping','车道保持辅助'],
  ['lane_follow',8,'Lane following','车道跟随辅助'],
  ['blind_assist',8,'Blind spot collision assist','盲区防碰撞辅助'],
  ['blind_camera',8,'Blind spot camera','盲区影像'],
  ['rear_cross',8,'Rear cross traffic assist','后方横向来车辅助'],
  ['reverse_brake',8,'Reverse braking assist','倒车防碰撞辅助'],
  ['around_camera',8,'Surround view','360° 全景影像'],
  ['rear_camera',8,'Reversing camera','倒车影像'],
  ['parking_sensors',8,'Parking sensors','驻车雷达'],
  ['speed_assist',8,'Speed limit assist','限速辅助'],
  ['adaptive_cruise',8,'Adaptive cruise control','自适应巡航'],
  ['fatigue_alert',8,'Driver attention alert','疲劳驾驶提醒'],
  ['exit_warning',8,'Safe exit assist','开门安全辅助'],
  ['remote_park',8,'Remote parking','遥控泊车'],
  ['high_beam',9,'Auto high beam','自动远光灯'],
  ['auto_lights',9,'Automatic headlights','自动大灯'],
  ['rain_sensor',9,'Rain-sensing wipers','感应雨刷'],
  ['smart_key',9,'Smart key & push start','智能钥匙及一键启动'],
  ['remote_lock',9,'Remote locking','遥控门锁'],
  ['roof_glass',9,'Panoramic sunroof','全景天窗'],
  ['powered_boot',9,'Powered tailgate','电动尾门'],
  ['sliding_doors',9,'Powered sliding doors','电动侧滑门'],
  ['day_lights',9,'LED running lights','LED 日间行车灯'],
  ['fog_led',9,'LED front fog lamps','LED 前雾灯'],
  ['privacy_glass',9,'Privacy glass','隐私玻璃'],
  ['driver_electric',10,'Power driver seat','主驾电动调节'],
  ['driver_memory',10,'Seat memory','座椅记忆'],
  ['heated_front',10,'Heated front seats','前排座椅加热'],
  ['heated_rear',10,'Heated rear seats','后排座椅加热'],
  ['cooled_front',10,'Ventilated front seats','前排座椅通风'],
  ['heated_wheel',10,'Heated steering wheel','方向盘加热'],
  ['dual_climate',10,'Dual-zone climate control','双区自动空调'],
  ['rear_vents',10,'Rear air vents','后排出风口'],
  ['hud',11,'Head-up display','抬头显示'],
  ['wireless_charging',11,'Wireless phone charging','手机无线充电'],
  ['carplay',11,'Wireless CarPlay','无线苹果 CarPlay'],
  ['android',11,'Wireless Android Auto','无线安卓 Auto'],
  ['dab',11,'Digital radio','数字广播'],
  ['navigation',11,'Built-in navigation','车载导航'],
  ['speakers',11,'Speakers','扬声器数量',1],
  ['body',0,'Body','车身类型'], ['model_year',0,'Model year','年款',1], ['seats',0,'Seats','座位数',1],
  ['msrp',1,'MSRP (AUD)','指导价（澳元）',1], ['drive',1,'Drive-away (AUD)','落地价含预估（澳元）',1],
  ['price_basis',1,'Price basis','价格口径'], ['price_location',1,'Price location','报价地区'],
  ['powertrain',2,'Powertrain','动力类型'], ['drivetrain',2,'Drive','驱动形式'],
  ['transmission',2,'Transmission','变速箱'], ['power_kw',2,'Power (kW)','功率（千瓦）',1],
  ['range_km',2,'EV range (km)','纯电续航（公里）',1], ['test_cycle',2,'Test cycle','测试工况'],
  ['energy_kwh_100km',2,'Energy (kWh/100 km)','百公里电耗（度）',1],
  ['fuel_l_100km',2,'Fuel (L/100 km)','百公里油耗（升）',1],
  ['battery_kwh',2,'Battery (kWh)','电池容量（度）',1],
  ['minutes',3,'Charge time (min)','充电时长（分钟）',1], ['window',3,'Charge window','充电区间'],
  ['from_pct',3,'Start (%)','起始电量（%）',1], ['to_pct',3,'End (%)','结束电量（%）',1],
  ['charger_kw',3,'Charger (kW)','充电桩功率（千瓦）',1], ['charger_v',3,'Charger (V)','充电桩电压（伏）',1],
  ['added_km',3,'Range added (km)','补充续航（公里）',1], ['charge',3,'Charging conditions','充电条件原文'],
  ['rating',4,'ANCAP rating','ANCAP 安全评级'], ['stars',4,'ANCAP stars','ANCAP 星级',1],
  ['rating_year',4,'Rating year','评级年份',1], ['van_score',4,'Van score (%)','厢式车得分（%）',1],
  ['safety',4,'ANCAP report','ANCAP 原始评级'], ['key_types',4,'Key types','钥匙类型'],
  ['registrations',5,'Registered by model & fuel','同车系同动力登记量',1],
  ['built',5,'Year built','制造年份'], ['fuels',5,'Fuel','动力类型'], ['total',5,'Registered vehicles','登记车辆数',1],
  ['source',5,'Data source','数据来源'], ['sources',5,'Source count','参数来源数',1]
].map(([key,group,en,zh,number]) => ({key,group,en,zh,number:!!number}));
const byKey = Object.fromEntries(definitions.map(f => [f.key, f]));
// Keep the Chinese catalogue's condition IDs, section order and enabled
// defaults. Prices here are whole Australian dollars, never drive-away estimates.
const coreRules = [
  ['energy_type','powertrain',0,'choice',['BEV']],
  ['vehicle_length','length_mm',0,'range',['','5000'],false],
  ['vehicle_height','height_mm',0,'range',['','1500']],
  ['curb_weight','kerb_kg',0,'range',['','2200']],
  ['msrp','msrp',0,'range',['','70000']],
  ['zero_to_hundred','accel_s',0,'range',['0','7']],
  ['ev_range','range_km',0,'range',['150','']],
  ['top_speed','top_kmh',0,'range',['180','']],
  ['drag_coefficient','drag_cd',0,'range',['','0.25']],
  ['drive_mode','drivetrain',1,'choice',[],false],
  ['rear_wheel_steering','rear_steer',1,'feature',null,false],
  ['turning_radius','turn_radius_m',1,'range',['','5.5']],
  ['city_navigation','city_noa',1],
  ['remote_start','remote_start',1],
  ['remote_control','app_control',1],
  ['bluetooth_key','phone_key',1],
  ['seat_memory','driver_memory',1],
  ['mirror_memory','mirror_memory',1],
  ['sentry_mode','sentry',1],
  ['tire_pressure_display','pressure_display',1],
  ['front_seat_flat','flat_front',2,'feature',null,false],
  ['rain_sensor_wiper','rain_sensor',2],
  ['auto_headlight','auto_lights',2],
  ['bev_heat_pump','bev_heat_pump',2]
].map(([id,key,section,kind='feature',values,enabled=true]) => ({id,key,section,kind,values,enabled}));
const coreByKey = new Map(coreRules.map(c => [c.key,c]));

function coreRule(c) {
  if (c.key==='city_noa') return {op:'any',values:['Standard','Optional','AU subscription (HW4 + OTA)'],core:true};
  if (c.kind === 'range') return {op:'range',min:c.values[0],max:c.values[1],core:true};
  return {op:'any',values:c.kind === 'choice' ? [...c.values] : ['Standard'],core:true};
}
function initialConditions() {
  return Object.fromEntries(coreRules.filter(c => c.enabled).map(c => [c.key,coreRule(c)]));
}
function applicable(item, key) {
  const power = item.values.powertrain;
  if (!power.length) return true;
  if (key === 'bev_heat_pump') return power.includes('BEV');
  return true;
}
const featureStates = new Map([
  ['Standard','standard'], ['Optional','optional'], ['Not fitted','absent']
]);
function matchesCoreSelection(condition, values, choices) {
  if (condition.kind === 'feature' && choices.length === 1 && choices[0] === 'Standard') {
    // An unfamiliar report cannot confirm standard equipment, even alongside a positive one.
    if (!values.every(value => featureStates.has(value))) return false;
    return CarsCore.resolveAvailability(values, condition.key,
      value => [condition.key, featureStates.get(value)]) === 'standard';
  }
  return CarsCore.matchesAllChoices(choices, values);
}
// A pre-LCT price can rule out a version even when the inclusive MSRP is missing.
function exceedsBudget(item, key, rule) {
  return key === 'msrp' && rule.op === 'range' && valid(rule.max)
    && item.values.ex_lct_aud?.some(n => n > Number(rule.max));
}
const conditionChecks = {
  isCondition: (_, key, rule) => rule.core && coreByKey.has(key),
  applicable,
  valuesOf: (item, key) => item.values[key],
  allowMissing(item, key, rule) {
    if (exceedsBudget(item, key, rule)) return false;
    // A combustion-only powertrain cannot satisfy a positive EV range requirement.
    if (key === 'range_km' && Number(rule.min) > 0) {
      const power = item.values.powertrain;
      return !power.length || !power.every(v => ['Diesel','Petrol','HEV','MHEV'].includes(v));
    }
    return true;
  },
  matches(item, key, rule, values) {
    if (values && rule.op === 'any') {
      return matchesCoreSelection(coreByKey.get(key), values, rule.values);
    }
    return !exceedsBudget(item, key, rule) && filterField(item, key, rule);
  }
};
function assess(item, rules) {
  return CarsCore.assessConditions(item, rules, conditionChecks);
}
const options = {
  any:['Any selected','任选其一'], range:['Range','范围'], contains:['Contains','包含'],
  excludes:['Does not contain','不包含'], equals:['Equals','等于'], present:['Has value','有有效值'],
  missing:['Unknown','缺失值']
};
function entries(row, key, catalogue) {
  if (key === 'make' || key === 'model') return [row[key]];
  if (row.fuels) {
    if (key === 'built') return Object.keys(row.years || {});
    if (key === 'fuels') return Object.keys(row.fuels);
    if (key === 'total') return [row.total];
    return [];
  }
  if (key === 'count') return [fieldCount(row)];
  if (key === 'coverage') return [fieldCount(row) >= 45 ? 'Detailed' : 'Summary'];
  if (key === 'registrations') return [row.registrations?.count].filter(valid);
  if (key === 'trim' || key === 'model_year') return [row[key]].filter(valid);
  if (key === 'sources') return [uniq(row.observations.map(o => o.source)).length];
  if (urbanFields.has(key) && row.urbanReview) {
    const review=row.urbanReview.specs;
    if (key==='city_noa' && ['Conflicting evidence','HW3 rollout unconfirmed','Hardware unverified'].includes(review.noa_status)) return [];
    if (valid(review[key])) return Array.isArray(review[key]) ? review[key] : [review[key]];
    if (key!=='city_noa') return [];
  }
  return uniq(row.observations.flatMap(({source, specs:s}) => {
    if (key === 'source') return catalogue.sources[source].name;
    if (key === 'msrp') return s.price_basis === 'msrp_excl_on_roads' ? s.price_aud : [];
    if (key === 'drive') return ['drive_away','drive_away_estimate'].includes(s.price_basis) ? s.price_aud : [];
    if (key === 'key_types') return keyMembers(s.key_types);
    if (key === 'phone_key' && s.phone_key === undefined) {
      return keyMembers(s.key_types).some(v => /^(Bluetooth|UWB digital) key$/i.test(v)) ? 'Standard' : [];
    }
    return s[key];
  }).filter(valid));
}
function fieldCount(row) {
  return CarsCore.countReportedFields(row.observations, {
    fieldsOf: observation => observation.specs,
    isPresent: valid,
    keyOf: key => key.startsWith('da_') ? 'regional_price' : key
  });
}
function indexRow(row, catalogue) {
  const values = {}, search = [];
  for (const f of definitions) {
    const items = entries(row, f.key, catalogue);
    values[f.key] = items;
    for (const item of items) search.push(...words(f.key,item));
  }
  return {row, values, search:norm(search.join(' '))};
}
function filterField(item, key, rule) {
  const values = item.values[key];
  if (rule.op === 'present') return values.length > 0;
  if (rule.op === 'missing') return !values.length;
  if (rule.op === 'range') return CarsCore.withinBounds(values, rule.min, rule.max);
  if (rule.op === 'any') {
    const raw = key === 'key_types' ? item.row.observations.map(o => o.specs.key_types) : [];
    return CarsCore.matchesEnum(rule.values, values, raw);
  }
  const terms = values.flatMap(v => words(key,v)).filter(valid).map(norm);
  const term = norm(rule.value);
  if (rule.op === 'equals') return terms.includes(term);
  const found = terms.some(s => s.includes(term));
  return rule.op === 'excludes' ? !!terms.length && !found : found;
}
// Counts must use only the intersection of the selected years and fuels.
function subsetFleet(item, filters) {
  if (!item.row.fuels || !(filters.built || filters.fuels)) return item;
  const accept = (key, value) => !filters[key] || filterField({values:{[key]:[value]}}, key, filters[key]);
  const subset = CarsCore.subsetCounts(item.row.years || {'':item.row.fuels}, {
    acceptPartition: year => accept('built',year),
    acceptMember: fuel => accept('fuels',fuel)
  });
  if (!subset) return null;
  const {counts:fuels, partitions:built, total} = subset;
  return {...item, row:{...item.row,fuels,total},values:{...item.values,fuels:Object.keys(fuels),built,total:[total]}};
}
const compareRows = CarsCore.compareByValue(
  (item,level) => item.values[level.field][0],
  (x,y,level) => {
    const custom = level.priority;
    if (custom?.length) {
      const rank = v => {
        const i = custom.findIndex(t => words(level.field,v).filter(valid).map(norm).includes(t));
        return i < 0 ? Infinity : i;
      };
      const diff = rank(x)-rank(y);
      if (diff) return diff;
    }
    const delta = typeof x === 'number' ? x-y : x.localeCompare(y,'en-AU',{numeric:true});
    return level.dir === 'asc' ? delta : -delta;
  },
  valid
);
function* searchCandidates(source, config) {
  const terms = norm(config.q).split(/\s+/);
  for (const original of source) {
    const item = subsetFleet(original,config.filters);
    if (item && terms.every(term => item.search.includes(term))) yield item;
  }
}
function classifyRows(source, config) {
  const rules = Object.entries(config.filters);
  const {exact: filtered, review, gaps} = CarsCore.partitionMatches(
    searchCandidates(source, config), item => assess(item, rules)
  );
  const exact = CarsCore.sortRows(filtered,config.order,item => item.values.sources[0] || 0,compareRows,'sources');
  return {exact,review,gaps};
}
function findRows(source, config) {
  return classifyRows(source,config).exact;
}
function basicConditions(filters) {
  const basic = ['powertrain','msrp','range_km'];
  if (!basic.every(k=>filters[k]?.core)) return null;
  const keep = Object.entries(filters).filter(([k,v])=>!v.core || basic.includes(k));
  return keep.length < Object.keys(filters).length ? Object.fromEntries(keep) : null;
}
// Match the public crawl_cars page hierarchy, retaining AU field names and units.
const hierarchy = [
  ['Basic information','基本信息',[
    ['Vehicle identity','车型身份','trim make model model_year grade body seats coverage count source sources'],
    ['Pricing','价格与销售','msrp drive price_basis price_location ex_lct_aud service_5yr_aud da_nsw da_vic da_qld da_wa da_sa da_tas da_act da_nt']]],
  ['Powertrain','动力参数',[
    ['Acceleration','加速性能','accel_s'],['Range','续航里程','range_km test_cycle'],
    ['Top speed','最高车速','top_kmh'],['Energy type','动力与能源','powertrain'],
    ['Engine','发动机','displacement_cc cylinders engine_l turbo power_hp bore_mm stroke_mm compression engine_kw torque_nm'],
    ['Motors & output','电机及系统功率','power_kw motor_kw motor_nm rear_motor_kw gross_kwh usable_kwh rear_motor_nm system_kw system_nm battery_kwh battery_v'],
    ['Efficiency','能耗与排放','fuel_l_100km urban_l extra_l tank_l co2 energy_kwh_100km'],
    ['Charging','充电','minutes window from_pct ac_kw dc_kw v2l to_pct charger_kw charger_v added_km charge']]],
  ['Driver assistance','辅助/操控',[
    ['Intelligent driving','智能驾驶','city_noa noa_status noa_system noa_monthly noa_sources noa_evkx noa_ai adaptive_cruise lane_keep lane_follow blind_assist blind_detect speed_assist fatigue_alert cabin_camera'],
    ['Safety & braking','安全与制动辅助','sentry pressure_display tpms pedestrian_aeb aeb abs esc multi_brake rear_cross reverse_brake exit_warning child_lock isofix front_airbags side_airbags curtain centre_airbag knee_airbag'],
    ['Parking','泊车辅助','parking_sensors side_sensors around_camera blind_camera rear_camera remote_park'],
    ['Crash testing','碰撞测试','rating stars rating_year van_score safety']]],
  ['Exterior & security','外部/防盗',[
    ['Remote access','远程 / 钥匙','remote_start app_control phone_key smart_key remote_lock keyless_entry key_types'],
    ['Body & equipment','车身与外部配置','length_mm height_mm kerb_kg drag_cd width_mm wheelbase_mm clearance_mm tare_kg max_kerb_kg reported_mass_kg gvm_kg braked_kg unbraked_kg powered_boot sliding_doors sunroof roof_glass']]],
  ['Seats','座椅',[
    ['Seat memory','座椅记忆','driver_memory'],['Seats & space','座椅与空间','flat_front driver_electric passenger_electric power_seat heated_seats ventilated_seats massage_seats heated_front heated_rear cooled_front boot_l boot_five_l boot_folded_l']]],
  ['Lighting','灯光',[['Exterior lights','灯光功能','auto_lights high_beam day_lights led_headlights fog_led']]],
  ['Glass & mirrors','玻璃/视镜',[
    ['Mirrors','后视镜','mirror_memory heated_mirror'],['Wipers','雨刷','rain_sensor'],['Glazing','车窗','privacy_glass sun_blinds']]],
  ['Chassis','底盘与操控',[
    ['Driving & braking','行驶与制动','drivetrain rear_steer turn_radius_m transmission front_axle rear_axle front_disc rear_disc tow_hitch auto_hold'],
    ['Wheels & tyres','车轮与轮胎','tyre_mm profile_pct wheel_in']]],
  ['Interior & comfort','内饰与舒适',[
    ['Climate control','空调与空气','bev_heat_pump dual_climate rear_climate rear_vents heated_wheel'],
    ['Cabin & media','座舱与多媒体','hud wireless_charging carplay android dab connected_services apple_carplay android_auto premium_audio navigation speakers']]],
  ['Registrations','在册车辆',[
    ['Fleet composition','登记统计','built fuels registrations total']]]
];
const paths = new Map();
for (const [en,zh,parts] of hierarchy) {
  for (const [sub,cn,keys] of parts) {
    for (const key of keys.split(' ')) paths.set(key, [[en,zh],[sub,cn]]);
  }
}
const price = {key:'price_aud',en:'Price (AUD)',zh:'价格（澳元）'};
const basicColumns = ['trim','powertrain','drivetrain','city_noa','noa_status','noa_monthly','length_mm','height_mm','kerb_kg','msrp','da_nsw','drive','price_basis',
  'model_year','seats','body','transmission','displacement_cc','engine_l','engine_kw','power_hp','torque_nm','system_kw','fuel_l_100km',
  'range_km','battery_kwh','usable_kwh','dc_kw','accel_s','energy_kwh_100km','minutes','window','charger_kw','safety','wheelbase_mm','boot_l',
  'around_camera','adaptive_cruise','heated_front','cooled_front','driver_memory','rain_sensor','auto_lights','source','registrations'];
function defaults(fleet) {
  return {q:'',filters:fleet ? {} : initialConditions(),order:[fleet ? {field:'total',dir:'desc'} : {field:'msrp',dir:'asc'}],
    columns:fleet ? ['make','model','built','fuels','total'] : [...basicColumns],
    cardOrder:fleet ? 'total:desc' : 'msrp:asc'};
}
function initView(fleet) {
  const indexed = (fleet ? data.fleet : data.variants).map(row => indexRow(row,data));
  const visible = columnKeys(indexed,{columns:[...paths.keys()]}).map(k => byKey[k]).filter(Boolean);
  const choices = {};
  for (const f of visible) {
    const all = indexed.flatMap(item => item.values[f.key]);
    choices[f.key] = uniq(all).sort((a,b) => f.number ? a-b : String(a).localeCompare(String(b),'en-AU',{numeric:true}));
  }
  const initial = defaults(fleet);
  if (!fleet && !visible.includes(byKey.msrp)) {
    initial.order = [{field:'make',dir:'asc'}];
    initial.cardOrder = 'model:asc';
  }
  return {indexed, visible, initial, choices, config:structuredClone(initial)};
}
const ui = (id,...pair) => label($('#'+id),...pair);
function part(tag,cls,...text) {
  const node = text.length ? bi(tag,...text) : element(tag);
  node.className = cls;
  return node;
}
function action(cls,en,zh,click) {
  const b = button(en,zh,click);
  b.className = cls;
  return b;
}
function segment(node,on) {
  node.setAttribute('aria-pressed',String(on));
  node.classList.toggle('active',on);
}
function optionsFor(select, list, chosen) {
  select.replaceChildren(...list.map(([value,en,zh]) => new Option(plain(en,zh),value)));
  if (chosen !== undefined) select.value = chosen;
}
function startOver() {
  limit = 30;
  page = 1;
}
function resetView() {
  state = views[view].config = structuredClone(views[view].initial);
  startOver();
  redraw();
}
function clearFilters() {
  state.q = '';
  state.filters = {};
  startOver();
  redraw();
}
function update(key,rule) {
  if (rule) state.filters[key] = rule;
  else delete state.filters[key];
  startOver();
  render();
}
function filterText(key,rule,i) {
  const f = byKey[key];
  const name = i ? f.zh : f.en;
  if (rule.op === 'any') {
    if (rule.core && coreByKey.get(key)?.kind === 'feature') return name;
    return name+' '+rule.values.map(v => words(key,v)[i] || words(key,v)[0]).join(' / ');
  }
  if (rule.op === 'range') {
    const lo = rule.min, hi = rule.max;
    return name+' '+(lo && Number(lo) !== 0 && hi ? lo+' – '+hi : hi ? '≤'+hi : '≥'+lo);
  }
  return name+' '+options[rule.op][i]+' '+(rule.value || '');
}
function tag(key,rule) {
  const pair = [0,1].map(i => filterText(key,rule,i));
  const b = button(...pair,() => {delete state.filters[key];startOver();redraw();});
  b.title = plain('Remove filter','移除条件');
  return b;
}
function conditionOptions() {
  if (view === 'fleet') return [
    ['make','Make','品牌',[['fuels','Fuel','动力类型',['fuels']],['built','Year built','制造年份',['built']],['total','Registrations','在册数量',['total']]]]
  ];
  return hierarchy.map(([en,zh,parts],i) => [
    String(i),en,zh,parts.map(([e,z,keys]) => [keys.split(' ')[0],e,z,keys.split(' ').filter(k=>coreByKey.has(k))])
      .filter(p=>p[3].length)
  ]).filter(g=>g[3].length);
}
function conditionItem(key) {
  const f = byKey[key];
  const c = coreByKey.get(key) || {kind:f.number?'range':'choice'};
  const item = part('div','center-condition-item');
  item.dataset.conditionType = c.kind;
  if (c.kind === 'choice') {
    const block = part('div','center-choice-options');
    const values = key === 'powertrain' ? uniq(['BEV','EREV','PHEV','HEV','MHEV','Petrol','Diesel','Other',...(f.choices || [])])
      : key === 'drivetrain' ? uniq(['AWD','FWD','RWD',...(f.choices || [])]) : f.choices;
    for (const value of values) {
      const cell = element('label');
      const cb = element('input');
      cb.type = 'checkbox';
      cb.dataset.choice = key;
      cb.choiceValue = value;
      cb.onchange = () => {
        const items = new Set(state.filters[key]?.values || []);
        if (cb.checked) items.add(value); else items.delete(value);
        update(key,items.size ? {op:'any',values:[...items],core:view==='specs'} : null);
      };
      cell.append(cb,bi('span',...words(key,value)));
      block.append(cell);
    }
    item.append(block);
    return item;
  }
  const toggle = element('input');
  toggle.type = 'checkbox';
  toggle.dataset.condition = key;
  toggle.onchange = () => update(key,toggle.checked ? (key === 'total' ? {op:'range',min:'1',max:''} : coreRule(c)) : null);
  const caption = part('label',c.kind==='range'?'center-range-label':'');
  caption.append(toggle,bi('span',f.en,f.zh));
  item.append(caption);
  if (c.kind==='range') bindRange(item,f,view==='specs');
  return item;
}
function renderCenterFilters() {
  const container = $('#centerConditionList');
  container.replaceChildren();
  const cats = conditionOptions();
  const compact = mobile.matches;
  let pane = container;
  if (!cats.some(([id])=>id===activeCategory)) activeCategory = cats[0][0];
  if (compact) {
    const layout = part('div','mobile-filter-layout');
    const rail = part('nav','major-category-rail');
    rail.setAttribute('aria-label',plain('Categories','筛选分类'));
    for (const [id,en,zh,sections] of cats) {
      const ctl = action('major-category-button','','',()=>{
        activeCategory = id;
        renderCenterFilters();
        syncConditions();
        $('#mobile-panel').focus({preventScroll:true});
      });
      ctl.setAttribute('aria-controls','mobile-panel');
      segment(ctl,id===activeCategory);
      const badge = part('span','major-category-badge');
      badge.keys = sections.flatMap(p=>p[3]);
      ctl.append(part('span','major-category-label',en,zh),badge);
      rail.append(ctl);
    }
    pane = part('div','minor-content-pane');
    layout.append(rail,pane);
    container.append(layout);
  }
  for (const [id,en,zh,sections] of cats) {
    if (compact && activeCategory!==id) continue;
    const category = part('section',compact?'mobile-category-panel':'condition-major-group');
    if (compact) {
      category.id = 'mobile-panel';
      category.tabIndex = -1;
    }
    category.append(part('h3',compact?'mobile-category-title':'',en,zh));
    for (const [,e,z,keys] of sections) {
      const minor = part('div',compact?'mobile-minor-section':'condition-minor-group');
      const children = part('div',compact?'mobile-option-grid':'condition-options');
      children.append(...keys.map(conditionItem));
      minor.append(part('h4',compact?'mobile-minor-title':'',e,z),children);
      category.append(minor);
    }
    pane.append(category);
  }
}
function syncConditions() {
  for (const el of document.querySelectorAll('[data-choice]')) el.checked = state.filters[el.dataset.choice]?.values?.includes(el.choiceValue)||false;
  for (const el of document.querySelectorAll('[data-condition]')) {
    const r = state.filters[el.dataset.condition];
    el.checked = !!(r?.core || r?.op==='range');
  }
  for (const el of document.querySelectorAll('[data-bound]')) {
    const [key,side] = el.dataset.bound.split('-');
    if (document.activeElement!==el) el.value = state.filters[key]?.[side] || '';
  }
  for (const badge of document.querySelectorAll('.major-category-badge')) {
    const total = badge.keys.filter(k=>state.filters[k]).length;
    badge.hidden = !total;
    badge.textContent = total;
  }
  const chosen = Object.entries(state.filters);
  $('#selectedTags').replaceChildren(...chosen.map(([key,r])=>tag(key,r)));
  const advanced = chosen.filter(([k,r])=>!r.core && k!=='coverage');
  $('#activeFilters').replaceChildren(...advanced.map(([key,r])=>tag(key,r)));
  $('#clearFieldFilters').hidden = !advanced.length;
  const n = chosen.filter(([,r])=>r.core).length;
  ui('coreNote',view==='fleet'?'BITRE':n+' / 24 active',view==='fleet'?'登记统计':'已启用 '+n+' / 24 项');
  for (const b of document.querySelectorAll('#coverage button')) {
    const selected = state.filters.coverage?.values;
    segment(b,b.value ? selected?.includes(b.value)===true : !selected);
  }
  for (const b of document.querySelectorAll('#catalogueList button')) {
    segment(b,state.filters.source?.values?.includes(b.value)===true);
  }
}
function bindRange(box, f, core=false) {
  const rule = state.filters[f.key];
  const wrap = element('div');
  wrap.className = 'center-range-inputs';
  const inputs = ['min','max'].map((side,i) => {
    const el = element('input');
    el.type = 'number';
    el.step = 'any';
    el.min = '0';
    el.inputMode = 'decimal';
    el.placeholder = lang==='zh' ? (i?'最大':'最小') : (i?'Max':'Min');
    el.setAttribute('aria-label', plain(f.en + (i?' maximum':' minimum'), f.zh + (i?'上限':'下限')));
    el.value = rule?.op === 'range' ? rule[side] : '';
    if (core && f.key === 'accel_s') el.max = '10';
    el.dataset.bound = f.key + '-' + side;
    el.oninput = () => {
      if (el.max && Number(el.value) > Number(el.max)) el.value = el.max;
      for (const other of document.querySelectorAll('[data-bound="'+el.dataset.bound+'"]')) other.value = el.value;
      const [min,max] = inputs.map(input => input.value);
      update(f.key, min || max ? {op:'range',min,max,core} : null);
    };
    return el;
  });
  wrap.append(inputs[0], element('span','–'),inputs[1]);
  box.append(wrap);
}
function menu(items, value, title, change) {
  const el = element('select');
  el.setAttribute('aria-label',plain(...title));
  for (const [id,en,zh] of items) el.append(new Option(plain(en,zh),id));
  el.value = value;
  el.onchange = () => change(el.value);
  return el;
}
function groupModels(matches, order) {
  const [field,dir] = (order || 'default').split(':');
  const sign = dir==='asc' ? 1 : -1;
  const options = {};
  if (field==='model') {
    options.breakTies = (a,b) => sign*a.name.localeCompare(b.name,'en-AU',{numeric:true});
  } else if (field!=='default') {
    options.valuesOf = item => item.values[field];
    options.compare = (a,b) => sign*(a-b);
  }
  const groups = CarsCore.groupRows(matches, ({row:{make,model}}) => ({
    key: JSON.stringify([make,model]), name: make+' '+model
  }), options);
  return groups.map(({key,rows:items,name,rank}) =>
    options.valuesOf ? {key,items,name,rank} : {key,items,name});
}
function priceSpan(values) {
  const min = Math.min(...values), max = Math.max(...values);
  return aud.format(min)+(min===max ? '' : '–'+aud.format(max));
}
function metadata(items,keys) {
  const meta = part('div','card-meta');
  for (const key of keys) {
    const values = uniq(items.flatMap(item=>item.values[key]));
    if (!values.length) continue;
    const f = byKey[key];
    let strings;
    if (key==='msrp' || key==='drive') {
      const estimated = items.some(item=>item.values.price_basis.includes('drive_away_estimate'));
      const prefix = key==='msrp' ? ['MSRP','指导价'] : estimated ? ['Drive-away est.','预估落地价'] : ['Drive-away','落地价'];
      strings = prefix.map(p=>p+' '+priceSpan(values));
    } else if (f.number) {
      const low = Math.min(...values), high = Math.max(...values);
      const span = (low===high ? fmt(low) : fmt(low)+'–'+fmt(high));
      const units = {range_km:'km',fuel_l_100km:'L/100 km',engine_kw:'kW',battery_kwh:'kWh',accel_s:'s'};
      strings = units[key] ? [span+' '+units[key]] : [f.en+' '+span, f.zh+' '+span];
    } else strings = [0,1].map(i=>values.map(v=>words(key,v)[i]||words(key,v)[0]).join(' / '));
    meta.append(bi('span',...strings));
  }
  if (!items[0].row.fuels && !items.some(item=>item.values.msrp.length || item.values.drive.length)) {
    const nsw=items.flatMap(item=>item.values.da_nsw);
    if (nsw.length) meta.append(bi('span','NSW drive-away '+priceSpan(nsw),'新州落地价 '+priceSpan(nsw)));
  }
  return meta;
}
function sourceDetails(row) {
  const details = part('details','sku-details');
  details.append(bi('summary','Source links','来源链接'));
  if (row.fuels) details.append(linkFor(data.sources.bitre.name,data.sources.bitre.url));
  else for (const obs of row.observations) {
    const s = evidence(data,obs);
    details.append(linkFor(s.name,s.url));
    if (obs.date) details.append(element('small',' · '+obs.date));
  }
  if (row.urbanReview) details.append(urbanLinks(row.urbanReview));
  return details;
}
function indexComparisons(variants) {
  // Resolve against the full catalogue, even when filters hide a duplicate.
  const positions = CarsCore.uniqueIndex(variants.keys(), i => variants[i].id);
  return {
    canPick: id => Number.isInteger(positions.get(id)),
    rows: ids => Array.from(ids, id => positions.get(id)).filter(Number.isInteger)
      .sort((a,b) => a-b).map(i => variants[i])
  };
}
function pickControl(row) {
  const pick = part('label','compare-pick');
  const box = element('input');
  box.type = 'checkbox';
  box.setAttribute('aria-label',plain('Compare','对比')+' '+title(row));
  pick.append(box,bi('span','Compare','对比'));
  if (!comparisons.canPick(row.id)) {
    box.disabled = true;
    return pick;
  }
  box.dataset.pick = row.id;
  box.checked = selected.has(row.id);
  box.disabled = selected.size>=3 && !box.checked;
  box.onchange = () => {
    if (box.checked) selected.add(row.id); else selected.delete(row.id);
    for (const cb of document.querySelectorAll('[data-pick]')) {
      cb.checked = selected.has(cb.dataset.pick);
      cb.disabled = selected.size>=3 && !cb.checked;
    }
    comparison();
    updateStatus();
  };
  return pick;
}
function variantLink(item) {
  const open = action('variant-link',...names(item.row),()=>openSheet(item.row));
  const n = fieldCount(item.row);
  open.append(part('span','spec-link',n+' specs ›',n+' 项参数'));
  if (priceWarning(item.row)) open.append(part('span','fact-warning','Check prices','价格有差异'));
  if (item.row.urbanReview?.specs.city_noa) open.append(part('span','urban-label','City NOA · subscription, HW4 required','城市 NOA · 需订阅及 HW4'));
  if (item.pending.length) open.append(part('span','pending-flag',item.pending.length+' to verify',item.pending.length+' 项待核实'));
  return open;
}
function showCards() {
  const stack = $('#cardList');
  const fleet = view==='fleet';
  stack.replaceChildren();
  for (const [index,group] of modelGroups.slice(0,limit).entries()) {
    const article = part('article','series-card');
    const t = part('button','series-card-toggle');
    const make = group.items[0].row.make;
    const local = brands[make.toUpperCase()];
    const count = group.items.length;
    const reg = fleet ? fmt(group.items[0].row.total) : '';
    const indicator = part('span','series-expand-indicator');
    t.append(bi('h3',group.name,local && local+' '+group.items[0].row.model),
      part('span','series-match-count',fleet ? reg+' registered' : count+' matching '+(count===1?'variant':'variants'),
        fleet ? reg+' 辆在册车辆' : count+' 款车型符合条件'),indicator);
    const details = part('div','series-model-list');
    details.id = 'series-models-'+index;
    t.setAttribute('aria-controls',details.id);
    function disclose(on) {
      t.setAttribute('aria-expanded',String(on));
      label(indicator,...(on ? ['Collapse','收起'] : fleet ? ['View counts','查看登记量'] : ['View variants','查看型号']));
      details.hidden = !on;
      if (!on || details.childElementCount) return;
      for (const item of group.items) {
        const line = part('div','series-model-row');
        if (fleet) {
          for (const [fuel,n] of Object.entries(item.row.fuels)) {
            const pair = words('fuels',fuel);
            line.append(bi('b',pair[0]+' · '+fmt(n),(pair[1]||pair[0])+' · '+fmt(n)));
          }
        } else {
          const h = element('h4');
          h.append(variantLink(item));
          line.append(h, metadata([item],['powertrain','msrp','drive','drivetrain','range_km','fuel_l_100km','transmission']),pickControl(item.row));
        }
        line.append(sourceDetails(item.row));
        details.append(line);
      }
    }
    t.onclick = () => {
      if (expanded.has(group.key)) expanded.delete(group.key); else expanded.add(group.key);
      disclose(expanded.has(group.key));
    };
    disclose(expanded.has(group.key));
    article.append(t,metadata(group.items,fleet ? ['fuels','built'] : ['make','body','powertrain','msrp','drive','accel_s','range_km','fuel_l_100km']),details);
    stack.append(article);
  }
  if (!modelGroups.length) stack.append(part('div','empty-state','No matches. Remove a filter to see more vehicles.','没有匹配的数据，请移除部分条件。'));
  $('#loadMoreCards').hidden = modelGroups.length<=limit;
}
function hasReportedPrice(row) {
  return row.observations?.some(o => valid(o.specs.price_aud));
}
function columnKeys(items,config) {
  return CarsCore.populatedFields(config.columns,items,(item,key) =>
    key === 'price_aud' ? hasReportedPrice(item.row) : item.values[key]?.length);
}
function visibleColumns() {
  return columnKeys(matches.length ? matches : rows,state).map(k=>byKey[k]).filter(Boolean);
}
function sortLevels() {
  const drawer = $('#customSortLevels');
  drawer.replaceChildren();
  const free = fields.filter(f=>!state.order.some(l=>l.field===f.key));
  state.order.forEach((level,i)=>{
    const line = part('div','sort-level');
    const priority = element('input');
    priority.value = (level.priority||[]).join(', ');
    priority.placeholder = plain('Comma-separated priority','优先顺序，逗号分隔');
    priority.setAttribute('aria-label',priority.placeholder);
    priority.hidden = byKey[level.field].number;
    priority.oninput = () => { level.priority = priority.value.split(/[,，]/).map(norm).filter(Boolean); page=1;render(); };
    line.append(element('b',String(i+1)),
      menu(fields.filter(f=>free.includes(f)||f.key===level.field).map(f=>[f.key,f.en,f.zh]),level.field,
        ['Sort field','排序字段'],k=>{level.field=k;level.priority=[];page=1;sortLevels();render();}),
      menu([['asc','Ascending','升序'],['desc','Descending','降序']],level.dir,['Direction','方向'],dir=>{level.dir=dir;page=1;render();}),
      priority,action('text-button','Remove','移除',()=>{state.order.splice(i,1);page=1;sortLevels();render();}));
    drawer.append(line);
  });
  $('#addSortLevel').disabled = !free.length;
  $('#addSortLevel').onclick = ()=>{state.order.push({field:free[0].key,dir:'asc'});page=1;sortLevels();render();};
}
function groupHead(columns,depth) {
  const tr = part('tr',depth ? 'table-minor-row' : 'table-major-row');
  let previous, last;
  for (const f of columns) {
    const path = paths.get(f.key);
    const id = path.slice(0,depth+1).map(v=>v[0]).join('/');
    if (id===previous) last.colSpan+=1;
    else {
      last = bi('th',...path[depth]);
      last.scope = 'colgroup';
      tr.append(last);
      previous=id;
    }
  }
  return tr;
}
function measureHead() {
  if (mode!=='table') return;
  const head = $('#tableHead');
  let top = 0;
  for (const row of head.rows) {
    for (const cell of row.cells) cell.style.top = top+'px';
    top += row.getBoundingClientRect().height;
  }
  head.dataset.measured = 'true';
}
function compactClass(key) {
  return key==='trim' ? 'sku' : key==='make' ? 'col-compact-brand' : key==='model' ? 'col-compact-series'
    : byKey[key].number ? 'col-compact-range' : '';
}
function renderTable(columns) {
  const wrap = $('#tableWrap');
  const head = $('#tableHead');
  const prevX = wrap.scrollLeft;
  const active = document.activeElement;
  const focusKey = head.contains(active) && active.dataset.bound;
  const namesRow = part('tr','table-column-row');
  const filterRow = part('tr','filter-row');
  for (const f of columns) {
    const th = part('th',compactClass(f.key));
    th.scope='col';
    const level = state.order.find(x=>x.field===f.key);
    const sort = part('button','sort-button');
    const name = part('span','col-header-text',f.en,f.zh);
    const glyph = element('b',level ? level.dir==='asc' ? '↑' : '↓' : '↕');
    sort.append(name,glyph);
    sort.onclick = ()=>{
      state.order=[{field:f.key,dir:level?.dir==='asc'?'desc':'asc'}];
      page=1;sortLevels();render();
    };
    th.append(sort);
    namesRow.append(th);
    const filter = part('th',compactClass(f.key));
    if (f.number) {
      bindRange(filter,f,false);
      filter.firstChild.className = 'table-filter-range';
      filter.firstChild.querySelector('span').remove();
      for (const el of filter.querySelectorAll('input')) {
        el.className='filter-input';
        el.placeholder=lang==='zh' ? (el.dataset.bound.endsWith('-min')?'最小':'最大') : (el.dataset.bound.endsWith('-min')?'Min':'Max');
      }
    } else {
      const rule = state.filters[f.key];
      const b = action('filter-input'+(rule?' active':''), rule ? filterText(f.key,rule,lang==='zh'?1:0) : plain('Filter','筛选'),null,
        ()=>openChoices(f,b,rule?.values || [],values=>update(f.key,values.length ? {op:'any',values}:null)));
      b.title = plain('Filter '+f.en,'筛选'+f.zh);
      b.setAttribute('aria-label',b.title);
      filter.append(b);
    }
    filterRow.append(filter);
  }
  head.replaceChildren(groupHead(columns,0),groupHead(columns,1),namesRow,filterRow);
  const per = allRows ? Math.max(1,matches.length) : pageSize;
  const pages = Math.max(1,Math.ceil(matches.length/per));
  page=Math.min(pages,Math.max(1,page));
  const start = (page-1)*per;
  const slice = matches.slice(start,start+per);
  $('#tableBody').replaceChildren(...slice.map(item=>{
    const tr=element('tr');
    for(const f of columns){
      const td=tableValue(item,f.key);
      td.className=compactClass(f.key);
      if (f.key==='trim') td.append(pickControl(item.row),sourceDetails(item.row));
      tr.append(td);
    }
    return tr;
  }));
  $('#carTable').hidden = !matches.length;
  $('#emptyState').hidden = !!matches.length;
  $('#pager').hidden = allRows || !matches.length;
  $('#prevPage').disabled=page<=1;
  $('#nextPage').disabled=page>=pages;
  $('#pageJump').value=page;
  $('#pageJump').max=pages;
  ui('pageInfo','Page '+page+' / '+pages,'第 '+page+' / '+pages+' 页');
  ui('tableRenderStatus',slice.length+' / '+matches.length+' rows','已显示 '+slice.length+' / '+matches.length+' 条');
  if (focusKey) head.querySelector('[data-bound="'+focusKey+'"]')?.focus({preventScroll:true});
  wrap.scrollLeft=prevX;
  measureHead();
}
function openChoices(f,anchor,current,apply) {
  const panel = $('#enumPopup');
  const chosen = new Set(current);
  const search = element('input');
  search.type = 'search';
  search.placeholder = plain('Find an option','查找选项');
  search.setAttribute('aria-label',search.placeholder);
  const list = part('div','enum-list');
  const values = uniq([...(f.choices||[]),...current]);
  for (const v of values) {
    const row = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.checked = chosen.has(v);
    box.onchange = ()=>{if (box.checked) chosen.add(v); else chosen.delete(v);};
    row.append(box,bi('span',...words(f.key,v)));
    row.term=norm(words(f.key,v).join(' '));
    list.append(row);
  }
  search.oninput=()=>{for(const row of list.children) row.hidden=!row.term.includes(norm(search.value));};
  const foot = part('div','enum-actions');
  foot.append(action('text-button','Clear','清空',()=>{chosen.clear();for(const el of list.querySelectorAll('input'))el.checked=false;}),
    action('text-button','Cancel','取消',()=>{panel.hidden=true;anchor.focus();}),
    action('text-button','Apply','应用',()=>{panel.hidden=true;apply([...chosen]);}));
  panel.replaceChildren(bi('strong',f.en,f.zh),search,list,foot);
  panel.setAttribute('aria-label',plain(f.en,f.zh));
  panel.hidden = false;
  const r = anchor.getBoundingClientRect();
  panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,r.left))+'px';
  panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,r.bottom+4))+'px';
  search.focus({preventScroll:true});
}
function renderFieldEditor() {
  const choose = $('#fieldSelect');
  const operator = $('#fieldOperator');
  const entry = $('#fieldEntry');
  const field = fields.find(f=>f.key===choose.value) || fields.find(f=>f.key==='trim') || fields[0];
  const categoryOptions = [];
  let previous;
  for (const f of fields) {
    const path = paths.get(f.key);
    const title = path.map(p=>plain(...p)).join(' / ');
    if (previous!==title) {
      const group = element('optgroup');
      group.label=title;
      categoryOptions.push(group);
      previous=title;
    }
    categoryOptions.at(-1).append(new Option(plain(f.en,f.zh),f.key));
  }
  choose.replaceChildren(...categoryOptions);
  choose.value=field.key;
  choose.setAttribute('aria-label',plain('Field','筛选字段'));
  choose.onchange=renderFieldEditor;
  const rule = state.filters[field.key];
  const ops = field.number ? ['range','present','missing'] : ['contains','excludes','equals','any','present','missing'];
  optionsFor(operator,ops.map(op=>[op,...options[op]]),rule && ops.includes(rule.op) ? rule.op : ops[0]);
  operator.setAttribute('aria-label',plain('Match','筛选方式'));
  function showEntry() {
    const op=operator.value;
    let draft = [...(rule?.values || [])];
    const input = element('input');
    input.type='search';
    input.value = rule?.value || '';
    input.placeholder = plain('Keyword','包含关键字');
    input.setAttribute('aria-label',input.placeholder);
    const values = ['min','max'].map((side,i)=>{
      const node=element('input');
      node.type='number';node.step='any';node.min='0';
      node.placeholder=i ? plain('Max','最大') : plain('Min','最小');
      node.setAttribute('aria-label',node.placeholder);
      node.value=rule?.[side] || '';
      return node;
    });
    entry.replaceChildren();
    if (op==='range') entry.append(...values);
    else if (op==='any') {
      const b=action('choice-link','Choose options','选择枚举项',()=>openChoices(field,b,draft,v=>{
        draft=v; label(b,v.length+' selected','已选 '+v.length+' 项');
        update(field.key,v.length ? {op:'any',values:v} : null);
      }));
      if (draft.length) label(b,draft.length+' selected','已选 '+draft.length+' 项');
      entry.append(b);
    } else if (op!=='present' && op!=='missing') entry.append(input);
    const apply = ()=>{
      let value;
      if (op==='range') {
        const [min,max]=values.map(el=>el.value);
        value = min || max ? {op,min,max} : null;
      } else if (op==='any') value = draft.length ? {op,values:draft} : null;
      else if (op==='present'||op==='missing') value={op};
      else value=input.value.trim() ? {op,value:input.value.trim()} : null;
      update(field.key,value);
    };
    entry.onkeydown=e=>{if(e.key==='Enter' && e.target.tagName==='INPUT')apply();};
    $('#applyFieldFilter').onclick=apply;
    $('#applyObservedFieldFilter').onclick=()=>{update(field.key,{op:'present'});renderFieldEditor();};
  }
  operator.onchange=showEntry;
  showEntry();
}
function columnList() {
  const list = $('#columnList');
  const term=norm($('#columnSearch').value);
  const opened = new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.group));
  const scroll=list.scrollTop;
  list.replaceChildren();
  for (const [en,zh,parts] of hierarchy) {
    const main = part('div','column-major-group');
    for (const [sub,cn,keys] of parts) {
      const group = part('details','column-minor-group');
      group.dataset.group=sub;
      const subset = keys.split(' ').map(k=>byKey[k]).filter(f=>fields.includes(f)
        && norm([f.en,f.zh,en,zh,sub,cn].join(' ')).includes(term));
      if (!subset.length) continue;
      group.open=!!term || opened.has(sub) || (!opened.size && en==='Basic information');
      group.append(bi('summary',sub+' ('+subset.length+')',cn+' ('+subset.length+')'));
      for(const f of subset){
        const row=element('label'),box=element('input');
        box.type='checkbox';
        box.checked=state.columns.includes(f.key);
        box.disabled=lockedColumn(f.key);
        box.onchange=()=>{
          const columns = new Set(state.columns);
          if(box.checked) columns.add(f.key); else columns.delete(f.key);
          state.columns=fields.filter(col=>columns.has(col.key)).map(col=>col.key);
          render();
        };
        row.append(box,bi('span',f.en,f.zh));
        group.append(row);
      }
      main.append(group);
    }
    if (main.childElementCount) {
      main.prepend(bi('h3',en,zh));
      list.append(main);
    }
  }
  list.scrollTop=scroll;
}
function lockedColumn(k) {
  return view==='specs' ? k==='trim' : k==='make' || k==='model';
}
function historyKey() { return 'saved.'+view; }
function savedItems() {
  const list=readLocal(historyKey(),[]);
  return Array.isArray(list) ? list.filter(i=>i?.config && typeof i.name==='string') : [];
}
function historyList() {
  const history=savedItems();
  const list=$('#historyList');
  list.replaceChildren();
  if (!history.length) list.append(bi('span','No saved searches','暂无筛选历史。'));
  history.forEach((saved,i)=>{
    const line=part('div','history-item');
    const load=button(saved.name,null,()=>restore(saved.config));
    const del=action('delete','Delete','删除',()=>{
      if (storeLocal(historyKey(),history.filter((_,n)=>n!==i))) historyList();
    });
    line.append(load,del);
    list.append(line);
  });
}
function saveCurrent() {
  const name=$('#historyName').value.trim() || (state.q.trim()+' '+new Date().toLocaleString()).trim();
  const saved=[{name,config:state},...savedItems()];
  if (!storeLocal(historyKey(),saved)) {
    ui('historyStatus','Browser storage unavailable','浏览器存储不可用');
    return;
  }
  $('#historyName').value='';
  historyList();
  ui('historyStatus','Saved in this browser','已在当前浏览器保存');
  ui('saveHistory','Saved ✓','已保存 ✓');
  setTimeout(()=>ui('saveHistory','Save filters','保存筛选'),1600);
}
function restore(input) {
  try {
    const config = structuredClone(input);
    if (!Array.isArray(config.columns) || !Array.isArray(config.order) || typeof config.q!=='string' ||
      !config.filters || typeof config.filters!=='object' || Array.isArray(config.filters)) throw new Error();
    for (const [k,r] of Object.entries(config.filters)) {
      if (!Object.hasOwn(byKey,k) || !Object.hasOwn(options,r.op)) throw new Error();
      if (r.op==='any' && (!Array.isArray(r.values) || !r.values.every(v=>['string','number'].includes(typeof v)))) throw new Error();
      if (r.op==='range' && ![r.min,r.max].every(v=>typeof v==='string' && Number.isFinite(Number(v)))) throw new Error();
    }
    const allowed = k => fields.some(f=>f.key===k);
    // Legacy saved AU searches had one combined column with mixed price bases.
    config.columns = uniq([...fields.filter(f=>lockedColumn(f.key)).map(f=>f.key),
      ...config.columns.flatMap(k=>k==='price_aud'?['msrp','drive','price_basis']:k).filter(allowed)]);
    config.order = config.order.filter(l=>allowed(l.field) && ['asc','desc'].includes(l.dir)
      && (!l.priority || Array.isArray(l.priority) && l.priority.every(t=>typeof t==='string')));
    if (!cardOptions().some(([k])=>k===config.cardOrder)) config.cardOrder='default';
    state=views[view].config=config;
    startOver();redraw();
    ui('historyStatus','Loaded','已载入');
  } catch {
    ui('historyStatus','Invalid search or dataset','同步码或数据集不匹配');
  }
}
async function copyCode() {
  const input=$('#historySyncId');
  const bytes=new TextEncoder().encode(JSON.stringify({view,config:state}));
  input.value='AU1.'+btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
  try {
    await navigator.clipboard.writeText(input.value);
    ui('historyStatus','Code copied. Paste it on another AU site.','已复制，可粘贴到另一个澳洲站。');
  } catch {
    input.focus();input.select();
    ui('historyStatus','Select and copy the transfer code','请复制已选中的同步码');
  }
}
function loadCode() {
  try {
    const text=$('#historySyncId').value.trim();
    if (!text.startsWith('AU1.') || text.length>150000) throw new Error();
    const code=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(4)),s=>s.charCodeAt(0))));
    if (code.view!==view) throw new Error();
    restore(code.config);
  } catch {ui('historyStatus','Check the code and dataset','请检查同步码和所选数据集');}
}
function csvField(value) {
  const text=String(value ?? '');
  return '"'+(/^[\s]*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
}
function reportRows(list,columns) {
  return list.map(item=>Object.fromEntries(columns.map(f=>{
    let values=item.values[f.key];
    if (f.key==='trim') values=[title(item.row)];
    if (f.key==='fuels') values=values.map(v=>v+' '+item.row.fuels[v]);
    return [f.key,values.length<=1 ? (values[0]??null) : values];
  })));
}
function downloadFile(type,which) {
  const cfg=which==='default' ? views[view].initial : state;
  const list=which==='full' ? rows : which==='default' ? findRows(rows,cfg) : matches;
  const cols=which==='full' ? fields : columnKeys(list.length ? list : rows,cfg).map(k=>byKey[k]);
  const values=reportRows(list,cols);
  const lines = type==='csv' ? '\ufeff'+[cols.map(f=>plain(f.en,f.zh)),...values.map(record=>cols.map(f=>{
    const v=record[f.key];
    return Array.isArray(v) ? v.join(' | ') : v;
  }))].map(r=>r.map(csvField).join(',')).join('\r\n') :
    JSON.stringify({market:'AU',dataset:view,batch:data.batch,columns:cols.map(f=>f.key),rows:values,
      records:list.map(item=>({vehicle:item.row,pending:item.pending||[]})),sources:data.sources},null,2);
  const a=element('a');
  a.download=['aucars',view,which,data.batch].join('-')+'.'+type;
  a.href=URL.createObjectURL(new Blob([lines],{type:type==='csv'?'text/csv;charset=utf-8':'application/json'}));
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function linkFor(name,url) {
  const node = bi('a',...words('source',name));
  node.href = url;
  return node;
}
function report(specs, key) {
  const value = specs[key];
  if (key.startsWith('da_') || key==='ex_lct_aud' || key==='service_5yr_aud') return [aud.format(value)];
  if (key === 'price_aud') {
    const [en,zh] = words('price_basis',specs.price_basis);
    const location = specs.price_location ? ', ' + specs.price_location : '';
    return [aud.format(value)+' ('+en+location+')', aud.format(value)+'（'+zh+location+'）'];
  }
  if (['range_km','fuel_l_100km','energy_kwh_100km'].includes(key) && specs.test_cycle) {
    return [value + ' (' + specs.test_cycle + ')'];
  }
  return words(key,value);
}
function evidence(catalogue, obs) {
  const source = catalogue.sources[obs.source];
  if (typeof obs.url === 'string' && obs.url.startsWith('https://')) {
    return {name:source.name, url:obs.url};
  }
  return source;
}
function supplier(obs,field) {
  const url=obs.references?.[obs.ref_index?.[field]];
  if (obs.source==='bevdir' && typeof url==='string' && url.startsWith('https://')) {
    return linkFor(plain('Manufacturer','车厂原始资料'),url);
  }
  return null;
}
function priceWarning(row) {
  const specs=row.observations.map(o=>o.specs);
  const prices=specs.filter(s=>s.price_basis==='msrp_excl_on_roads').map(s=>s.price_aud).filter(valid);
  return uniq(prices).length>1 || specs.some(s=>valid(s.ex_lct_aud) && prices.some(v=>v<s.ex_lct_aud));
}
function specCell(catalogue, variant, field) {
  const cell = element('td'), list = element('ul');
  if (urbanFields.has(field) && variant.urbanReview) {
    for (const v of entries(variant,field,catalogue)) cell.append(bi('div',...words(field,v)));
    if (!cell.childElementCount) cell.textContent='—';
    else if (field==='noa_status') cell.append(urbanLinks(variant.urbanReview));
    return cell;
  }
  const facts = variant.observations.filter(obs => valid(obs.specs[field]));
  const {byScope} = CarsCore.groupEvidence(facts,obs => field === 'key_types'
    ? CarsCore.enumSetKey(keyMembers(obs.specs[field])) : obs.specs[field],obs => scopeOf(obs.specs,field));
  if (CarsCore.hasConflict(byScope)) {
    const warning = bi('strong','Sources disagree','来源有分歧');
    warning.className = 'conflict';
    cell.append(warning);
  }
  for (const obs of facts) {
    const [en,zh] = report(obs.specs,field);
    const {name,url} = evidence(catalogue,obs);
    const li = element('li');
    li.append((lang === 'zh' && zh ? zh : en) + ' · ',linkFor(name,url));
    const original=supplier(obs,field);
    if (original) li.append(' · ',original);
    if (lang === 'both' && zh && en !== zh) li.append(element('small',zh));
    if (obs.batch && obs.batch !== catalogue.batch) li.append(' · ' + plain('from','来自') + ' ' + obs.batch.slice(0,8));
    list.append(li);
  }
  if (list.childElementCount) cell.append(list);
  else cell.textContent = '—';
  return cell;
}
const groupOrder = [0,1,6,2,3,7,4,8,9,10,11,5];
function detailGroups() {
  return groupOrder.map(index => {
    const items = fields.filter(f => f.group === index && ![
      'trim','make','model','coverage','count','msrp','drive','price_basis','price_location','source','sources'
    ].includes(f.key));
    if (index === 1) items.push(price);
    return [groups[index], items];
  });
}
function openSheet(variant) {
  const box = $('#sheet-body');
  label($('#sheet-title'),...names(variant));
  label($('#close-sheet'),'Close','关闭');
  box.replaceChildren();
  if (variant.urbanReview) box.append(urbanPanel(variant.urbanReview));
  for (const obs of variant.observations) {
    const source = evidence(data,obs);
    const line=part('div','source-credit');
    line.append(linkFor(source.name,source.url));
    if (obs.date) line.append(element('span',obs.date));
    if (obs.price_date) line.append(bi('span','Price date '+obs.price_date,'价格日期 '+obs.price_date));
    box.append(line);
  }
  if (priceWarning(variant)) box.append(part('p','fact-warning','Published prices differ. Check the date and tax basis for each source.',
    '来源价格有差异，请核对报价日期、税费口径和版本。'));
  const pending = assess(indexRow(variant,data),Object.entries(state.filters))?.pending || [];
  if (pending.length) {
    const note = element('div');
    note.className = 'pending-notice';
    note.append(bi('h3','Needs verification · '+pending.length,'待核实 · '+pending.length+' 项'));
    const list = element('div');
    for (const key of pending) list.append(bi('span',byKey[key].en,byKey[key].zh));
    note.append(list);
    box.append(note);
  }
  for (const [group, items] of detailGroups()) {
    const grid = element('dl');
    for (const f of items) {
      const facts=variant.observations.filter(o=>valid(o.specs[f.key]));
      const parts=facts.map(o=>report(o.specs,f.key));
      if (f.key === 'model_year' && variant.model_year) parts.push([String(variant.model_year)]);
      if (f.key === 'registrations' && variant.registrations) parts.push([fmt(variant.registrations.count) + ' · ' + variant.registrations.fuel]);
      if (!parts.length) continue;
      const dd = element('dd');
      parts.forEach((pair,i)=>{
        const entry=bi('div',...pair);
        const obs=facts[i];
        if (obs && (variant.observations.length>1 || ['carexpert','carsales','carfitt'].includes(obs.source))) {
          const ref=evidence(data,obs);
          const attribution=part('div','source-by-field');
          attribution.append(linkFor(ref.name,ref.url));
          const original=supplier(obs,f.key);
          if (original) attribution.append(' · ',original);
          entry.append(attribution);
        }
        dd.append(entry);
      });
      grid.append(bi('dt',f.en,f.zh),dd);
    }
    if (grid.childElementCount) box.append(bi('h3',...group),grid);
  }
  $('#sheet').showModal();
  $('#sheet').scrollTop = 0;
}
function comparisonUrl(variants) {
  const slugs=uniq(variants.map(v=>v.urbanReview?.reviewSlug));
  if (slugs.length<2 || slugs.some(v=>!v)) return null;
  return urbanRegister.comparison+'?v='+encodeURIComponent(slugs.join(','));
}
function comparison() {
  const variants = comparisons.rows(selected);
  $('#comparison').hidden = $('#clear').hidden = view === 'fleet' || !variants.length;
  if ($('#comparison').hidden) return;
  const target=$('#urbanCompare'), url=comparisonUrl(variants);
  target.hidden=!url;
  if (url) target.href=url;
  else target.removeAttribute('href');
  const head = element('thead'), header = element('tr'), body = element('tbody');
  header.append(bi('th','Specification','参数'),...variants.map(v => bi('th',...names(v))));
  head.append(header);
  const details = detailGroups().flatMap(([,items]) => items);
  const visible = CarsCore.populatedFields(details,variants,(row,f) =>
    f === price ? hasReportedPrice(row) : entries(row,f.key,data).length);
  for (const f of visible) {
    const tr = element('tr');
    tr.append(bi('th',f.en,f.zh));
    for (const v of variants) {
      if (f.key === 'registrations') {
        tr.append(element('td',v.registrations ? fmt(v.registrations.count)+' · '+v.registrations.fuel : '—'));
      } else if (f.key === 'model_year') tr.append(element('td',v.model_year || '—'));
      else tr.append(specCell(data,v,f.key));
    }
    body.append(tr);
  }
  $('#compare-table').replaceChildren(head,body);
}

function tableValue(item,key) {
  const row = item.row;
  if (key === 'trim') {
    const cell = element('td');
    cell.append(variantLink(item));
    return cell;
  }
  const cell = element('td');
  for (const v of item.values[key]) {
    const text = ['total','registrations'].includes(key) ? [fmt(v)] :
      ['msrp','drive','ex_lct_aud','service_5yr_aud'].includes(key) || key.startsWith('da_') ? [aud.format(v)] : words(key,v);
    if (key === 'fuels') text[0] += ' · ' + fmt(row.fuels[v]);
    if (key === 'fuels' && text[1]) text[1] += ' · ' + fmt(row.fuels[v]);
    const el = bi('div',...text);
    if (key === 'powertrain') el.className = 'fuel';
    cell.append(el);
  }
  if (!cell.childElementCount) cell.textContent = '—';
  return cell;
}
function urbanLinks(review) {
  const links=part('div','urban-links');
  for (const ref of review.links) {
    const source=ref.source==='AU manufacturer'?['AU official','澳洲官网']:[ref.source,ref.source];
    const a=bi('a',source[0]+' · '+ref.label[0],source[1]+' · '+ref.label[1]);
    a.href=ref.url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    links.append(a);
  }
  return links;
}
function urbanPanel(review) {
  const wrap=part('section','urban-detail');
  const s=review.specs;
  const [en,zh]=words('noa_status',s.noa_status);
  wrap.append(bi('h3','City NOA · '+en,'城市领航 · '+zh));
  if (s.city_noa) {
    wrap.append(bi('b',s.noa_system+' · AUD '+s.noa_monthly+'/month',s.noa_system+' · 每月 '+s.noa_monthly+' 澳元'));
    wrap.append(bi('p','Check HW4, software rollout and an active subscription for this vehicle. The driver must supervise and be ready to take over.',
      '澳洲车系提供此服务，具体车辆需确认 HW4、软件推送及订阅状态。驾驶员必须全程监督并随时接管。'));
  } else if (s.noa_status==='Announced for AU') {
    wrap.append(bi('p','XPENG plans NGP in Australia in 2027. No activation or upgrade is confirmed for this version.',
      '小鹏计划于 2027 年在澳洲推出 NGP，尚未确认此版本能够使用或升级。'));
  } else {
    wrap.append(bi('p','Australian city driving is unconfirmed for this version.','此版本在澳洲能否使用城市领航仍需核实。'));
  }
  if (review.technical==='urban-supervised') wrap.append(bi('p',
    'EVKX · The urban criterion is following a destination through junctions and turns under supervision.',
    'EVKX · 城市领航需要在驾驶员监督下，按目的地路线通过路口并转弯。'));
  if (review.technical==='urban-china') wrap.append(bi('p',
    'EVKX · City NGP is described for China. It does not confirm an Australian release.',
    'EVKX · City NGP 的技术说明涉及中国市场，不能证明澳洲已经开放。'));
  if (review.links.some(link=>link.source==='AI.Cars')) wrap.append(bi('p',...urbanCases[review.context]));
  wrap.append(urbanLinks(review),bi('small','Reviewed '+review.reviewed+' · Review by '+review.reviewBy,
    '核验于 '+review.reviewed+' · 复核期限 '+review.reviewBy));
  return wrap;
}
function selectUrban(key,rule) {
  state.q='';
  state.filters={[key]:rule};
  startOver();
  redraw();
  const target=mode==='table'?$('#tableWrap'):$('#cardList');
  target.scrollIntoView({block:'start'});
}
function renderUrban() {
  const wrap=$('#urbanPanel');
  const reviewed=rows.filter(item=>item.row.urbanReview);
  wrap.hidden=view==='fleet' || !reviewed.length;
  if (wrap.hidden) return;
  const wasOpen=wrap.querySelector('details')?.open || false;
  wrap.replaceChildren();
  const row=part('div','urban-row');
  const heading=part('div','urban-copy');
  heading.append(bi('b','City NOA · Australian availability','城市 NOA · 澳洲专项核验'),
    bi('small','Includes paid access. Confirm hardware and activation for each car.','含付费订阅。具体车辆需核实硬件和开通状态。'));
  const rule=coreRule(coreByKey.get('city_noa'));
  const count=classifyRows(rows,{q:'',order:[],filters:{city_noa:rule}}).exact.length;
  const only=action('text-button','City NOA only ('+count+')','只筛城市 NOA（'+count+' 款）',()=>selectUrban('city_noa',rule));
  only.disabled=!count;
  only.title=plain('Replace the current filters with confirmed AU offers','替换当前条件，仅筛选在澳洲提供的服务');
  row.append(heading,only);
  const drawer=part('details','urban-drawer');
  drawer.open=wasOpen;
  drawer.append(bi('summary','Check sources & rollout','查看核验渠道与开放计划'));
  drawer.append(bi('p','These shortcuts replace other filters. Reference coverage is not a positive result. International reviews never set AU availability, prices or equipment.',
    '以下快捷筛选会替换现有条件。核验渠道仅代表有对应资料。海外评测不参与澳洲开放状态、定价和标配判定。'));
  const filters=part('div','urban-actions');
  for (const [key,v] of [['noa_sources','AU manufacturer'],['noa_sources','EVKX'],['noa_sources','AI.Cars'],['noa_status','Announced for AU']]) {
    const n=reviewed.filter(item=>item.values[key].includes(v)).length;
    if (!n) continue;
    const suffix=' ('+n+')';
    filters.append(action('text-button',v+suffix,(urbanLabels[v]||v)+suffix,()=>selectUrban(key,{op:'any',values:[v]})));
  }
  drawer.append(filters,urbanLinks({links:[
    {source:'EVKX',label:['Urban assistance definition','城市领航判定依据'],url:urbanRegister.definition},
    {source:'AI.Cars',label:['Driver assistance comparison','驾驶辅助对比'],url:urbanRegister.comparison}
  ]}));
  wrap.append(row,drawer);
}
function sources() {
  const box = $('#sources');
  box.replaceChildren(bi('h2','Data sources','数据来源'));
  if (data.variants.some(v=>v.urbanReview)) {
    box.append(bi('p','City NOA reviews use Australian manufacturer guidance. EVKX and AI.Cars provide context only. Last reviewed '+urbanRegister.reviewed+'.',
      '城市 NOA 专项核验以澳洲车企官网为准。EVKX 及 AI.Cars 仅作技术和市场对照。上次核验日期 '+urbanRegister.reviewed+'。'));
    box.append(linkFor('EVKX.net',urbanRegister.definition),document.createTextNode(' · '),linkFor('AI.Cars',urbanRegister.comparison));
  }
  const {carexpert,carsales,carfitt} = data.sources;
  if (carexpert) box.append(linkFor(carexpert.name,carexpert.url),bi('p',(carexpert.observed ? carexpert.observed+' · ' : '')+
    'Australian model specifications, dimensions, weights, charging capabilities and standard equipment.',
    (carexpert.observed ? carexpert.observed+' · ' : '')+'澳洲车型详细参数、尺寸质量、充电性能与标准配置。'));
  if (carsales) box.append(linkFor(carsales.name,carsales.url),bi('p',(carsales.observed ? carsales.observed+' · ' : '')+
    'Australian variant showroom specifications, MSRP when new, ANCAP ratings and equipment features.',
    (carsales.observed ? carsales.observed+' · ' : '')+'澳洲车系车型库、上市指导价、ANCAP 安全评级与功能配置。'));
  if (carfitt) box.append(linkFor(carfitt.name,carfitt.url),bi('p',(carfitt.observed ? carfitt.observed+' · ' : '')+
    'Australian vehicle specifications, eight-state drive-away prices, price dates and 5-year servicing estimates.',
    (carfitt.observed ? carfitt.observed+' · ' : '')+'澳洲在售车型参数、八州及领地上路价、价格更新日期与五年保养估算。'));
  for (const [id,s] of Object.entries(data.sources)) {
    if (!Object.hasOwn(summarySourceLabels,id)) box.append(element('p'),linkFor(s.name,s.url));
  }
}
function cardOptions() {
  return [['default','Follow table order','跟随结果排序'],['msrp:asc','MSRP · low to high','官方指导价 从低到高'],
    ['msrp:desc','MSRP · high to low','官方指导价 从高到低'],['accel_s:asc','Fastest acceleration','百公里加速 最快优先'],
    ['range_km:desc','Longest EV range','纯电续航 最长优先'],['model_year:desc','Newest model year','最新年款优先'],
    ['sources:desc','Most sources','数据来源 多源优先'],['count:desc','Most specifications','详细参数优先'],
    ['total:desc','Most registrations','登记数量 从多到少'],['model:asc','Model A–Z','车系名 A–Z']]
    .filter(([value])=>value==='default'||fields.includes(byKey[value.split(':')[0]]));
}
function renderEvidence(gaps) {
  const panel=$('#evidence');
  const priorOpen = new Set([...panel.querySelectorAll('details[open]')].map(node=>node.id));
  panel.replaceChildren();
  panel.hidden = view==='fleet' || !(gaps.length || oneMissing.length);
  if (panel.hidden) return;
  if (gaps.length) {
    const row=part('div','gap-row');
    const details=element('details');
    details.id='missingBreakdown';
    details.open=priorOpen.has(details.id);
    const counts=gaps.map(keys=>keys.length);
    const low=Math.min(...counts), high=Math.max(...counts);
    const range=low===high ? String(low) : low+'–'+high;
    details.append(bi('summary',
      fmt(gaps.length)+' excluded for missing data · '+range+' missing '+(high===1?'spec':'specs')+' each',
      fmt(gaps.length)+' 个版本因资料不足被排除，每个缺 '+range+' 项'));
    const tally = new Map();
    for (const keys of gaps) {
      for (const key of keys) tally.set(key,(tally.get(key)||0)+1);
    }
    const list=part('ul','gap-list');
    for (const [key,n] of [...tally].sort((a,b)=>b[1]-a[1])) {
      list.append(bi('li',byKey[key].en+' · '+fmt(n),byKey[key].zh+' · '+fmt(n)+' 个版本'));
    }
    details.append(list);
    row.append(details);
    const filters=basicConditions(state.filters);
    if (!matches.length && filters) {
      const count=findRows(rows,{...state,filters}).length;
      if (count) row.append(action('text-button basic-search',
        'Use powertrain, MSRP and range ('+count+')','只筛动力、指导价和续航（'+count+' 款）',()=>{
          state.filters=filters;
          startOver();
          redraw();
        }));
    }
    if (!matches.length && Object.keys(state.filters).length) row.append(action('text-button',
      'Clear filters · all '+fmt(rows.length)+' variants','清空筛选，浏览全部 '+fmt(rows.length)+' 个版本',clearFilters));
    panel.append(row);
  }
  if (oneMissing.length) {
    const details=element('details');
    details.id='singleMissing';
    details.open=priorOpen.has(details.id);
    details.append(bi('summary',
      'Review separately · '+oneMissing.length+' missing one spec, excluded from matches and current exports',
      '另有 '+oneMissing.length+' 个版本仅缺一项，待核实，不计入匹配和当前导出'));
    const list=part('ul','review-list');
    // Build long candidate lists only if the visitor opens the disclosure.
    function fill() {
      if (!details.open || list.childElementCount) return;
      for (const item of oneMissing) {
        const f=byKey[item.pending[0]];
        const line=element('li');
        line.append(action('variant-link',...names(item.row),()=>openSheet(item.row)),
          bi('span','Missing '+f.en,'缺少'+f.zh));
        list.append(line);
      }
    }
    details.ontoggle=fill;
    details.append(list);
    panel.append(details);
    fill();
  }
}
function updateStatus() {
  const review = oneMissing.length;
  const count = fmt(matches.length);
  if (view==='fleet') {
    const n=fmt(matches.reduce((acc,item)=>acc+item.row.total,0));
    ui('status',count+' models · '+n+' registered vehicles',count+' 个车系 · '+n+' 辆在册车辆');
  } else {
    ui('status',count+' matches · '+review+' for review · '+selected.size+' of 3 selected',
      count+' 个匹配版本 · 另有 '+review+' 个待核实 · 已选 '+selected.size+' / 3 个对比');
  }
}
const summarySourceLabels = {
  carexpert: ['CarExpert', 'CarExpert 覆盖'],
  carsales: ['carsales', 'carsales 覆盖'],
  carfitt: ['CarFitt', 'CarFitt 覆盖'],
};
function catalogueSources(sourcesMap) {
  return [...Object.keys(summarySourceLabels),'bevdir','kia','aaa'].filter(id=>sourcesMap?.[id]);
}
function overviewStats(items, sourcesMap) {
  const configured = catalogueSources(sourcesMap);
  const activeIds = configured.length
    ? configured
    : Object.keys(sourcesMap || {}).filter(id => id !== 'bitre').slice(0, 3);
  const perSource = Object.fromEntries(activeIds.map(id => [id, 0]));
  let twoSource = 0, threeSource = 0;
  for (const item of items) {
    const obs = item.row ? item.row.observations : item.observations;
    const seen = new Set((obs || []).map(o => o.source));
    if (seen.size === 2) twoSource += 1;
    else if (seen.size >= 3) threeSource += 1;
    for (const id of activeIds) {
      if (seen.has(id)) perSource[id] += 1;
    }
  }
  return {
    twoSource,
    threeSource,
    sources: activeIds.map(id => {
      const [en, zh] = summarySourceLabels[id] || [sourcesMap?.[id]?.name || id, (sourcesMap?.[id]?.name || id) + ' 覆盖'];
      return { id, en, zh, count: perSource[id] || 0 };
    }),
  };
}
function overview(columns) {
  const fleet = view==='fleet';
  const makeCell = (id, en, zh, n, tip) => {
    const cell = element('div'), strong = element('strong', fmt(n));
    strong.id = id;
    if (tip) cell.title = tip;
    cell.append(part('span', 'summary-label', en, zh), strong);
    return cell;
  };
  let cells;
  if (fleet) {
    cells = [
      ['visibleCount','Current results','当前结果',matches.length],
      ['totalCount','All records','全部记录',rows.length],
      ['modelCount','Matching models','匹配车系',modelGroups.length],
      ['makeCount','Makes','品牌',uniq(rows.map(i=>i.row.make)).length],
      ['fuelCount','Fuel types','动力类型',uniq(rows.flatMap(i=>i.values.fuels)).length],
      ['fleetTotal','Registered','登记数量',matches.reduce((n,i)=>n+i.row.total,0)],
      ['columnCount','Visible columns','可见列',columns.length],
    ].map(([id, en, zh, n]) => makeCell(id, en, zh, n));
  } else {
    const stats = overviewStats(rows, data.sources);
    const multiPct = rows.length ? ((stats.twoSource + stats.threeSource) / rows.length * 100).toFixed(1) : '0.0';
    const multi = element('div');
    multi.title = plain(
      `Variants matched across 2 / 3 sources (${multiPct}% multi-source)`,
      `双源对齐 / 三源对齐车型数（多源率 ${multiPct}%）`,
    );
    const strong = element('strong');
    const dual = element('span', fmt(stats.twoSource));
    dual.id = 'verifiedCount';
    const triple = element('span', fmt(stats.threeSource));
    triple.id = 'tripleVerifiedCount';
    strong.append(dual, ' / ', triple);
    multi.append(part('span', 'summary-label', '2-source / 3-source', '双源 / 三源'), strong);
    cells = [
      makeCell('visibleCount', 'Current results', '当前结果', matches.length),
      makeCell('totalCount', 'All records', '全部记录', rows.length),
      multi,
      ...stats.sources.map(s => makeCell(s.id + 'Count', s.en, s.zh, s.count)),
      makeCell('columnCount', 'Visible columns', '可见列', columns.length),
    ];
  }
  $('#summary').replaceChildren(...cells);
  $('#centerVisibleCount').textContent=fmt(modelGroups.length);
  if (modelGroups.length) ui('mobileViewResults','View '+modelGroups.length+' models','查看 '+modelGroups.length+' 个车系');
  else if (!$('#evidence').hidden) ui('mobileViewResults','View missing specs','查看缺项');
  else ui('mobileViewResults','Adjust filters','调整筛选条件');
  updateStatus();
}
function render() {
  $('#enumPopup').hidden=true;
  syncConditions();
  const {exact,review,gaps}=classifyRows(rows,state);
  matches=exact;
  oneMissing=review;
  renderEvidence(gaps);
  modelGroups=groupModels(matches,state.cardOrder);
  const columns=visibleColumns();
  overview(columns);
  comparison();
  if (mode==='center') showCards();
  else renderTable(columns);
}
function updateLayout() {
  const isTable=mode==='table';
  const workspace=$('#workspace');
  workspace.className='workspace mode-'+mode+(collapsed?' side-panel-collapsed':'');
  segment($('#centerMode'),!isTable);
  segment($('#tableMode'),isTable);
  for(const id of ['centerHero','cardToolbar','cardList','centerActions','mobileFilterActions']) $('#'+id).hidden=isTable;
  $('#tableRegion').hidden=!isTable;
  $('#toggleSidePanel').setAttribute('aria-expanded',String(!collapsed));
  ui('toggleSidePanel',...(collapsed?['Show sidebar','显示侧栏']:['Hide sidebar','隐藏侧栏']));
  $('#tableDisplayMode').value=allRows?'all':'paged';
  $('#pageSize').disabled=$('#applyPageSize').disabled=allRows;
}
function changeMode(value) {
  mode=value;
  updateLayout();render();
}
function panelToggle(el) {
  const target=$('#'+el.getAttribute('aria-controls'));
  el.setAttribute('aria-expanded',String(!target.hidden));
  label(el,...(target.hidden ? ['Expand','展开']:['Collapse','收起']));
  el.onclick=()=>{target.hidden=!target.hidden;panelToggle(el);};
}
function formatBatchTime(stamp) {
  const raw = String(stamp || '');
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(raw);
  if (!m) return raw;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Adelaide',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).formatToParts(d).map(p => [p.type, p.value]));
  const tz = parts.timeZoneName === 'GMT+10:30'
    ? 'ACDT'
    : parts.timeZoneName === 'GMT+9:30'
      ? 'ACST'
      : (parts.timeZoneName || 'ACST');
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${tz}`;
}
function renderMeta() {
  const meta=$('#dataMeta');
  meta.className='data-meta-grid';
  const time=formatBatchTime(data.batch);
  meta.replaceChildren();
  const add=(en,zh,v,tip)=>{
    const line=part('div','data-meta-item');
    if (tip) line.title=tip;
    line.append(part('span','data-meta-label',en,zh),part('span','data-meta-value',String(v)));
    meta.append(line);
  };
  add('Batch','数据批次',time,plain('Australian Central Time (Australia/Adelaide)','澳大利亚中部时间（阿德莱德，ACST/ACDT）'));
  const dates = Object.values(data.sources || {}).map(s => s.observed).filter(Boolean).sort();
  if (view==='fleet' && data.sources.bitre) add('Register','登记时点',data.sources.bitre.observed);
  else if (dates.length) add('Updated','采集日期',dates.at(-1));
  if (data.demo) add('Demo','演示数据','•');
}
function redraw() {
  const fleet=view==='fleet';
  document.documentElement.lang=lang==='zh'?'zh-CN':'en-AU';
  document.title=plain('AU Cars · Vehicle specifications','澳洲车型配置表');
  for(const el of document.querySelectorAll('[data-ui]')) label(el,...el.dataset.ui.split('|'));
  for(const el of document.querySelectorAll('[data-lang]')) segment(el,el.dataset.lang===lang);
  $('#views').hidden=!data.fleet?.length;
  segment($('#specs-view'),!fleet);
  segment($('#fleet-view'),fleet);
  renderMeta();
  ui('eyebrow',...(fleet?['BITRE · Australia','澳洲登记车系筛选']:['Australian vehicle catalogue','数据源车型筛选']));
  ui('heading',...(fleet?['Registered passenger cars','乘用车登记统计']:['Find cars by features and specifications','按功能与核心配置快速找车']));
  ui('intro',...(fleet?['Passenger cars built since 2022, grouped by model and fuel.','按车系、制造年份和动力类型查看在册车辆。']:
    ['Filter models, then open a card to see matching variants.','先按条件筛选车系，点击车系卡片再查看符合条件的具体车型。']));
  $('#globalSearch').value=state.q;
  $('#globalSearch').placeholder=plain('Model or feature','车型、配置');
  $('#columnSearch').placeholder=plain('Column name','配置名称');
  $('#resetFilters').title=plain('Restore default filters','恢复默认筛选');
  $('#resetFilters').setAttribute('aria-label',$('#resetFilters').title);
  $('#saleScopeSection').hidden=fleet;
  const directories=catalogueSources(data.sources);
  $('#catalogueLabel').hidden=!directories.length;
  $('#catalogueList').replaceChildren(...directories.map(id=>{
    const name=data.sources[id].name;
    const n=data.variants.filter(v=>v.observations.some(o=>o.source===id)).length;
    const b=action('segment',name+' · '+n,(words('source',name)[1]||name)+' · '+n,()=>{
      const values = new Set(state.filters.source?.values || []);
      if (values.has(name)) values.delete(name); else values.add(name);
      update('source',values.size ? {op:'any',values:[...values]} : null);
      renderFieldEditor();
    });
    b.value=name;
    return b;
  }));
  $('#coverage').replaceChildren(...[['','All vehicles','全部车型'],['Detailed','Detailed only','仅详细参数'],['Summary','Basic only','仅基础参数']].map(([v,en,zh])=>{
    const b=action('segment',en,zh,()=>{update('coverage',v?{op:'any',values:[v]}:null);renderFieldEditor();});
    b.value=v;return b;
  }));
  optionsFor($('#cardSortSelect'),cardOptions(),state.cardOrder);
  optionsFor($('#tableDisplayMode'),[['paged','Paged','分页显示'],['all','All rows','单页全部']],allRows?'all':'paged');
  ui('displayLabel',...(fleet?['Model display','车系显示方式']:['Variant display','SKU 显示方式']));
  $('#fieldOperator').setAttribute('aria-label',plain('Match','筛选方式'));
  $('#cardSortSelect').setAttribute('aria-label',plain('Card order','卡片排序'));
  $('#cardList').setAttribute('aria-label',plain('Matching models','匹配车系结果'));
  ui('historyStatus','Saved locally. Transfer a search with a code.','保存在当前浏览器，可用同步码跨站载入。');
  ui('emptyState','No matches. Clear a filter or restore defaults.','没有匹配的数据，请清空筛选或恢复默认。');
  $('#downloadList').replaceChildren();
  for (const [scope,en,zh] of [['full','Full','完整'],['default','Default','默认筛选']]) {
    for (const type of ['json','csv']) {
      const ext=type.toUpperCase();
      $('#downloadList').append(button(en+' '+ext,zh+' '+ext,()=>downloadFile(type,scope)));
    }
  }
  for(const el of document.querySelectorAll('.panel-toggle')) panelToggle(el);
  updateLayout();
  renderUrban();
  renderCenterFilters();
  renderFieldEditor();
  historyList();
  columnList();
  sortLevels();
  render();
  sources();
}
function switchView(next) {
  view=next;
  views[view] ??= initView(view==='fleet');
  const current=views[view];
  rows=current.indexed;
  fields=current.visible;
  state=current.config;
  for (const f of definitions) f.choices=current.choices[f.key] || [];
  activeCategory='';
  $('#columnSearch').value=$('#historyName').value=$('#historySyncId').value='';
  $('#fieldSelect').replaceChildren();
  startOver();redraw();
}
function setup(catalogue) {
  data=catalogue;
  reviewCatalogue(data);
  comparisons=indexComparisons(data.variants);
  mobile=matchMedia('(max-width: 720px)');
  mobile.addEventListener('change',()=>{renderCenterFilters();syncConditions();});
  const saved=readLocal('language','both');
  if (['both','en','zh'].includes(saved)) lang=saved;
  for (const el of document.querySelectorAll('[data-lang]')) el.onclick=()=>{
    lang=el.dataset.lang;storeLocal('language',lang);redraw();
  };
  $('#specs-view').onclick=()=>switchView('specs');
  $('#fleet-view').onclick=()=>switchView('fleet');
  $('#close-sheet').onclick=()=>$('#sheet').close();
  $('#centerMode').onclick=()=>changeMode('center');
  $('#tableMode').onclick=()=>changeMode('table');
  $('#globalSearch').oninput=e=>{state.q=e.target.value;startOver();render();};
  $('#resetFilters').onclick=$('#restoreCoreDefaults').onclick=$('#mobileRestoreDefaults').onclick=resetView;
  $('#clearCoreFilters').onclick=clearFilters;
  $('#applyFilterRefresh').onclick=()=>{startOver();redraw();};
  $('#clear').onclick=()=>{selected.clear();render();};
  $('#clearFieldFilters').onclick=()=>{
    state.filters=Object.fromEntries(Object.entries(state.filters).filter(([k,r])=>r.core || k==='coverage'));
    startOver();redraw();
  };
  $('#cardSortSelect').onchange=e=>{state.cardOrder=e.target.value;limit=30;render();};
  $('#loadMoreCards').onclick=()=>{limit+=30;showCards();};
  $('#mobileViewResults').onclick=()=>{
    const target = modelGroups.length ? $('#cardList') : $('#evidence').hidden ? $('#centerConditionList') : $('#evidence');
    const details = target === $('#evidence') && target.querySelector('details');
    if (details) details.open=true;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  };
  $('#toggleSidePanel').onclick=()=>{collapsed=!collapsed;updateLayout();};
  $('#saveHistory').onclick=$('#saveLocal').onclick=saveCurrent;
  $('#copySyncId').onclick=copyCode;
  $('#loadHistory').onclick=loadCode;
  $('#exportCsv').onclick=()=>downloadFile('csv','current');
  $('#exportJson').onclick=()=>downloadFile('json','current');
  $('#columnSearch').oninput=columnList;
  $('#showCoreColumns').onclick=()=>{state.columns=[...views[view].initial.columns];columnList();render();};
  $('#showAllColumns').onclick=()=>{state.columns=fields.map(f=>f.key);columnList();render();};
  $('#clearSortLevels').onclick=()=>{state.order=[];page=1;sortLevels();render();};
  const pageTo=n=>{page=n;render();$('#tableWrap').scrollTop=0;};
  $('#applyPageSize').onclick=()=>{
    const size=$('#pageSize');
    if (!size.reportValidity() || !Number.isSafeInteger(size.valueAsNumber)) {size.value=pageSize;return;}
    pageSize=size.valueAsNumber;pageTo(1);
  };
  $('#tableDisplayMode').onchange=e=>{allRows=e.target.value==='all';updateLayout();pageTo(1);};
  $('#prevPage').onclick=()=>pageTo(page-1);
  $('#nextPage').onclick=()=>pageTo(page+1);
  $('#goPage').onclick=()=>{const jump=$('#pageJump');if(jump.reportValidity() && jump.value)pageTo(jump.valueAsNumber);};
  $('#pageJump').onkeydown=e=>{if(e.key==='Enter') $('#goPage').click();};
  $('#pageSize').onkeydown=e=>{if(e.key==='Enter') $('#applyPageSize').click();};
  document.addEventListener('pointerdown',e=>{if(!$('#enumPopup').contains(e.target))$('#enumPopup').hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#enumPopup').hidden=true;});
  $('#workspace').hidden=false;
  switchView('specs');
  const resize=new ResizeObserver(()=>{
    document.documentElement.style.setProperty('--toolbar-height',(mobile.matches ? 0 : $('.topbar').offsetHeight+6)+'px');
    measureHead();
  });
  resize.observe($('.topbar'));
  resize.observe($('#tableHead'));
}
fetch('./catalogue.json', { cache: 'no-cache' }).then(response => {
  if (!response.ok) throw new Error('Catalogue unavailable');
  return response.json();
}).then(setup).catch(() => {
  label($('#dataMeta'),'The vehicle catalogue is currently unavailable.','暂时无法加载车辆数据。');
});
