'use strict';

// BEGIN cars-data-core (generated)
// The release tool embeds this block in each site's existing JavaScript bundle.
const CarsCore = (() => {
  // The hosts supply their labels, units and rules for multiline equipment.
  function textPixels(value) {
    const s = String(value ?? '');
    let width = 0;
    for (let i=0; i<s.length; i++) width += s.charCodeAt(i) <= 255 ? 7.2 : 13;
    return width;
  }

  function quantile(values, q) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a,b)=>a-b);
    const last = sorted.length-1;
    return sorted[last<7 ? last : Math.min(last, Math.max(0, Math.floor(last*q)))];
  }

  function packLines(items, {scale=1, maxCols=2, maxWidth, short, measure=textPixels}) {
    const limit = Math.max(2,Math.min(4,maxCols));
    const budget = maxWidth || [0,0,232,360,460][limit];
    const cost = (cols,px) => Math.ceil(cols*px*scale + 24 + (cols-1)*8);
    let width = 0, cols = 2;
    const lines = [];
    for (let i=0; i<items.length; i++) {
      const group = [items[i]];
      lines.push(group);
      if (!short(items[i])) continue;
      let widest = measure(items[i]);
      while (group.length<limit && i+1<items.length && short(items[i+1])) {
        const next = Math.max(widest,measure(items[i+1]));
        if (cost(group.length+1,next)>budget) break;
        group.push(items[++i]);
        widest = next;
      }
      if (group.length>1) {
        width = Math.max(width,cost(group.length,widest));
        cols = Math.max(cols,group.length);
      }
    }
    return width ? {lines,width,cols} : null;
  }

  function columnSamples(columns, rows, read) {
    const stats = new Map();
    for (const key of columns) {
      const line = [], totals = [], counts = [], formattedSamples = [];
      for (const row of rows) {
        const cell = read(row,key);
        if (cell == null) continue;
        const parts = cell.text.split('\n');
        formattedSamples.push(cell.text);
        let longest = 0, total = 0;
        for (const part of parts) {
          const n = textPixels(part);
          total += n;
          longest = Math.max(longest,n);
        }
        line.push(longest);
        totals.push(total);
        counts.push(Math.max(cell.minLines || 0,parts.length));
      }
      stats.set(key,{
        count:line.length, formattedSamples,
        p50LinePx:quantile(line,.5), p85LinePx:quantile(line,.85),
        p90LinePx:quantile(line,.9), maxLinePx:quantile(line,1),
        p50Items:quantile(counts,.5), p90Items:quantile(counts,.9), maxItems:quantile(counts,1),
        p85TotalPx:quantile(totals,.85), p90TotalPx:quantile(totals,.9)
      });
    }
    return stats;
  }

  function compactColumn(s, spacious=false) {
    if (!s?.count) return false;
    return spacious ?
      s.p90Items>=4 || (s.p50Items>=3 && s.maxItems>=4) || s.maxItems>=6 ||
      s.p85LinePx>=260 || (s.p50LinePx>=200 && s.maxLinePx>=280) :
      s.p90Items>=3 || (s.p50Items>=2 && s.maxItems>=4) ||
      s.p85LinePx>=210 || (s.p50LinePx>=170 && s.maxLinePx>=230);
  }

  function widenColumns(columns, widths, stats, dense, hasGrid, slack, options) {
    const {identity,numeric,smallScale} = options;
    const candidates = [];
    for (const col of columns) {
      const s = stats.get(col);
      if (!s.count) continue;
      const scale = dense.has(col) ? smallScale : 1;
      let extra = 0, weight = 0;
      if (col === identity) {
        extra = Math.min(170,Math.ceil(s.maxLinePx+24)-widths[col]);
        weight = 2;
      } else if (!numeric(col)) {
        if (s.p90Items>=3 || hasGrid[col]) {
          const n = Math.min(4,Math.max(2,Math.ceil(s.p90Items/2)));
          extra = Math.min(440,Math.ceil(n*(Math.min(s.p90LinePx,108)*scale+10)+28))-widths[col];
          weight = Math.max(2,s.p90Items*1.6);
        } else if (Math.max(s.maxLinePx,s.p85TotalPx)*scale+18>widths[col]) {
          extra = Math.min(360,Math.ceil(Math.max(s.p90LinePx,s.p85TotalPx)*scale+24))-widths[col];
          weight = Math.max(1.5,s.p90LinePx*scale/60);
        }
      }
      if (extra>0) candidates.push({col,extra,weight});
    }
    for (let pass=0; pass<3 && slack>=4; pass++) {
      const active = candidates.filter(c=>c.extra>0);
      const total = active.reduce((n,c)=>n+c.weight,0);
      let used = 0;
      for (const c of active) {
        const amount = Math.min(c.extra,Math.floor(slack*c.weight/total));
        widths[c.col] += amount;
        c.extra -= amount;
        used += amount;
      }
      if (!used) break;
      slack -= used;
    }
  }

  function tablePlan(columns, rows, viewport, options) {
    const settings = {sampleSize:120, smallScale:11/13, numeric:()=>false, minWidth:()=>0,
      headerWidth:()=>0, grid:()=>null, ...options};
    const {identity,smallScale,numeric,read,headerWidth,grid,minWidth} = settings;
    const sample = rows.slice(0,settings.sampleSize);
    const stats = columnSamples(columns,sample,read);
    const anchor = columns.includes(identity) ? identity : columns[0];
    const sum = widths => columns.reduce((s,k)=>s+widths[k],0);
    function size(relax) {
      const widths = Object.create(null), hasGrid = Object.create(null), denseColumns = new Set();
      for (const key of columns) {
        const s = stats.get(key);
        const dense = key !== anchor && !numeric(key) && compactColumn(s,relax);
        if (dense) denseColumns.add(key);
        const scale = dense ? smallScale : 1;
        const measured = [];
        for (const text of s.formattedSamples) {
          const layout = grid(key,text,scale);
          if (layout) measured.push(layout.width);
        }
        if (measured.length) hasGrid[key] = true;
        const multi = quantile(measured,.9);
        const cap = Math.max(multi,key===identity ? 250 : dense ? 168 : 185);
        const preferred = Math.max(headerWidth(key),multi,s.count ? s.p90LinePx*scale+(dense ? 18 : 14) : 0);
        widths[key] = Math.max(minWidth(key),numeric(key) ? 50 : 52,Math.min(cap,Math.ceil(preferred)));
      }
      return {widths,hasGrid,denseColumns};
    }
    let result = size(false);
    const spacious = viewport>720 && columns.length>0 && sum(result.widths)<viewport-8;
    if (spacious) {
      const relaxed = size(true);
      if (sum(relaxed.widths)<=viewport) result=relaxed;
      const slack = viewport-sum(result.widths)-Math.max(24,columns.length*4);
      if (slack>8) widenColumns(columns,result.widths,stats,result.denseColumns,result.hasGrid,slack,settings);
    }
    const gridCols = Object.create(null);
    for (const key of columns) {
      const width = result.widths[key];
      gridCols[key] = viewport>0 && viewport<=720 ? 2 : width>=360 ? 4 : width>=270 ? 3 : 2;
    }
    const titleWidth = result.widths[identity];
    const heights = sample.map(row=>{
      const text = titleWidth && read(row,identity)?.text;
      const lines = text ? Math.ceil(textPixels(text)/Math.max(80,titleWidth-16)) : 1;
      return Math.max(32,lines*18.5);
    });
    const typical = heights.length ? quantile(heights,.75) : 38;
    const density = result.denseColumns.size/Math.max(1,columns.length-(titleWidth ? 1 : 0));
    const [lo,hi,margin] = spacious ? [78,108,46] : density>=.45 ? [66,82,26] : [58,70,20];
    const scrollCapPx = Math.max(lo,Math.min(hi,Math.round(typical+margin)));
    return {...result,gridCols,scrollCapPx,scrollCapMobilePx:Math.max(72,scrollCapPx+12),
      spacious,fitContent:spacious && sum(result.widths)<=viewport,viewportWidth:viewport};
  }

  function setCellWidth(cell,width) {
    if (!cell?.style || !width) return;
    cell.style.width = cell.style.minWidth = cell.style.maxWidth = width+'px';
  }

  function fitScrollBoxes(body, start=0, reset=false) {
    if (!body?.children || typeof body.getBoundingClientRect!=='function') return;
    const boxes = [], updates = [];
    for (let i=Math.max(0,start || 0); i<body.children.length; i++) {
      const row = body.children[i];
      if (!row?.querySelectorAll) continue;
      for (const box of row.querySelectorAll('.dense-cell-scroll')) {
        if (reset && box.style?.maxHeight) box.style.maxHeight='';
        boxes.push(box);
      }
    }
    // Separate reads from writes to avoid a layout pass per table cell.
    for (const box of boxes) {
      const td = box.parentNode;
      if (!td?.getBoundingClientRect || !box.getBoundingClientRect || box.scrollHeight<=box.clientHeight+1) continue;
      const outer = td.getBoundingClientRect(), inner = box.getBoundingClientRect();
      const pad = td.classList?.contains('col-dense-value') ? 5 : 6;
      const top = Number.isFinite(inner.top) && Number.isFinite(outer.top) ?
        Math.max(0,Math.ceil(inner.top-outer.top)) : pad-1;
      const height = Math.floor(outer.height-top-pad-(td.dataset?.fieldSource ? 15 : 0));
      if (height>inner.height+2) updates.push([box,height]);
    }
    for (const [box,height] of updates) box.style.maxHeight=height+'px';
  }

  function filterPriority(order, common, keysOf) {
    const ranks = new Map();
    for (const [tier,roles] of [order,common].entries()) {
      roles.forEach((role,index)=>{
        for (const key of keysOf(role)) {
          if (!ranks.has(key)) ranks.set(key,{role,index,tier});
        }
      });
    }
    return ranks;
  }

  function enforceRequired(filters, required, ruleFor) {
    const result = {...filters};
    for (const key of required) result[key] = ruleFor(key);
    return result;
  }

  // Use one set per view for restoration, bulk removal and newly created controls.
  function requiredFilterControls(required, {ruleFor, title}) {
    const keys = new Set(required);
    const isRequired = key => keys.has(key);
    function relax(filters, requested) {
      const drop = new Set(requested);
      const entries = Object.entries(filters);
      const kept = entries.filter(([key]) => isRequired(key) || !drop.has(key));
      // Preserve identity so a blocked removal need not create an undo entry.
      return kept.length === entries.length ? filters : Object.fromEntries(kept);
    }
    function lock(input, key) {
      if (!isRequired(key)) return false;
      input.disabled = true;
      if (input.type === 'checkbox') input.checked = true;
      if (title) {
        input.title = title(key, true);
        if (input.type !== 'checkbox') input.setAttribute('aria-label', input.title);
      }
      return true;
    }
    function tag(doc, key, caption, remove) {
      const fixed = isRequired(key);
      const node = doc.createElement(fixed ? 'span' : 'button');
      if (fixed) {
        node.className = 'required-filter';
      } else {
        node.type = 'button';
        node.addEventListener('click', () => remove(key));
      }
      if (title) node.title = title(key, fixed);
      caption(node, key, fixed);
      return node;
    }
    return { isRequired, enforce: filters => enforceRequired(filters, keys, ruleFor), relax, lock, tag };
  }

  function mergeSaved(existing, incoming, keyOf) {
    const merged = Array.from(existing), seen = new Set(merged.map(keyOf));
    for (const item of incoming) {
      const id = keyOf(item);
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(item);
      }
    }
    return merged;
  }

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

  // Resolve one comparison scope using OEM + media-source precedence:
  // 1. OEM + >=1 agreeing named media site -> 'oem_media' (highest priority)
  // 2. OEM only (no media readings) -> 'oem_only'
  // 3. OEM vs exactly 1 disagreeing media site -> 'oem_override'
  // 4. No OEM, 1 media site -> 'single_media' (keeps singleSource label)
  // 5. No OEM, >=2 media sites all agreeing -> 'multi_media'
  // 6. No OEM, >=2 media sites disagreeing -> 'conflict'
  // 7. OEM vs >=2 media sites (none agreeing with OEM) -> 'conflict'
  function resolveScopeEvidence(facts, { identity, source, isOem }) {
    const oemKeys = new Set(), oemSources = [], oemSeen = new Set();
    const mediaBySource = new Map(), unnamedMedia = [], entries = [];
    let oemCount = 0;
    for (const fact of facts) {
      const key = identity(fact);
      const rawSource = source ? source(fact) : fact?.source;
      const named = rawSource != null && String(rawSource).trim() !== '';
      const oem = Boolean(isOem(fact));
      entries.push({fact, key, rawSource, named, oem});
      if (oem) {
        oemCount++;
        oemKeys.add(key);
        if (named && !oemSeen.has(rawSource)) {
          oemSeen.add(rawSource);
          oemSources.push(rawSource);
        }
      } else if (named) {
        if (!mediaBySource.has(rawSource)) mediaBySource.set(rawSource, {keys: new Set(), facts: []});
        const bucket = mediaBySource.get(rawSource);
        bucket.keys.add(key);
        bucket.facts.push({fact, key});
      } else {
        unnamedMedia.push({fact, key});
      }
    }
    const base = {
      resolved: false, key: null, winning: [], rejected: [],
      oemSources, mediaSources: [], dissentingMedia: [], singleSource: null,
    };
    if (!facts.length) return {...base, status: 'missing'};
    if (oemCount) {
      if (oemKeys.size > 1) return {...base, status: 'conflict'};
      const [oemKey] = oemKeys;
      const agreeingMedia = [], dissentingMedia = [];
      for (const [name, bucket] of mediaBySource) {
        if (bucket.keys.size === 1 && bucket.keys.has(oemKey)) agreeingMedia.push(name);
        else dissentingMedia.push(name);
      }
      const agreeingSet = new Set(agreeingMedia);
      const unnamedAllAgree = unnamedMedia.every(item => item.key === oemKey);
      const winning = [], rejected = [];
      for (const item of entries) {
        if (item.oem) winning.push(item.fact);
        else if (item.named && agreeingSet.has(item.rawSource)) winning.push(item.fact);
        else if (!item.named && item.key === oemKey) winning.push(item.fact);
        else rejected.push(item.fact);
      }
      if (agreeingMedia.length >= 1) {
        return {
          ...base, status: 'oem_media', resolved: true, key: oemKey,
          winning, rejected, mediaSources: agreeingMedia, dissentingMedia,
        };
      }
      if (mediaBySource.size === 0 && unnamedAllAgree) {
        return {
          ...base, status: 'oem_only', resolved: true, key: oemKey,
          winning, rejected, mediaSources: [], dissentingMedia: [],
        };
      }
      if (mediaBySource.size === 1 && unnamedAllAgree) {
        return {
          ...base, status: 'oem_override', resolved: true, key: oemKey,
          winning, rejected, mediaSources: [], dissentingMedia,
        };
      }
      return {...base, status: 'conflict', dissentingMedia};
    }
    const allKeys = new Set();
    for (const bucket of mediaBySource.values()) for (const k of bucket.keys) allKeys.add(k);
    for (const item of unnamedMedia) allKeys.add(item.key);
    if (allKeys.size > 1) return {...base, status: 'conflict'};
    const [onlyKey] = allKeys;
    const mediaSources = Array.from(mediaBySource.keys());
    if (mediaSources.length >= 2) {
      return {
        ...base, status: 'multi_media', resolved: true, key: onlyKey,
        winning: Array.from(facts), mediaSources,
      };
    }
    return {
      ...base, status: 'single_media', resolved: true, key: onlyKey,
      winning: Array.from(facts), mediaSources,
      singleSource: mediaSources.length === 1 ? mediaSources[0] : null,
    };
  }

  function resolveEvidence(facts, { identity, scope = () => 'default', source = f => f?.source, isOem = () => false } = {}) {
    const list = Array.from(facts || []);
    if (!list.length) {
      return {
        status: 'missing', resolved: false, key: null, winning: [], rejected: [],
        oemSources: [], mediaSources: [], dissentingMedia: [], singleSource: null,
      };
    }
    const scoped = new Map();
    for (const fact of list) {
      const ctx = scope(fact);
      if (!scoped.has(ctx)) scoped.set(ctx, []);
      scoped.get(ctx).push(fact);
    }
    if (scoped.size === 1 && !scoped.has('')) {
      return resolveScopeEvidence(list, { identity, source, isOem });
    }
    const byScope = new Map();
    let hasScopeConflict = false;
    for (const [ctx, group] of scoped) {
      const result = resolveScopeEvidence(group, { identity, source, isOem });
      byScope.set(ctx, result);
      if (ctx !== '' && result.status === 'conflict') hasScopeConflict = true;
    }
    const emptyGroup = scoped.get('');
    const emptyConflict = emptyGroup ? new Set(emptyGroup.map(identity)).size > 1 : false;
    const status = emptyConflict ? 'pending' : hasScopeConflict ? 'conflict' : 'pending';
    return {
      status, resolved: false, key: null, winning: [], rejected: [],
      oemSources: [], mediaSources: [], dissentingMedia: [], singleSource: null, byScope,
    };
  }

  // Sites decide which documents, dates, units and fields qualify.
  function evidenceVerdict(facts, { identity, scope, source, isOem }) {
    if (!isOem && facts.length < 2) return '';
    if (!facts.length) return '';
    const res = resolveEvidence(facts, {
      identity, scope, source, isOem: isOem || (() => false),
    });
    if (res.status === 'oem_media' || res.status === 'multi_media') return 'agreed';
    if (res.status === 'oem_only' || res.status === 'oem_override') return 'oem';
    if (res.status === 'conflict' || res.status === 'pending') return res.status;
    return '';
  }

  function reportsByField(reports, fieldsOf, eligible) {
    const groups = new Map();
    for (const report of reports) {
      const fields = fieldsOf(report);
      for (const key of Object.keys(fields)) {
        if (!eligible(key, fields[key], report)) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(report);
      }
    }
    return groups;
  }

  function dateInInterval(value, first, last) {
    const day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
    return day(value) && day(first) && day(last) && first <= value && value <= last;
  }

  // Each comparable field has one outcome. An absent value and a difference
  // require separate treatment, even when the difference is unresolved.
  function readingOutcome({missing, equal, comparable, allowFill}) {
    if (missing) return allowFill ? 'filled' : '';
    if (equal) return 'matched';
    return comparable ? 'differences' : '';
  }

  function countOutcomes(items, outcome) {
    const counts = {matched:0, filled:0, differences:0};
    for (const item of items) {
      const key = outcome(item);
      if (Object.hasOwn(counts, key)) counts[key]++;
    }
    return counts;
  }

  // A record holds a digest, an ordered column identity list and aligned rows.
  // A scalar denotes an identical value in every column. Missing cells remain
  // in place and repeated labels are allowed.
  function validSheet(record, digest, identities, {maxRows=1600, maxLabel=160, maxValue=600} = {}) {
    if (!Array.isArray(record) || record.length !== 3 || record[0] !== digest ||
        !/^[a-f0-9]{64}$/.test(digest) || !Array.isArray(record[1]) || !Array.isArray(record[2]) ||
        !identities.length || record[1].length !== identities.length || record[2].length > maxRows) return false;
    for (let i=0; i<identities.length; i++) {
      const a = identities[i], b = record[1][i];
      if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length ||
          !a.every((key,j) => key === b[j])) return false;
    }
    const valid = (value,limit) => typeof value === 'string' && value.length <= limit &&
      !/[<>\x00-\x1f]|:\/\//.test(value);
    return record[2].every(pair => Array.isArray(pair) && pair.length === 2 &&
      valid(pair[0],maxLabel) && !!pair[0] && (Array.isArray(pair[1]) ?
        pair[1].length === identities.length && pair[1].every(v=>valid(v,maxValue)) : valid(pair[1],maxValue)));
  }

  function sheetColumn(lines, index) {
    return lines.map(([name,cells])=>[name,Array.isArray(cells) ? cells[index] : cells]).filter(x=>x[1]);
  }

  // Verify the exact bytes before decoding UTF-8. The host owns the manifest,
  // permitted paths and localized diagnostics. No partial rows escape.
  async function verifyAsset(bytes, size, digest, subtle, errors={}) {
    if (!Number.isSafeInteger(size) || size<0 || bytes.byteLength!==size)
      throw Error(errors.size || 'Asset size mismatch');
    if (!subtle || typeof subtle.digest!=='function')
      throw Error(errors.crypto || 'WebCrypto unavailable');
    if (typeof digest!=='string' || !/^[a-f0-9]{64}$/.test(digest))
      throw Error(errors.checksum || 'Invalid checksum');
    const hash=await subtle.digest('SHA-256',bytes);
    const actual=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
    if (actual!==digest) throw Error(errors.checksum || 'Asset checksum mismatch');
  }

  async function verifiedParts(parts, expected, {subtle, pathAllowed, read, errors={}}) {
    if (!Array.isArray(parts) || !parts.length || !Number.isSafeInteger(expected) || expected<0)
      throw Error(errors.manifest || 'Invalid manifest');
    if (!subtle?.digest) throw Error(errors.crypto || 'WebCrypto unavailable');
    const paths=new Set();
    let total=0;
    for (const part of parts) {
      if (!part || typeof part.path!=='string' || !pathAllowed(part.path) || paths.has(part.path) ||
          typeof part.sha256!=='string' || !/^[a-f0-9]{64}$/.test(part.sha256) ||
          !Number.isSafeInteger(part.size) || part.size<0 ||
          !Number.isSafeInteger(part.rowCount) || part.rowCount<0)
        throw Error(errors.descriptor || 'Invalid asset descriptor');
      total+=part.rowCount;
      paths.add(part.path);
    }
    if (total!==expected) throw Error(errors.total || 'Incorrect manifest row count');
    const results=new Array(parts.length);
    let next=0, failed=false;
    async function worker() {
      try {
        while (!failed && next<parts.length) {
          const index=next++, part=parts[index];
          const response=await read(part.path);
          if (!response.ok) throw Error('HTTP '+response.status+' '+part.path);
          const raw=await response.arrayBuffer();
          await verifyAsset(raw,part.size,part.sha256,subtle,errors.asset?.(part.path));
          const records=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
          if (!Array.isArray(records) || records.length!==part.rowCount)
            throw Error((errors.rows || 'Incorrect part row count: ')+part.path);
          results[index]=records;
        }
      } catch (err) {
        failed=true;
        throw err;
      }
    }
    await Promise.all(Array.from({length:Math.min(parts.length,4)},worker));
    const rows=results.flat();
    if (rows.length!==expected) throw Error(errors.total || 'Incorrect total row count');
    return rows;
  }

  async function verifiedRanges(first, {size, digest, subtle, blockSize, maxBytes, read}) {
    if (!Number.isSafeInteger(size) || size<1 || !Number.isSafeInteger(maxBytes) || size>maxBytes ||
        !Number.isSafeInteger(blockSize) || blockSize<1) throw Error('Invalid catalogue size');
    const data=new Uint8Array(size);
    let response=first;
    for (let start=0;start<size;) {
      const part=response.status===206;
      const end=part ? Math.min(size,start+blockSize) : size;
      if (part && response.headers.get('Content-Range')!=='bytes '+start+'-'+(end-1)+'/'+size)
        throw Error('Incorrect catalogue range');
      if (!part && (response.status!==200 || start!==0)) throw Error('Incomplete catalogue');
      const raw=new Uint8Array(await response.arrayBuffer());
      if (raw.length!==end-start) throw Error('Catalogue size mismatch');
      data.set(raw,start);
      start=end;
      if (start<size) response=await read(start);
    }
    await verifyAsset(data,size,digest,subtle);
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
  }

  async function decodeSheets(packed, verify, {maxEncoded=2000000, maxBytes=16*1024*1024} = {}) {
    if (!packed || typeof packed.gzip !== 'string' || packed.gzip.length > maxEncoded ||
        !/^[a-f0-9]{64}$/.test(packed.sha256)) throw Error('Invalid specification archive');
    const bytes = Uint8Array.from(atob(packed.gzip), c=>c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const piece = await reader.read();
      if (piece.done) break;
      size += piece.value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw Error('Specification archive exceeds limit');
      }
      chunks.push(piece.value);
    }
    const raw = await new Blob(chunks).arrayBuffer();
    if (await verify(raw,size,packed.sha256) !== true) throw Error('Invalid specification digest');
    const sheets = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    if (!sheets || typeof sheets !== 'object' || Array.isArray(sheets)) throw Error('Invalid specification sheets');
    return sheets;
  }

  // Direct links have already been qualified by the consumer. For inferred
  // links, reject reuse across incompatible scopes even when a competing row
  // itself matched multiple candidate columns.
  function bindColumns(rows, {direct, candidates, scope, preferred}) {
    const pairs = [], owners = new Map(), confirmed = new Set();
    for (const row of rows) {
      const explicit = direct(row);
      if (explicit) {
        if (!owners.has(explicit)) owners.set(explicit,new Set());
        owners.get(explicit).add(scope(row));
        const pair = [row,explicit];
        confirmed.add(pair);
        pairs.push(pair);
        continue;
      }
      let choices = candidates(row);
      const dated = choices.filter(preferred);
      if (dated.length) choices = dated;
      for (const column of choices) {
        if (!owners.has(column)) owners.set(column,new Set());
        owners.get(column).add(scope(row));
      }
      if (choices.length === 1) pairs.push([row,choices[0]]);
    }
    return pairs.filter(pair => confirmed.has(pair) || owners.get(pair[1]).size === 1);
  }

  // Preserve every report for auditing, but show each comparable reading
  // once. Different conditions (price bases, test cycles, etc.) never mix.
  function detailReadings(reports, {identity, scope, source, isOem}) {
    const facts = Array.from(reports);
    const values = [], buckets = new Map();
    for (const fact of facts) {
      const context = scope(fact), value = identity(fact);
      if (!buckets.has(context)) buckets.set(context, new Map());
      const group = buckets.get(context);
      if (!group.has(value)) {
        const entry = {first:fact, reports:[]};
        group.set(value, entry);
        values.push(entry);
      }
      group.get(value).reports.push(fact);
    }
    const resolution = resolveEvidence(facts, {identity, scope, source, isOem: isOem || (() => false)});
    const verdict = evidenceVerdict(facts, {identity, scope, source, isOem});
    return {values, verdict, warning:verdict === 'conflict' || verdict === 'pending' ? verdict : '', resolution};
  }

  // Verification history belongs to the data, not the discrepancy list.
  // Consumers translate their own status vocabulary before this boundary.
  function reviewIssues(records, outcome = record => record.outcome) {
    const issues = [];
    for (const record of records) {
      const status = outcome(record);
      if (status === 'conflict' || status === 'differences') issues.push(record);
    }
    return issues;
  }

  function nodeWithClass(doc, tag, name) {
    const node = doc.createElement(tag);
    node.className = name;
    return node;
  }

  function lazyDetails(doc, name, summary, build) {
    const container = nodeWithClass(doc, 'details', name);
    container.appendChild(summary);
    let built = false;
    container.addEventListener('toggle', () => {
      if (built || !container.open) return;
      built = true;
      build(container);
    });
    return container;
  }

  // Work with nodes prepared by the adapter so localization, validated
  // links and rich text never pass through HTML interpolation.
  function issueBlock(doc, title, lines) {
    const block = nodeWithClass(doc, 'div', 'fact-evidence');
    const label = doc.createElement('b');
    label.textContent = title;
    block.appendChild(label);
    for (const line of lines) {
      if (typeof line === 'string') {
        const text = doc.createElement('div');
        text.textContent = line;
        block.appendChild(text);
      } else if (line) block.appendChild(line);
    }
    return block;
  }

  function variantDetails(doc, {summary, records, outcome, describeCount, renderIssue, sources, extra}) {
    const issues = reviewIssues(records, outcome);
    if (issues.length) {
      const badge = nodeWithClass(doc, 'small', 'sku-audit');
      badge.textContent = describeCount(issues.length);
      summary.appendChild(badge);
    }
    return lazyDetails(doc, 'sku-details', summary, container => {
      for (const record of issues) container.appendChild(renderIssue(record));
      const list = nodeWithClass(doc, 'ul', 'sku-source-links');
      let hasLinks = false;
      for (const link of sources()) {
        const item = doc.createElement('li');
        item.appendChild(link);
        list.appendChild(item);
        hasLinks = true;
      }
      if (hasLinks) container.appendChild(list);
      if (extra) extra(container);
    });
  }

  function variantRow(doc, title, content) {
    const row = nodeWithClass(doc, 'div', 'series-model-row');
    if (title) row.appendChild(title);
    for (const node of content) row.appendChild(node);
    return row;
  }

  // Render the variants once, on first expansion. Keep the button and
  // focus intact while switching the accessible expanded state.
  function seriesCard(doc, {id, key, title, count, meta, expanded, describe, rows, onChange}) {
    const card = nodeWithClass(doc, 'article', 'series-card');
    const toggle = nodeWithClass(doc, 'button', 'series-card-toggle');
    toggle.type = 'button';
    toggle.dataset.seriesKey = key;
    toggle.setAttribute('aria-controls', id);
    const indicator = nodeWithClass(doc, 'span', 'series-expand-indicator');
    indicator.setAttribute('aria-hidden', 'true');
    count.className = 'series-match-count';
    for (const node of [title, count, indicator]) toggle.appendChild(node);
    const list = nodeWithClass(doc, 'div', 'series-model-list');
    list.id = id;
    card.appendChild(toggle);
    card.appendChild(meta);
    card.appendChild(list);
    let built = false;
    function disclose(open) {
      toggle.setAttribute('aria-expanded', String(open));
      indicator.textContent = describe(open);
      list.hidden = !open;
      if (open && !built) {
        built = true;
        for (const row of rows()) list.appendChild(row);
      }
    }
    toggle.addEventListener('click', () => {
      const open = list.hidden;
      disclose(open);
      onChange(open);
    });
    disclose(!!expanded);
    return card;
  }

  function specificationDetails(doc, entries, {caption, label, placeholder, normalize, header=[]}) {
    const summary = doc.createElement('summary');
    summary.textContent = caption;
    const container = lazyDetails(doc, 'maker-table', summary, () => {
      const search = doc.createElement('input'), listing = doc.createElement('dl');
      search.type = 'search';
      search.setAttribute('aria-label',label);
      search.placeholder = placeholder;
      const lines = entries.map(([name,value])=>{
        const term = doc.createElement('dt'), result = doc.createElement('dd');
        term.textContent = name;
        result.textContent = value;
        listing.appendChild(term);
        listing.appendChild(result);
        return [term,result,normalize(name+' '+value)];
      });
      search.addEventListener('input',()=>{
        const target = normalize(search.value);
        for (const [term,result,text] of lines) term.hidden = result.hidden = !text.includes(target);
      });
      container.appendChild(search);
      container.appendChild(listing);
    });
    for (const node of header) container.appendChild(node);
    return container;
  }

  function validReadingKey(key) {
    return Number.isFinite(key) || (typeof key === 'string' && key.trim() !== '');
  }

  // Adapters select eligible facts for one identity, field and scope. Omit
  // held for a gap, or pass every normalized reading of an existing cell.
  function agreedReading(reports, keyOf, held) {
    const facts = [];
    let value;
    for (const report of reports) {
      const key = keyOf(report);
      if (!validReadingKey(key)) return null;
      if (facts.length && key !== value) return null;
      value = key;
      facts.push(report);
    }
    if (!facts.length) return null;
    if (held !== undefined) {
      if (!Array.isArray(held) || !held.length) return null;
      for (const prior of held) if (prior !== value) return null;
    }
    return {value, facts};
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

  // Use all comparable observations in the dataset, not the filtered subset.
  // Choose the finest precision represented by at least 2% of the readings.
  function representativeStep(rows, valuesOf) {
    let total = 0;
    const counts = new Map();
    for (const row of rows) {
      const readings = valuesOf(row);
      if (!readings) continue;
      for (const n of readings) {
        if (!Number.isFinite(n)) continue;
        const [mantissa, exponent = '0'] = String(n).split('e');
        const digits = Math.max(0, (mantissa.split('.')[1] || '').length - Number(exponent));
        counts.set(digits, (counts.get(digits) || 0) + 1);
        total++;
      }
    }
    if (!total) return 'any';
    let precision = -1;
    for (const [digits, count] of counts) {
      if (count * 50 >= total) precision = Math.max(precision, digits);
    }
    if (precision < 0) precision = Math.max(...counts.keys());
    // Ten units of the last significant decimal place. Do not round inputs.
    return precision === 0 ? '10' : precision === 1 ? '1' : '0.' + '0'.repeat(precision - 2) + '1';
  }

  const rangeBoundText = value => String(value ?? '').trim();

  function normalizeRangeBounds(lower, upper, side, cap, commit, floor = null) {
    const bound = value => {
      const text = rangeBoundText(value);
      if (!text) return { text: '', number: null };
      const number = Number(text);
      if (cap != null && number > cap) return { text: String(cap), number: cap };
      if (floor != null && number < floor) return { text: String(floor), number: floor };
      if (Number.isFinite(number)) return { text, number };
      return { text: commit ? '' : text, number: null, invalid: !commit };
    };
    const lo = bound(lower), hi = bound(upper);
    let min = lo.text, max = hi.text, inverted = false;
    if (lo.number != null && hi.number != null && lo.number > hi.number) {
      if (side === 'min' && (commit || hi.number >= 0)) min = max;
      else if (commit) max = min;
      else inverted = true;
    }
    return { min, max, inverted, minInvalid: !!lo.invalid, maxInvalid: !!hi.invalid };
  }

  // The host supplies local readings and text. Cache only within one dataset.
  function rangeControls({ rows, read, messages = () => ({}), floor = null }) {
    let source;
    const steps = new Map();
    function step(key) {
      if (!key) return 'any';
      const current = rows();
      if (current !== source) {
        steps.clear();
        source = current;
      }
      if (!steps.has(key)) steps.set(key, representativeStep(current || [], row => read(row, key)));
      return steps.get(key);
    }
    function configure(input, key, side) {
      const text = messages(key, side);
      input.type = 'number';
      input.inputMode = 'decimal';
      input.step = step(key);
      input.dataset.rangeSide = side;
      if (text.placeholder) input.placeholder = text.placeholder;
      if (text.label) input.setAttribute('aria-label', text.label);
      return input;
    }
    function sync(minEl, maxEl, cap, bounds) {
      const lo = bounds.minInvalid ? '' : rangeBoundText(bounds.min);
      const hi = bounds.maxInvalid ? '' : rangeBoundText(bounds.max);
      const text = messages(null, null);
      if (minEl) {
        if (floor != null) minEl.min = String(floor);
        minEl.max = hi && cap != null ? String(Math.min(Number(hi), cap)) : hi || rangeBoundText(cap);
        minEl.setCustomValidity?.(bounds.minInvalid ? text.invalid || '' : '');
      }
      if (maxEl) {
        maxEl.min = lo || rangeBoundText(floor);
        maxEl.max = rangeBoundText(cap);
        maxEl.setCustomValidity?.(bounds.maxInvalid ? text.invalid || '' :
          bounds.inverted ? (text.inverted?.(lo) || '') : '');
      }
    }
    function apply(minEl, maxEl, lower, upper, side, cap, commit) {
      const lo = rangeBoundText(minEl ? minEl.value : lower);
      const hi = rangeBoundText(maxEl ? maxEl.value : upper);
      const bounds = normalizeRangeBounds(lo, hi, side, cap, commit, floor);
      if (minEl && !bounds.minInvalid && bounds.min !== lo) minEl.value = bounds.min;
      if (maxEl && !bounds.maxInvalid && !bounds.inverted && bounds.max !== hi) maxEl.value = bounds.max;
      sync(minEl, maxEl, cap, bounds);
      return { min: bounds.minInvalid ? '' : bounds.min,
        max: bounds.maxInvalid || bounds.inverted ? '' : bounds.max, inverted: bounds.inverted };
    }
    return { step, configure, sync, apply, clear: () => steps.clear() };
  }

  function monthIndex(now = new Date(), offsetMinutes = 0) {
    const local = new Date(now.getTime() + offsetMinutes * 60000);
    return local.getUTCFullYear() * 12 + local.getUTCMonth();
  }

  function listingMonths(value) {
    const months = [];
    const dates = /(?:^|[^\d])((?:19|20)\d{2})\s*[.\/年-]\s*(0?[1-9]|1[0-2])(?!\d)/g;
    for (const m of String(value ?? '').matchAll(dates)) months.push(Number(m[1]) * 12 + Number(m[2]) - 1);
    return months;
  }

  function inListingWindow(current, months, year, { years = 3, allowMissingYear = false, modelYearLead = 0 } = {}) {
    if (!Number.isSafeInteger(current) || !Number.isSafeInteger(years) || years < 1) return false;
    if (!months.length) {
      if (year == null || year === '') return allowMissingYear;
      // A model-year label may lead the actual launch. An explicit future
      // launch month always wins, irrespective of the local year convention.
      if (!/^\d{4}$/.test(String(year)) || ![0, 1].includes(modelYearLead)) return false;
      const now = Math.floor(current / 12);
      return Number(year) >= now - years + 1 && Number(year) <= now + modelYearLead;
    }
    const first = Math.min(...months);
    return first > current - years * 12 && first <= current;
  }

  // Only a known, positive maximum can exclude an electric variant. The
  // adapters classify the powertrain and parse cycle-specific measurements.
  function belowRangeLimit(ranges, limit, invalid) {
    let best=0;
    for (const value of ranges) {
      const km=Number(value);
      if (Number.isFinite(km) && km!==invalid && km>best) best=km;
    }
    return best>0 && best<=limit;
  }

  // Run the listing gate before batch normalization. Reapply eligibility
  // if joining evidence restored missing powertrain or range information.
  // The original row order also defines tie order throughout the UI.
  function buildInventory(source, current, {
    prepare, months, listed, normalize, exclude, corroborate, index
  }) {
    const scope=[], dates=new Map();
    for (const input of source) {
      const row=prepare ? prepare(input) : input;
      if (row==null) continue;
      const stamps=months?.(row);
      if (!listed(row,current,stamps)) continue;
      scope.push(row);
      if (months && index) dates.set(row,stamps);
    }
    let rows=normalize ? normalize(scope) : scope;
    rows=rows.filter(row=>!exclude(row));
    if (corroborate) {
      corroborate(rows);
      rows=rows.filter(row=>!exclude(row));
    }
    if (!index) return rows;
    return rows.map(row=>index(row,current,dates.get(row) ?? months?.(row)));
  }

  // Count a term once per variant regardless of how many sources supplied
  // it. Never show a partial options list when the configured bound is hit.
  function choiceCounts(rows,read,{accept=()=>true,limit=Infinity}={}) {
    const counts=new Map();
    for (const row of rows) {
      for (const value of new Set(read(row))) {
        if (!accept(value)) continue;
        counts.set(value,(counts.get(value)||0)+1);
        if (counts.size>limit) return new Map();
      }
    }
    return counts;
  }

  function coverageProfile(fields,variants) {
    let reported=0, known=0, sheetOnly=0, majority=0;
    for (const field of fields) {
      if (!field.known) continue;
      reported++;
      known+=field.known;
      sheetOnly+=field.sheetOnly||0;
      if (field.known*2>=variants) majority++;
    }
    return {reported,known,sheetOnly,mean:variants ? known/variants : 0,majority};
  }

  function gridBounds(a, b) {
    return { top: Math.min(a.row, b.row), bottom: Math.max(a.row, b.row),
      left: Math.min(a.col, b.col), right: Math.max(a.col, b.col) };
  }


  // Spreadsheet-friendly export and selection use the same quoting policy.
  function delimitedCell(raw, { separator = ',', alwaysQuote = false, protect = true } = {}) {
    let value = String(raw ?? '');
    if (protect && /^\s*[=+@-]/.test(value)) value = "'" + value;
    return alwaysQuote || value.includes(separator) || /["\r\n]/.test(value)
      ? '"' + value.replace(/"/g, '""') + '"' : value;
  }

  function csvText(rows, columns, read, { title = x => x, newline = '\r\n', ...policy } = {}) {
    const line = field => columns.map(col => delimitedCell(field(col), policy)).join(',');
    const lines = [line(title)];
    for (const row of rows) lines.push(line(col => read(row, col)));
    return '\ufeff' + lines.join(newline);
  }

  function download(doc, name, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = doc.createElement('a');
    try {
      link.href = url;
      link.download = name;
      doc.body.appendChild(link);
      link.click();
    } finally {
      link.remove();
      const revoke = () => URL.revokeObjectURL(url);
      if (typeof setTimeout === 'function') setTimeout(revoke, 5000);
      else revoke();
    }
  }

  function bindGrid(doc, win, body, { read, status, describe, ignore = 'summary,label' }) {
    if (!body || !doc.addEventListener || !win.getSelection) return () => {};
    let anchor, last, box, previousText, notice;
    const locate = node => {
      const cell = node?.closest?.('td');
      if (cell?.parentNode?.parentNode !== body) return null;
      return { row: cell.parentNode.sectionRowIndex, col: cell.cellIndex };
    };
    const same = (a, b) => a && b.row === a.row && b.col === a.col;
    function highlight(on) {
      if (!box) return;
      for (let i = box.top; i <= box.bottom; i++) {
        const cells = body.rows[i]?.cells;
        for (let j = box.left; j <= box.right; j++) cells?.[j]?.classList.toggle('cell-selected', on);
      }
    }
    function finish() {
      anchor = null;
      body.classList.remove('selecting-cells');
    }
    function clear() {
      finish();
      highlight(false);
      if (box && status && status.textContent === notice) status.textContent = previousText;
      box = last = null;
    }
    doc.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      clear();
      if (e.target.closest?.('a,input,select,button,textarea,[contenteditable]') ||
          (ignore && e.target.closest?.(ignore))) return;
      anchor = locate(e.target);
    });
    doc.addEventListener('mousemove', e => {
      if (!anchor) return;
      if (!(e.buttons & 1)) return finish();
      const hit = locate(e.target);
      if (!hit || same(last, hit) || (!box && same(anchor, hit))) return;
      e.preventDefault();
      win.getSelection()?.removeAllRanges();
      body.classList.add('selecting-cells');
      highlight(false);
      last = hit;
      box = gridBounds(anchor, hit);
      highlight(true);
      if (status && describe) {
        if (status.textContent !== notice) previousText = status.textContent;
        notice = describe(box.bottom - box.top + 1, box.right - box.left + 1);
        status.textContent = notice;
      }
    });
    doc.addEventListener('mouseup', finish);
    win.addEventListener('blur', clear);
    doc.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Tab') clear(); });
    doc.addEventListener('copy', e => {
      if (!box || !e.clipboardData || e.defaultPrevented ||
          doc.activeElement?.matches?.('input,textarea,select,[contenteditable]') ||
          !win.getSelection()?.isCollapsed) return;
      const lines = [];
      for (let i = box.top; i <= box.bottom; i++) {
        const fields = [];
        for (let j = box.left; j <= box.right; j++) {
          const cell = body.rows[i]?.cells[j];
          if (!cell) return clear();
          fields.push(delimitedCell(read(cell), { separator: '\t' }));
        }
        lines.push(fields.join('\t'));
      }
      e.clipboardData.setData('text/plain', lines.join('\r\n'));
      e.preventDefault();
    });
    return clear;
  }

  function groupHeaders(doc, columns, pathOf, caption = (cell, value) => { cell.textContent = value; }) {
    const rows = ['table-major-row', 'table-minor-row'].map(name => {
      const row = doc.createElement('tr');
      row.className = name;
      return row;
    });
    const previous = [], cells = [];
    for (const column of columns) {
      const path = pathOf(column);
      let changed = false;
      for (let i = 0; i < rows.length; i++) {
        changed ||= previous[i] !== path[i].id;
        if (changed || !cells[i]) {
          const cell = doc.createElement('th');
          cell.scope = 'colgroup';
          cell.colSpan = 1;
          caption(cell, path[i].label);
          rows[i].appendChild(cell);
          cells[i] = cell;
        } else cells[i].colSpan++;
        previous[i] = path[i].id;
      }
    }
    return rows;
  }

  function columnHeaders(doc,head,columns,{
    path,caption,classes,keyOf=key=>key,widths,sort,filter,markTag='span'
  }) {
    const groups=groupHeaders(doc,columns,path,caption);
    const names=nodeWithClass(doc,'tr','table-column-row');
    const controls=nodeWithClass(doc,'tr','filter-row');
    for (const column of columns) {
      const key=keyOf(column);
      const cls=classes(column) || '';
      const title=nodeWithClass(doc,'th',cls);
      title.scope='col';
      const button=nodeWithClass(doc,'button','sort-button');
      button.type='button';
      button.dataset.column=key;
      const name=nodeWithClass(doc,'span','col-header-text');
      const mark=doc.createElement(markTag);
      sort(column,{title,button,name,mark});
      button.appendChild(name);
      button.appendChild(mark);
      title.appendChild(button);
      names.appendChild(title);
      const editor=nodeWithClass(doc,'th',cls);
      filter(column,editor,cls);
      controls.appendChild(editor);
      if (widths) {
        setCellWidth(title,widths[key]);
        setCellWidth(editor,widths[key]);
      }
    }
    head.setAttribute('data-measured','false');
    if (head.replaceChildren) head.replaceChildren(...groups,names,controls);
    else {
      head.textContent='';
      for (const line of [...groups,names,controls]) head.appendChild(line);
    }
  }

  function applyGridPlan(body,table,plan) {
    body.style?.setProperty?.('--dense-scroll-max',plan.scrollCapPx+'px');
    body.style?.setProperty?.('--dense-scroll-max-mobile',plan.scrollCapMobilePx+'px');
    table.classList?.toggle?.('table-fit-content',Boolean(plan.fitContent));
  }

  function applyHeaderWidths(head,columns,widths,keyOf=key=>key) {
    for (const line of Array.from(head.rows || head.children).slice(-2)) {
      const cells=line.cells || line.children;
      if (cells.length!==columns.length) continue;
      columns.forEach((column,i)=>setCellWidth(cells[i],widths[keyOf(column)]));
    }
  }

  // Preserve the exact header being edited and cancel a superseded draw if
  // replacing a focused input ran a nested render synchronously.
  function renderGrid(doc,els,rows,columns,{
    page,size,all,active,plan,header,remember,keyOf,shouldScroll,cell,
    afterCell,progress,schedule,pause,keepHeader=false
  }) {
    const pager=pageWindow(rows.length,page,size,all);
    const slice=all ? rows : rows.slice(pager.start,pager.end);
    const layout=plan(columns,slice);
    remember?.(pager,slice,layout);
    if (!keepHeader) header(columns,layout);
    if (!active()) return null;
    const {tableHead:head,tableBody:body,carTable:table,emptyState}=els;
    emptyState.hidden=!!rows.length;
    const reason=pause?.(pager);
    if (reason) {
      applyGridPlan(body,table,layout);
      applyHeaderWidths(head,columns,layout.widths,keyOf);
      body.textContent='';
      body.setAttribute('aria-busy','false');
      if (els.tableRenderStatus) els.tableRenderStatus.textContent=reason;
    } else {
      renderRows(doc,body,slice,columns,{
        active,progress,schedule,cell:(row,column)=>cell(row,column,layout),
        layout:{plan:layout,table,head,keyOf,shouldScroll,afterCell}
      });
    }
    return active() ? pager : null;
  }

  function measureHeader(head) {
    const rows = Array.from(head.children);
    const heights = rows.map(row => row.getBoundingClientRect?.().height || 0);
    if (!rows.length || heights.some(h => h <= 0)) return;
    let top = 0;
    rows.forEach((row, i) => {
      for (const cell of Array.from(row.children)) cell.style.top = top + 'px';
      top += heights[i];
    });
    head.setAttribute('data-measured', 'true');
  }

  // Only the last two header rows correspond to individual columns. Leave
  // group spans and live filter inputs in place when applying a new plan.
  function plannedCells(doc, body, columns, cell, {
    plan, table, head, keyOf = column => column, afterCell,
    shouldScroll = (td, key, row, dense) => dense && td.childElementCount >= 3,
  }) {
    applyGridPlan(body,table,plan);
    applyHeaderWidths(head,columns,plan.widths,keyOf);
    return (row, column) => {
      const td = cell(row, column);
      const key = keyOf(column);
      setCellWidth(td, plan.widths[key]);
      const dense = plan.denseColumns.has(key);
      if (dense) td.classList.add?.('col-dense-value');
      if (shouldScroll(td, key, row, dense) && !td.querySelector('.dense-cell-scroll')) {
        const box = doc.createElement('div');
        box.className = 'dense-cell-scroll';
        while (td.firstChild) box.appendChild(td.firstChild);
        td.appendChild(box);
      }
      afterCell?.(td,row,column);
      return td;
    };
  }

  function renderRows(doc, body, rows, columns, { active, cell, progress, schedule, layout }) {
    if (!active()) return;
    if (layout) cell = plannedCells(doc, body, columns, cell, layout);
    body.textContent = '';
    const size = Math.max(1, Math.min(100, Math.floor(1500 / Math.max(columns.length, 1))));
    let offset = 0;
    function batch() {
      if (!active()) return;
      const start = offset;
      const end = Math.min(offset + size, rows.length);
      while (offset < end) {
        const tr = doc.createElement('tr');
        for (const column of columns) tr.appendChild(cell(rows[offset], column));
        if (!active()) return;
        body.appendChild(tr);
        offset++;
      }
      const busy = offset < rows.length;
      body.setAttribute('aria-busy', String(busy));
      if (layout) fitScrollBoxes(body, start);
      progress(offset, rows.length);
      if (busy && active()) schedule(batch);
    }
    batch();
  }

  function pageWindow(total, requested, size, all) {
    if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid page size');
    const count = all ? 1 : Math.max(1, Math.ceil(total / size));
    const page = Number.isSafeInteger(requested) ? Math.min(count, Math.max(1, requested)) : 1;
    const start = (page - 1) * size;
    return { page, count, start, end: all ? total : Math.min(total, start + size) };
  }

  function renderPager(els, { page, count }, all, text) {
    if (els.tablePager) els.tablePager.hidden = count <= 1;
    els.pageInfo.textContent = text;
    if (els.tableDisplayMode) els.tableDisplayMode.value = all ? 'all' : 'paged';
    if (els.applyPageSize) els.applyPageSize.disabled = all;
    els.pageSize.disabled = els.pageJump.disabled = els.goPage.disabled = all;
    els.pageJump.max = String(count);
    els.pageJump.value = String(page);
    els.prevPage.disabled = page <= 1;
    els.nextPage.disabled = page >= count;
  }

  function bindPager(els, { current, go, resize, display, draft }) {
    const submit = (input, button, commit) => {
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        commit();
      });
      button?.addEventListener('click', commit);
    };
    const changeSize = () => {
      const size = Number(els.pageSize.value);
      draft?.(null);
      if (Number.isSafeInteger(size) && size >= 1) resize(size);
      else els.pageSize.value = String(current().size);
    };
    els.pageSize.addEventListener('input', () => {
      const raw = String(els.pageSize.value ?? '');
      draft?.(raw === String(current().size) ? null : raw);
    });
    els.pageSize.addEventListener('change', changeSize);
    submit(els.pageSize, els.applyPageSize, changeSize);
    els.tableDisplayMode?.addEventListener('change', e => display(e.target.value === 'all'));
    els.prevPage.addEventListener('click', () => go(Math.max(1, current().page - 1)));
    els.nextPage.addEventListener('click', () => go(current().page + 1));
    submit(els.pageJump, els.goPage, () => {
      const raw = String(els.pageJump.value ?? '').trim();
      const page = Number(raw);
      if (!raw || !Number.isSafeInteger(page)) els.pageJump.value = String(current().page);
      else go(Math.max(1, Math.min(Number(els.pageJump.max) || 1, page)));
    });
  }

  function bindSearch(input, apply) {
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', e => {
      composing = false;
      apply(e.target.value);
    });
    input.addEventListener('input', e => {
      if (!composing && !e.isComposing) apply(e.target.value);
    });
  }

  function renderSidebar(els, collapsed, caption) {
    if (els.sidePanel) els.sidePanel.hidden = collapsed;
    if (els.workspace) {
      const classes = els.workspace.className.split(/\s+/).filter(c => c && c !== 'side-panel-collapsed');
      if (collapsed) classes.push('side-panel-collapsed');
      els.workspace.className = classes.join(' ');
    }
    if (els.toggleSidePanel) {
      els.toggleSidePanel.setAttribute('aria-expanded', String(!collapsed));
      caption(els.toggleSidePanel, collapsed);
    }
  }

  function renderView(els, table, { heroInTable = true } = {}) {
    if (els.filterCenter) els.filterCenter.hidden = false;
    els.tableRegion.hidden = !table;
    for (const name of ['cardList', 'cardToolbar', 'centerActions', 'mobileFilterActions']) {
      if (els[name]) els[name].hidden = table;
    }
    if (els.centerHero) els.centerHero.hidden = table && !heroInTable;
    if (els.workspace) {
      const classes = els.workspace.className.split(/\s+/).filter(c => c && c !== 'mode-table' && c !== 'mode-center');
      classes.push(table ? 'mode-table' : 'mode-center');
      els.workspace.className = classes.join(' ');
    }
    for (const [button, on] of [[els.centerMode, !table], [els.tableMode, table]]) {
      button.className = on ? 'segment active' : 'segment';
      button.setAttribute('aria-pressed', String(on));
    }
  }

  const panelBindings = new WeakMap();
  function bindPanel(button, body, caption) {
    if (!button || !body) return;
    const paint = () => {
      button.setAttribute('aria-expanded', String(!body.hidden));
      caption(button, body.hidden);
    };
    if (!panelBindings.has(button)) button.addEventListener('click', () => panelBindings.get(button)());
    panelBindings.set(button, () => { body.hidden = !body.hidden; paint(); });
    paint();
  }

  function columnTree(doc, target, groups, { title, subtitle, populate, expanded }) {
    const scroll = target.scrollTop;
    target.textContent = '';
    let section, previous;
    for (const group of groups) {
      if (!group.columns.length) continue;
      if (!section || previous !== group.major) {
        section = doc.createElement('section');
        section.className = 'column-major-group';
        const heading = doc.createElement('h3');
        title(heading, group);
        section.appendChild(heading);
        target.appendChild(section);
        previous = group.major;
      }
      const minor = doc.createElement('details');
      minor.className = 'column-minor-group';
      minor.dataset.group = group.minor;
      minor.open = expanded ? !!expanded(group) : true;
      const summary = doc.createElement('summary');
      subtitle(summary, group, group.columns.length);
      minor.appendChild(summary);
      populate(minor, group);
      section.appendChild(minor);
    }
    target.scrollTop = scroll;
  }

  function renderHistory(doc, list, items, { empty, name, decorate }) {
    list.textContent = '';
    if (!items.length) return empty(list);
    items.forEach((item, index) => {
      const row = doc.createElement('div');
      row.className = 'history-item';
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = name(item);
      row.appendChild(button);
      decorate(row, button, item, index);
      list.appendChild(row);
    });
  }

  // Field names and priority parsing remain local. The editing state and
  // action rules are identical for both simple and grouped option lists.
  function renderSortEditor(doc, els, levels, options) {
    const { labels, fields, read, write, changed, next } = options;
    const container = els.customSortLevels;
    if (!container) return;
    function node(tag, value) {
      const el = doc.createElement(tag);
      if (value !== undefined) el.textContent = value;
      return el;
    }
    container.textContent = '';
    const candidate = next();
    els.addSortLevel.disabled = !candidate;
    els.addSortLevel.onclick = () => {
      if (!candidate) return;
      levels.push(candidate);
      changed(true);
    };
    els.clearSortLevels.onclick = () => {
      levels.length = 0;
      changed(true, true);
    };
    levels.forEach((level, index) => {
      const row = node('div');
      row.className = 'sort-level';
      row.dataset.index = String(index);
      function control(role, field, value, edit) {
        const label = node('label', labels[role]);
        field.dataset.role = role;
        field.value = value;
        field.setAttribute('aria-label', labels[role]);
        field.addEventListener(role === 'customOrder' ? 'input' : 'change', () => {
          edit(field.value);
          changed(role === 'field');
        });
        label.appendChild(field);
        row.appendChild(label);
      }
      const select = node('select');
      fields(select, level);
      control('field', select, level.field, value => {
        level.field = value;
        if (options.resetPriority) write(level, '');
      });
      const direction = node('select');
      for (const dir of ['asc', 'desc']) {
        const option = node('option', labels[dir]);
        option.value = dir;
        direction.appendChild(option);
      }
      control('dir', direction, level.dir || 'asc', value => { level.dir = value; });
      const priority = node('textarea');
      priority.placeholder = labels.placeholder;
      priority.rows = 1;
      control('customOrder', priority, read(level), value => write(level, value));
      for (const [role, delta] of [['up', -1], ['down', 1], ['remove', 0]]) {
        const button = node('button', labels[role]);
        button.type = 'button';
        button.className = 'text-button';
        button.dataset.role = role;
        const destination = index + delta;
        button.disabled = destination < 0 || destination >= levels.length;
        button.addEventListener('click', () => {
          if (button.disabled || levels[index] !== level) return;
          levels.splice(index, 1);
          if (delta) levels.splice(destination, 0, level);
          changed(true);
        });
        row.appendChild(button);
      }
      container.appendChild(row);
    });
  }

  function placePopup(win, panel, anchor, close) {
    if (!anchor?.getBoundingClientRect) return;
    const rect = anchor.getBoundingClientRect();
    if (!anchor.isConnected || !rect.width || rect.bottom < 0 || rect.top > win.innerHeight) {
      close();
      return;
    }
    const below = win.innerHeight - rect.bottom;
    const above = below < 260 && rect.top > below;
    panel.style.left = Math.max(8, Math.min(rect.left, win.innerWidth - panel.offsetWidth - 8)) + 'px';
    panel.style.maxHeight = Math.max(100, Math.min(320, (above ? rect.top : below) - 12)) + 'px';
    panel.style.top = above ? 'auto' : rect.bottom + 4 + 'px';
    panel.style.bottom = above ? (win.innerHeight - rect.top + 4) + 'px' : 'auto';
  }

  function activateFilterTab(container, id, focusPane = false) {
    const tabs = Array.from(container.querySelectorAll('.major-category-button'));
    if (!tabs.some(tab => tab.dataset.categoryId === id)) return false;
    for (const tab of tabs) {
      const selected = tab.dataset.categoryId === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.className = 'major-category-button' + (selected ? ' active' : '');
    }
    for (const panel of container.querySelectorAll('.mobile-category-panel')) {
      panel.hidden = panel.dataset.categoryId !== id;
      if (!panel.hidden && focusPane) panel.focus?.({ preventScroll: true });
    }
    const pane = container.querySelectorAll('.minor-content-pane')[0];
    if (pane) pane.scrollTop = 0;
    return true;
  }

  function bindFilterTabs(container, activate) {
    container.addEventListener('click', event => {
      const tab = event.target.closest('.major-category-button');
      if (tab) activate(tab.dataset.categoryId, false);
    });
    container.addEventListener('keydown', event => {
      const tab = event.target.closest('.major-category-button');
      if (!tab) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate(tab.dataset.categoryId, true);
      } else if (['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
        const tabs = Array.from(container.querySelectorAll('.major-category-button'));
        const i = tabs.indexOf(tab);
        if (i < 0) return;
        event.preventDefault();
        const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 :
          (i + (event.key === 'ArrowUp' ? -1 : 1) + tabs.length) % tabs.length];
        activate(next.dataset.categoryId, false);
        next.focus?.({ preventScroll: true });
        next.scrollIntoView?.({ block: 'nearest' });
      }
    });
  }

  function updateFilterBadges(container, selected) {
    for (const badge of container.querySelectorAll('.major-category-badge')) {
      const count = badge.keys.filter(selected).length;
      badge.textContent = String(count);
      badge.hidden = !count;
    }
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

  // A common-filter reset keeps pinned rules. A full reset starts at the
  // published inventory, including unknown sale status. Keep the distinction
  // in saved searches. Older searches still use the market's preset limits.
  function clearCatalogueFilters(state, emptyFields) {
    Object.assign(state, emptyFields);
    if (state.saleScope !== null) {
      state.saleScope = 'all';
      state.usePresetLimits = false;
    }
  }

  // Use the same decisions for the result and the scope breakdown. Count
  // each rejection only once, in display order, even for overlapping rules.
  function scopeInventory(rows, state, onSale, limits = []) {
    const active = state.usePresetLimits === false ? [] : limits.slice();
    if (state.saleScope === 'onSale') active.unshift(['onSale', onSale]);
    const steps = [];
    let remaining = rows;
    for (const [key, accepts] of active) {
      const before = remaining.length;
      remaining = remaining.filter(accepts);
      steps.push({key, removed: before - remaining.length, count: remaining.length});
    }
    return {rows:remaining, steps};
  }

  function sourceCoverage(rows, sources, read, verified=(_,seen)=>seen.size) {
    const perSource=Object.fromEntries(sources.map(id=>[id,0]));
    let twoSource=0, threeSource=0;
    for (const row of rows) {
      const seen=new Set(read(row));
      const count=verified(row,seen);
      if (count===2) twoSource++;
      if (count>=3) threeSource++;
      for (const source of seen) {
        if (Object.hasOwn(perSource,source)) perSource[source]++;
      }
    }
    return {perSource,twoSource,threeSource};
  }

  // Stable cross-market identifiers. Only compare coverage, never infer that
  // local feature definitions or test procedures are interchangeable.
  const vehicleFields = Object.freeze({
    length_mm:'mm', width_mm:'mm', height_mm:'mm', wheelbase_mm:'mm',
    seats:'count', doors:'count', kerb_kg:'kg', accel_s:'s', top_kmh:'km/h',
    drag_cd:'1', turn_radius_m:'m', boot_l:'L',
    city_noa:null, phone_key:null, sentry:null
  });

  // A market supplies the final filter values and the supporting reports
  // separately. A report can be withheld, stale or reference-only. It must
  // never promote a missing filter value, even if several sources agree.
  function evidenceCatalogue({market, fields, identify, read, reports, localFields, unit}) {
    const shared = Object.keys(vehicleFields);
    for (const key of shared) {
      if (!Object.hasOwn(fields,key) || !fields[key]) throw Error('Missing market field ' + key);
    }
    // A market can change the field list when loading a new catalogue. Local
    // names never shadow a portable ID, even for a field named "constructor".
    function definitions() {
      const names = new Set(shared.map(key=>fields[key]));
      const all = new Map(shared.map(key=>[key,fields[key]]));
      if (localFields) for (const field of localFields()) {
        if (typeof field !== 'string' || !field.trim()) throw Error('Invalid market field');
        if (!names.has(field)) all.set('local:'+field, field);
      }
      return all;
    }
    function selection(key) {
      if (key == null || key==='') return shared.map(id=>[id,fields[id]]);
      const all=definitions();
      if (!all.has(key)) throw Error('Unknown evidence field');
      return [[key,all.get(key)]];
    }
    function cell(row,key,field) {
      const {values, conflict=false, pending=false, applicable=true} = read(row,field,key);
      const local=!Object.hasOwn(vehicleFields,key);
      if (!Array.isArray(values) || values.some(v=>!local && vehicleFields[key]!==null
        ? !Number.isFinite(v) : !(typeof v==='boolean' || (typeof v==='string' && v.trim()) ||
          (local && Number.isFinite(v))))) {
        throw Error('Invalid observations for ' + key);
      }
      const observed = applicable && values.length>0;
      return {observed, values:applicable ? values : [],
        status:!applicable ? 'inapplicable' : conflict ? 'conflict' : pending ? 'pending' :
          observed ? 'reported' : 'unknown'};
    }
    function coverage(rows,selected) {
      const requested=new Map(selection(selected));
      return fieldCoverage(rows,requested.keys(),{
        classify(row,key) {
          const record=cell(row,key,requested.get(key));
          return {observed:record.observed,flags:[record.status]};
        }
      }).map(stat=>{
        const total=stat.total-(stat.counts.inapplicable||0);
        const missing=total-stat.observed;
        return {...stat,total,missing,missingRate:total ? missing/total : null};
      });
    }
    function snapshot(rows,selected) {
      const requested=selection(selected);
      const variants=Array.from(rows,row=>{
        const cells=Object.create(null);
        for (const [key,field] of requested) {
          const evidence=Array.from(reports(row,field,key),item=>({
            source:item.source, sourceId:item.sourceId ?? null,
            date:item.date ?? null, reference:item.reference ?? null,
            scope:item.scope ?? null, value:item.value, status:item.status ?? null,
          }));
          cells[key]={...cell(row,key,field),evidence};
        }
        return {identity:identify(row),cells};
      });
      const units=Object.fromEntries(requested.map(([key,field])=>
        [key,Object.hasOwn(vehicleFields,key) ? vehicleFields[key] : unit?.(field) ?? null]));
      return {schema:1,market,units,fields:Object.fromEntries(requested),variants};
    }
    return {coverage,snapshot,definitions};
  }

  // Expensive evidence extraction is opt-in. A refresh invalidates both
  // counts and the download, including when the selected market view changes.
  function evidencePanel(doc, catalogue, {labels, caption, fileName}) {
    const panel=doc.getElementById('catalogueEvidence');
    if (!panel || !panel.replaceChildren) return () => {};
    const summary=doc.createElement('summary');
    const scroll=nodeWithClass(doc,'div','evidence-scroll');
    const button=doc.createElement('button');
    button.type='button';
    button.className='text-button';
    const controls=nodeWithClass(doc,'div','evidence-options');
    const search=doc.createElement('input'), pick=doc.createElement('select');
    search.type='search';
    controls.append(search,pick);
    panel.replaceChildren(summary,controls,scroll,button);
    let rows=null, lastLabels=null, choices=null;
    function options() {
      const term=search.value.trim().toLowerCase();
      const wanted=pick.value;
      const option=(value,title)=>{
        const node=doc.createElement('option');
        node.value=value;
        node.textContent=title;
        return node;
      };
      const entries=term ? [] : [option('',lastLabels.group)];
      for (const [key,title] of choices) {
        if (term && !title.toLowerCase().includes(term) && !key.toLowerCase().includes(term)) continue;
        entries.push(option(key,title));
      }
      button.disabled=pick.disabled=!entries.length;
      if (!entries.length) entries.push(option('',lastLabels.none));
      pick.replaceChildren(...entries);
      pick.value=entries.some(entry=>entry.value===wanted) ? wanted : entries[0].value;
    }
    function draw() {
      if (!panel.open || !rows) return;
      if (!choices) {
        choices=new Map(Array.from(catalogue.definitions(),([key,field])=>[key,caption(key,field)]));
        controls.hidden=!lastLabels.group;
        if (!controls.hidden) {
          search.placeholder=lastLabels.search;
          search.setAttribute('aria-label',lastLabels.search);
          pick.setAttribute('aria-label',lastLabels.select);
          options();
        }
      }
      if (pick.disabled) { scroll.replaceChildren(); return; }
      const table=doc.createElement('table');
      const rowOf=(values,heading)=>{
        const tr=doc.createElement('tr');
        for (const value of values) {
          const c=doc.createElement(heading?'th':'td');
          c.textContent=String(value);
          tr.appendChild(c);
        }
        table.appendChild(tr);
      };
      rowOf(lastLabels.headings,true);
      for (const stat of catalogue.coverage(rows,pick.value)) {
        rowOf([choices.get(stat.field),stat.observed,stat.missing,stat.counts.conflict||0,
          stat.counts.pending||0,stat.total ? (100*stat.observed/stat.total).toFixed(1)+'%' : '—']);
      }
      scroll.replaceChildren(table);
    }
    panel.addEventListener('toggle',draw);
    search.addEventListener('input',()=>{
      if (!choices || !rows) return;
      options();
      draw();
    });
    pick.addEventListener('change',draw);
    button.addEventListener('click',()=>{
      if (rows && !pick.disabled) download(doc,fileName,'application/json',JSON.stringify(catalogue.snapshot(rows,pick.value)));
    });
    return items=>{
      panel.hidden=items==null;
      choices=null;
      rows=items;
      if (!rows) { scroll.replaceChildren(); return; }
      lastLabels=labels();
      summary.textContent=lastLabels.title;
      button.textContent=lastLabels.download;
      draw();
    };
  }

  // classify(row, field) returns {observed, flags} or an empty result for a
  // gap. Each flag in the list counts once per row, even for reference-only
  // evidence. Local applicability determines each field's denominator.
  function fieldCoverage(rows, fields, { classify, applicable = () => true }) {
    const stats = Array.from(fields, field => ({
      field, total: 0, observed: 0, counts: Object.create(null),
    }));
    for (const row of rows) {
      for (const stat of stats) {
        if (!applicable(row, stat.field)) continue;
        stat.total++;
        const cell = classify(row, stat.field);
        if (cell?.observed) stat.observed++;
        if (cell?.flags) {
          for (const flag of new Set(cell.flags)) {
            stat.counts[flag] = (stat.counts[flag] ?? 0) + 1;
          }
        }
      }
    }
    for (const stat of stats) {
      stat.missing = stat.total - stat.observed;
      stat.missingRate = stat.total ? stat.missing / stat.total : null;
    }
    return stats;
  }

  // Call once per independently ranked group. Keep its leading entries and
  // advance the remaining slots by a full window, wrapping within the tail.
  function rankedWindow(ranked, { limit, fixed = 0, cycle = 0 }) {
    if (![limit, fixed, cycle].every(n => Number.isSafeInteger(n) && n >= 0) || fixed > limit) {
      throw new RangeError('Invalid ranked window');
    }
    if (ranked.length <= limit || fixed === limit) return ranked.slice(0, limit);
    const result = ranked.slice(0, fixed);
    const tail = ranked.length - fixed;
    const width = limit - fixed;
    const start = Number(BigInt(cycle) * BigInt(width) % BigInt(tail));
    for (let i = 0; i < width; i++) result.push(ranked[fixed + (start + i) % tail]);
    return result;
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

  // classify(part, report) supplies {name, key?, grade?}. Skip null parts.
  // A denial or invalid grade vetoes the projection. Preserve the first
  // spelling and keep ungraded evidence separate from explicit assignments.
  function gradedMembers(reports, { split = report => [report], classify, compare }) {
    const groups = new Map();
    for (const report of reports) {
      for (const part of split(report)) {
        const term = classify(part, report);
        if (term == null) continue;
        const { name, key = name, grade = null } = term;
        if (typeof name !== 'string' || !name.trim() || !validReadingKey(key) ||
            (grade !== null && grade !== 'standard' && grade !== 'optional')) return null;
        if (!groups.has(key)) groups.set(key, {key, name, evidence: new Map()});
        const {evidence} = groups.get(key);
        if (!evidence.has(grade)) evidence.set(grade, new Set());
        evidence.get(grade).add(report);
      }
    }
    if (!groups.size) return null;
    const members = [];
    let conflict = false;
    for (const grade of ['standard', 'optional', null]) {
      for (const group of groups.values()) {
        const {evidence} = group;
        if (!evidence.has(grade) || (grade === null && evidence.size > 1)) continue;
        const disputed = evidence.has('standard') && evidence.has('optional');
        if (disputed) conflict = true;
        members.push({...group, grade, disputed});
      }
    }
    if (compare) members.sort(compare);
    return {members, conflict};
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

  // Keep one instance per choice group. A temporary restriction hides picks
  // until the next edit. Restoring a snapshot always discards hidden picks.
  function choiceControls(values, { allowed = () => true, title } = {}) {
    const known = new Set(values);
    let restricted = false;
    let picks = new Set();
    const enabled = value => known.has(value) && (!restricted || Boolean(allowed(value)));
    const selected = () => Array.from(picks).filter(enabled);

    function reset(saved = [], active = false, normalize = value => value) {
      restricted = Boolean(active);
      picks = new Set(Array.isArray(saved) ? saved.map(value => normalize(value)).filter(enabled) : []);
      return selected();
    }
    function restrict(active) {
      restricted = Boolean(active);
      return selected();
    }
    function change(value, checked) {
      if (enabled(value) && Boolean(checked) !== picks.has(value)) {
        if (restricted) picks = new Set(selected());
        if (checked) picks.add(value);
        else picks.delete(value);
      }
      return selected();
    }
    function sync(input, label, value) {
      input.type = 'checkbox';
      input.disabled = !enabled(value);
      input.checked = !input.disabled && picks.has(value);
      if (title && label) label.title = title(value, input.disabled) ?? '';
    }
    return { reset, restrict, change, selected, enabled, sync };
  }

  // Shared plug-in exclusion and energy choice policy across markets.
  // Mild hybrids (48V / MHEV) fold into the hybrid choice via aliases/fold;
  // no catch-all "other" option is offered. When plug-in exclusion is active,
  // non-plug choices are disabled and hidden from active selections until edited.
  function energyControls({
    values = ['bev', 'erev', 'phev', 'hev', 'ice'],
    plugIn = ['bev', 'erev', 'phev'],
    aliases = {},
    legacy = {},
    fold,
    title,
  } = {}) {
    if (!Array.isArray(values) || !values.length ||
        values.some(v => typeof v !== 'string' || !v.trim())) {
      throw new TypeError('Expected a non-empty list of energy choices');
    }
    const ordered = Object.freeze([...values]);
    const known = new Set(ordered);
    if (known.size !== ordered.length) throw new TypeError('Duplicate energy choice');
    if (!Array.isArray(plugIn) || !plugIn.length ||
        plugIn.some(v => typeof v !== 'string' || !known.has(v))) {
      throw new TypeError('Plug-in choices must be a non-empty subset of energy choices');
    }
    const plugList = Object.freeze(Array.from(new Set(plugIn)));
    const plugSet = new Set(plugList);
    for (const [name, map] of [['aliases', aliases], ['legacy', legacy]]) {
      if (!map || typeof map !== 'object' || Array.isArray(map)) {
        throw new TypeError(`Expected an object map for ${name}`);
      }
      for (const target of Object.values(map)) {
        if (typeof target !== 'string' || !known.has(target)) {
          throw new TypeError(`Unknown ${name} target energy choice`);
        }
      }
    }
    if (fold !== undefined && typeof fold !== 'function') {
      throw new TypeError('Expected fold to be a function');
    }
    function normalizeObservation(raw) {
      const folded = fold ? fold(raw) : raw;
      return typeof folded === 'string' && Object.hasOwn(aliases, folded)
        ? aliases[folded] : folded;
    }
    function normalizeSaved(raw) {
      const base = normalizeObservation(raw);
      return typeof base === 'string' && Object.hasOwn(legacy, base)
        ? legacy[base] : base;
    }
    const controls = choiceControls(ordered, {
      allowed: value => plugSet.has(value),
      title,
    });
    let activeRestriction = false;
    function isPlugIn(raw) {
      return plugSet.has(normalizeObservation(raw));
    }
    function matchesPlugIn(readings) {
      return Array.isArray(readings) && readings.length > 0 && readings.every(isPlugIn);
    }
    function matchesChoices(choices, readings) {
      if (!Array.isArray(choices) || !Array.isArray(readings)) return false;
      return matchesAllChoices(choices, readings.map(normalizeObservation));
    }
    function reset(saved = [], excludeNonPlug = false, normalize) {
      activeRestriction = Boolean(excludeNonPlug);
      return controls.reset(saved, activeRestriction, value => {
        const mapped = normalizeSaved(value);
        return normalize ? normalize(mapped) : mapped;
      });
    }
    function restrict(excludeNonPlug) {
      activeRestriction = Boolean(excludeNonPlug);
      return controls.restrict(activeRestriction);
    }
    function change(value, checked) {
      return controls.change(normalizeObservation(value), checked);
    }
    function enabled(value) {
      return controls.enabled(normalizeObservation(value));
    }
    function sync(input, label, value) {
      controls.sync(input, label, normalizeObservation(value));
    }
    function syncAll(entries) {
      for (const [input, label, value] of entries) sync(input, label, value);
    }
    return {
      values: ordered,
      plugIn: plugList,
      fold: normalizeObservation,
      isPlugIn,
      matchesPlugIn,
      matchesChoices,
      reset,
      restrict,
      change,
      selected: controls.selected,
      enabled,
      restricted: () => activeRestriction,
      sync,
      syncAll,
    };
  }

  // Extra pins are already local field IDs. Shared roles map through localKey.
  // exclude_non_plug is shared across markets; legacy adapters whose localKey
  // omits it (returning undefined) stay compatible until upgraded, and legacy
  // callers still passing it in extraPinned are accepted without duplication.
  function filterLayout(brandExclusion, localKey = id => id, { extraPinned = [] } = {}) {
    if (!Array.isArray(extraPinned)) throw new TypeError('Expected a list of pinned filters');
    const order = ['remote_start', brandExclusion, 'bluetooth_key', 'auto_headlight',
      'tire_pressure_display', 'bev_heat_pump', 'rain_sensor_wiper'].map(localKey);
    const nonPlug = localKey('exclude_non_plug');
    if (nonPlug !== undefined) order.push(nonPlug);
    const extraSeen = new Set();
    for (const id of extraPinned) {
      if (typeof id !== 'string' || !id.trim() || extraSeen.has(id)) {
        throw new TypeError('Missing or duplicate core filter');
      }
      extraSeen.add(id);
      if (nonPlug !== undefined && id === nonPlug) continue;
      order.push(id);
    }
    const pinned = new Set(order);
    if (pinned.size !== order.length || order.some(id => typeof id !== 'string' || !id.trim())) {
      throw new TypeError('Missing or duplicate core filter');
    }
    function resetCommon(current, defaults = {}, keep = () => true) {
      // An unchecked core option stays unchecked, even if enabled by default.
      return Object.fromEntries([
        ...Object.entries(defaults).filter(([key]) => !pinned.has(key)),
        ...Object.entries(current).filter(([key, rule]) => pinned.has(key) && keep(rule, key))
      ]);
    }
    function commonGroups(categories, ids) {
      const available = new Set(ids);
      const used = new Set();
      return categories.map(group => ({...group, sections: (group.sections || []).map(section => ({
        ...section, conditionIds: (section.conditionIds || []).filter(id => {
          if (!available.has(id) || pinned.has(id) || used.has(id)) return false;
          used.add(id);
          return true;
        })
      })).filter(s => s.conditionIds.length)})).filter(group => group.sections.length);
    }
    return { order: Object.freeze(order), isCore: id => pinned.has(id), resetCommon, commonGroups };
  }

  // Section controls remain owned by the caller, including range units,
  // localized labels, option policies and existing input listeners.
  function renderFilterGroups(doc, target, categories, {
    makeItem, mobile = false, active = '', count = () => 0,
    caption = (el, group) => { el.textContent = group.label; },
    railLabel = '', paneLabel = '', onTab
  }) {
    const add = (parent, tag, css) => {
      const node = doc.createElement(tag);
      node.className = css;
      parent.appendChild(node);
      return node;
    };
    target.textContent = '';
    if (!categories.length) return '';
    if (!categories.some(group => group.id === active)) active = categories[0].id;
    let rail, pane = target;
    if (mobile) {
      const layout = add(target, 'div', 'mobile-filter-layout');
      rail = add(layout, 'nav', 'major-category-rail');
      rail.setAttribute('role', 'tablist');
      rail.setAttribute('aria-orientation', 'vertical');
      rail.setAttribute('aria-label', railLabel);
      pane = add(layout, 'div', 'minor-content-pane');
      pane.setAttribute('aria-label', paneLabel);
    }
    for (const group of categories) {
      const panel = add(pane, 'section', mobile ? 'mobile-category-panel' : 'condition-major-group');
      if (mobile) {
        const selected = active === group.id;
        const tab = add(rail, 'button', 'major-category-button' + (selected ? ' active' : ''));
        tab.type = 'button';
        tab.id = 'mobile-category-tab-' + group.id;
        tab.dataset.categoryId = panel.dataset.categoryId = group.id;
        panel.id = 'mobile-category-pane-' + group.id;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        tab.setAttribute('aria-selected', String(selected));
        panel.setAttribute('tabindex', '-1');
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.hidden = !selected;
        caption(add(tab, 'span', 'major-category-label'), group);
        const badge = add(tab, 'span', 'major-category-badge');
        const n = count(group);
        badge.textContent = String(n);
        badge.hidden = !n;
        badge.keys = group.sections.flatMap(section => section.conditionIds);
        if (onTab) tab.addEventListener('click', () => onTab(group.id, panel));
      }
      caption(add(panel, 'h3', mobile ? 'mobile-category-title' : ''), group);
      for (const section of group.sections) {
        const box = add(panel, mobile ? 'section' : 'div', mobile ? 'mobile-minor-section' : 'condition-minor-group');
        const heading = add(box, 'h4', mobile ? 'mobile-minor-title' : '');
        caption(heading, section);
        if (mobile) {
          heading.id = 'mobile-minor-title-' + group.id + '-' + section.id;
          box.setAttribute('aria-labelledby', heading.id);
        }
        const list = mobile ? add(box, 'div', 'mobile-option-grid') : box;
        for (const id of section.conditionIds) {
          const item = makeItem(id);
          if (item) list.appendChild(item);
        }
      }
    }
    return active;
  }

  // One opt-in, offline visual layer. Base styles and market-only panels
  // still work if the host is a static renderer without a browser head.
  // Runtime template. Only static, trusted elements are created here. A
  // site keeps the localized copy and mounts optional panels around slots.
  function catalogueShell(doc, {label, search, modeLabel, reset, cards, empty, layout={}}) {
    function element(tag,id,cls) {
      const node=doc.createElement(tag);
      if (id) node.id=id;
      if (cls) node.className=cls;
      return node;
    }
    function button(id,cls='text-button') {
      const node=element('button',id,cls);
      node.type='button';
      label(node,id);
      return node;
    }
    function install(id,build) {
      const slot=doc.querySelector?.('template#'+id);
      if (slot) slot.replaceWith(...build(slot.content));
    }
    function caption(tag,key,id,cls) {
      const node=element(tag,id,cls);
      label(node,key);
      return node;
    }
    // Market fragments are authored in the host HTML. Only move DOM nodes,
    // never interpret a label or an observation as markup.
    function project(target,slots,name) {
      const fragment=slots.querySelector('template[data-part="'+name+'"]');
      if (fragment) target.appendChild(fragment.content);
    }
    install('catalogueConditions',slots=>['core','common'].map(kind=>{
      const main=kind==='core';
      const section=element('section',kind+'ConditionSection');
      const heading=element('div',null,'center-section-header');
      const title=caption('h3',kind+'Heading',kind+'Heading');
      const note=element('small',kind+'Note');
      if (layout.note) note.textContent=layout.note;
      heading.append(title,note);
      const actions=element('div',null,'center-section-actions');
      if (main) project(actions,slots,'coreActions');
      else {
        const clear=button('clearCoreFilters'), restore=button('restoreCoreDefaults');
        if (layout.clearHint) clear.title=layout.clearHint;
        if (layout.restoreHint) restore.title=layout.restoreHint;
        actions.append(clear,restore);
      }
      if (actions.childElementCount) heading.appendChild(actions);
      section.append(heading,element('div',main?'coreConditionList':'centerConditionList','center-condition-list'));
      return section;
    }));
    install('catalogueSelected',()=>{
      const bar=element('div',null,'selected-tags-bar');
      const tags=element('div','selectedTags','selected-tags');
      if (layout.active) tags.setAttribute('aria-label',layout.active);
      const refresh=button('applyFilterRefresh','text-button apply-refresh-btn');
      if (layout.refreshHint) refresh.title=layout.refreshHint;
      bar.append(tags,refresh);
      return [bar];
    });
    install('cataloguePaging',slots=>{
      const panel=element('div',null,'quick-filters');
      const view=element('label'), size=element('label');
      const display=element('select','tableDisplayMode');
      project(display,slots,'displayOptions');
      view.append(caption('span','displayLabel','displayLabel'),display);
      const input=element('input','pageSize');
      input.type='number';
      input.min='1';
      input.step='1';
      input.value='100';
      input.setAttribute('list','pageSizeOptions');
      const sizes=element('datalist','pageSizeOptions');
      for (const count of layout.pageSizes || [20,50,100,200,500]) {
        const option=element('option');
        option.value=String(count);
        sizes.appendChild(option);
      }
      size.append(caption('span','rowsPerPage'),input);
      const status=element('span','tableRenderStatus');
      status.setAttribute('role','status');
      status.setAttribute('aria-live','polite');
      panel.append(view,size,sizes,button('applyPageSize'),status);
      project(panel,slots,'quickActions');
      return [panel];
    });
    install('catalogueSidebar',slots=>{
      function section(key,id,bodyId,toggleId,buttons=[]) {
        const region=element('section',id), heading=element('div',null,'panel-title-row');
        const toggle=element('button',toggleId,'link-button panel-toggle');
        toggle.type='button';
        toggle.setAttribute('aria-controls',bodyId);
        toggle.setAttribute('aria-expanded','true');
        if (layout.collapse) toggle.textContent=layout.collapse;
        heading.appendChild(caption('h2',key));
        if (buttons.length) {
          const controls=element('div');
          controls.append(...buttons,toggle);
          heading.appendChild(controls);
        } else heading.appendChild(toggle);
        const body=element('div',bodyId);
        region.append(heading,body);
        return {region,body};
      }
      const fields=section('fieldHeading','fieldFilterSection','fieldFilterBody','toggleFieldFilterPanel');
      const editor=element('div',null,'field-filter');
      const operator=element('select','fieldOperator');
      if (layout.operator) operator.setAttribute('aria-label',layout.operator);
      project(operator,slots,'operators');
      editor.append(element('select','fieldSelect'),operator);
      project(editor,slots,'fieldInputs');
      const apply=element('div',null,'field-actions');
      const clear=button('clearFieldFilters','link-button');
      clear.hidden=!!layout.hideClear;
      apply.append(button('applyFieldFilter',''),button('applyObservedFieldFilter',''),clear);
      editor.appendChild(apply);
      project(fields.body,slots,'beforeFields');
      fields.body.append(editor,element('div','activeFilters','active-filters'));
      const history=section('historyHeading','historySection','historyBody','toggleHistoryPanel');
      const sync=element('label',null,'history-sync');
      const code=element('input','historySyncId');
      code.type='text';
      code.autocomplete='off';
      sync.append(caption('span','historyCode'),code);
      project(history.body,slots,'beforeCode');
      history.body.appendChild(sync);
      project(history.body,slots,'afterCode');
      const actions=element('div',null,'history-actions');
      actions.append(button('copySyncId','link-button'),button('loadHistory','link-button'));
      project(actions,slots,'historyActions');
      const status=element('p','historyStatus','history-status');
      status.setAttribute('role','status');
      if (layout.waiting) status.textContent=layout.waiting;
      history.body.append(actions,status);
      project(history.body,slots,'historyFiles');
      history.body.appendChild(element('div','historyList','history-list'));
      const columns=section('columnsHeading',null,'columnPanelBody','toggleColumnPanel',
        [button('showCoreColumns','link-button'),button('showAllColumns','link-button')]);
      const find=element('label',null,'column-search');
      const field=element('input','columnSearch');
      field.type='search';
      if (layout.columnHint) field.placeholder=layout.columnHint;
      find.append(caption('span','findColumn'),field);
      columns.body.append(find,element('div','columnList','column-list'));
      const files=element('section'), list=element('div','downloadList','download-list');
      project(list,slots,'waitingFiles');
      files.append(caption('h2','downloadsHeading'),list);
      return [fields.region,history.region,columns.region,files];
    });
    install('catalogueTools',()=>{
      const modes=element('div','modes','segmented');
      modes.setAttribute('role','group');
      modes.setAttribute('aria-label',modeLabel);
      modes.append(button('centerMode','segment active'),button('tableMode','segment'));
      const find=element('label',null,'search-control');
      const text=element('span'), input=element('input','globalSearch');
      label(text,'search');
      input.type='search';
      input.autocomplete='off';
      input.placeholder=search;
      find.append(text,input);
      const restore=element('button','resetFilters','icon-button');
      restore.type='button';
      restore.title=reset;
      restore.setAttribute('aria-label',reset);
      restore.textContent='↺';
      const toggle=button('toggleSidePanel','text-button side-panel-toggle');
      toggle.setAttribute('aria-expanded','true');
      toggle.setAttribute('aria-controls','sidePanel');
      return [modes,find,restore,toggle,button('saveHistory'),button('exportCsv'),button('exportJson')];
    });
    install('catalogueCards',()=>{
      const list=element('div','cardList','card-list');
      list.tabIndex=-1;
      list.setAttribute('aria-label',cards);
      const actions=element('div','centerActions','center-actions');
      actions.append(button('loadMoreCards'));
      return [list,actions];
    });
    install('catalogueTable',()=>{
      const sort=element('div','customSortPanel','custom-sort-panel');
      const title=element('h2'), hint=element('p');
      label(title,'sortTitle');
      label(hint,'sortHint');
      const actions=element('div',null,'custom-sort-actions');
      actions.append(button('addSortLevel'),button('clearSortLevels'));
      sort.append(title,hint,element('div','customSortLevels'),actions);
      const wrap=element('div','tableWrap','table-wrap');
      const table=element('table','carTable');
      table.append(element('thead','tableHead'),element('tbody','tableBody'));
      const placeholder=element('div','emptyState','empty-state');
      placeholder.hidden=true;
      empty?.(placeholder);
      wrap.append(table,placeholder);
      return [sort,wrap];
    });
  }

  // Both offline apps use one control path. State is read at dispatch time:
  // switching datasets or restoring history may replace the current object.
  function catalogueElements(doc,extra=[],pagerId='tablePager') {
    const ids=[
      'dataMeta','globalSearch','resetFilters','clearCoreFilters','restoreCoreDefaults',
      'saveHistory','exportCsv','exportJson','pageSize','tableDisplayMode','applyPageSize',
      'tableRenderStatus','tableWrap','carTable','tableHead','tableBody','emptyState',
      'prevPage','nextPage','pageInfo','pageJump','goPage','fieldSelect','fieldOperator',
      'applyFieldFilter','applyObservedFieldFilter','clearFieldFilters','activeFilters',
      'showCoreColumns','showAllColumns','toggleColumnPanel','columnPanelBody','columnSearch',
      'columnList','sidePanel','toggleSidePanel','historySyncId','copySyncId','loadHistory',
      'historyStatus','historyList','toggleFieldFilterPanel','fieldFilterBody','toggleHistoryPanel',
      'historyBody','cardToolbar','centerActions','mobileFilterActions','saleScopeOnSale',
      'saleScopeAll','saleScopeSection','downloadList','centerMode','tableMode','filterCenter',
      'tableRegion','workspace','centerHero','coreConditionList','centerConditionList',
      'selectedTags','applyFilterRefresh','cardList','centerVisibleCount','mobileRestoreDefaults',
      'mobileViewResults','loadMoreCards','cardSortSelect','customSortLevels','addSortLevel',
      'clearSortLevels',...extra,
    ];
    const els=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
    els.tablePager=doc.getElementById(pagerId);
    return els;
  }

  function bindCatalogue(doc, actions) {
    const byId=id=>doc.getElementById(id);
    const click=(id,action)=>byId(id)?.addEventListener('click',action);
    for (const mode of ['center','table']) click(mode+'Mode',()=>actions.mode(mode));
    for (const [id,scope] of [['saleScopeOnSale','onSale'],['saleScopeAll','all']]) {
      click(id,()=>actions.scope(scope));
    }
    bindSearch(byId('globalSearch'),actions.search);
    for (const id of ['resetFilters','mobileRestoreDefaults']) click(id,actions.reset);
    click('saveHistory',actions.save);
    if (actions.clearAll) click('clearAllFilters',actions.clearAll);
    click('clearCoreFilters',actions.clearCommon);
    click('restoreCoreDefaults',actions.resetCommon);
    click('applyFilterRefresh',actions.refresh);
    click('loadMoreCards',actions.more);
    click('exportCsv',actions.csv);
    click('exportJson',actions.json);
    byId('cardSortSelect')?.addEventListener('change',event=>actions.order(event.target.value));
  }

  // The query runs once per render. Cards, counts, table and export state
  // see the same set of variants even during inline filter edits.
  // A saved selection contains only market-scoped identities and checkbox
  // state. Always resolve those identities against the current inventory.
  function comparisonCart(keyOf) {
    let index = new Map();
    const items = new Map();
    const hasKey = id => typeof id === 'string' && id.length > 0 && index.get(id) != null;
    function restore(saved) {
      items.clear();
      if (!Array.isArray(saved)) return;
      for (const entry of saved) {
        if (!Array.isArray(entry) || entry.length !== 2) continue;
        const [id,checked] = entry;
        if (hasKey(id) && typeof checked === 'boolean' && !items.has(id)) items.set(id,checked);
      }
    }
    function inventory(rows, saved = [...items]) {
      index = uniqueIndex(rows,keyOf);
      restore(saved);
    }
    function include(id,on) {
      if (items.has(id)) items.set(id,!!on);
    }
    function move(id,delta) {
      const active = [...items.keys()].filter(key => items.get(key));
      const i = active.indexOf(id);
      if (i < 0 || ![-1,1].includes(delta) || !active[i+delta]) return;
      const other = active[i+delta];
      restore([...items].map(([key,on]) => [key===id ? other : key===other ? id : key,on]));
    }
    return {
      inventory, include, move,
      canPick: row => hasKey(keyOf(row)) && index.get(keyOf(row)) === row,
      add(id) { if (hasKey(id)) items.set(id,true); },
      remove: id => items.delete(id),
      has: id => items.has(id),
      all() { return [...items].map(([id,checked]) => ({id,checked,row:index.get(id)})); },
      snapshot: () => [...items],
      get size() { return items.size; }
    };
  }

  // Unknown is distinct from a reported absence. Compare the adapter's
  // actual comparable values, not the text of source links or UI controls.
  function comparisonMatrix(rows, groups, read) {
    const result=[];
    for (const group of groups) {
      const entries=[];
      for (const field of group.fields) {
        const values=rows.map(row=>read(row,field));
        if (!values.some(v=>v!=null && v!=='')) continue;
        const different=new Set(values.map(v=>v==null || v==='' ? null : v)).size>1;
        entries.push({field,values,different});
      }
      if (entries.length) result.push({label:group.label,entries});
    }
    return result;
  }

  // Adapters own identities, field groups, units, value formatting and links.
  function comparisonPage(doc, adapter) {
    const win=doc.defaultView, cart=comparisonCart(adapter.keyOf);
    const t=adapter.text, storageKey='cars.compare.v1.'+adapter.market;
    const edges=['bottom','right','top','left'];
    let edge='bottom', active=false, initialized=false, page, dock, badge, launcher;
    let nav, query, onlyDiff, highlight, chosen, count, panel, extra, status;
    let pushed=false, matrix=[], selected=[], returnTo, pendingClear=false;
    function el(tag,cls,content) {
      const element=nodeWithClass(doc,tag,cls);
      if (content!=null) element.textContent=content;
      return element;
    }
    function button(cls,caption,onClick,label) {
      const b=el('button',cls,caption);
      b.type='button';
      if (label) { b.setAttribute('aria-label',label); b.title=label; }
      b.addEventListener('click',onClick);
      return b;
    }
    function readLocal() {
      try { return JSON.parse(win.localStorage.getItem(storageKey)); }
      catch { return null; }
    }
    function save() {
      try { win.localStorage.setItem(storageKey,JSON.stringify({edge,items:cart.snapshot()})); }
      catch { /* In a restricted browser the current tab still works. */ }
    }
    function paintPick(b,id,name) {
      const on=cart.has(id), verb=on ? t('Added','已加入') : t('Compare','参与对比');
      b.setAttribute('aria-pressed',String(on));
      b.textContent=verb;
      const label=(on ? t('Remove from comparison','移出对比车') : verb)+' · '+name;
      b.setAttribute('aria-label',label);
      b.title=label;
    }
    const bindings=new WeakMap();
    function pick(row) {
      const id=adapter.keyOf(row), name=adapter.title(row);
      const b=button('cc-pick','',event=>{
        event.stopPropagation();
        if (!cart.canPick(row)) return;
        if (cart.has(id)) cart.remove(id); else cart.add(id);
        paintPick(b,id,name);
        changed();
      });
      b.dataset.comparePick='';
      b.disabled=!cart.canPick(row);
      b.hidden=!page;
      paintPick(b,id,name);
      if (b.disabled) b.title=t('No unique variant ID','无法唯一识别此车款');
      bindings.set(b,{id,name});
      return b;
    }
    function paintDock() {
      if (!dock) return;
      dock.hidden=!active;
      dock.dataset.edge=edge;
      badge.textContent=String(cart.size);
      launcher.textContent=t('Compare','对比车');
      dock.setAttribute('aria-label',t('Open comparison','打开对比车')+' · '+cart.size);
      dock.title=t('Open comparison','打开对比车')+' · '+cart.size;
    }
    function changed(focus,keepChips=false) {
      pendingClear=false;
      save();
      paintDock();
      for (const b of doc.querySelectorAll?.('[data-compare-pick]') || []) {
        const binding=bindings.get(b);
        if (binding) paintPick(b,binding.id,binding.name);
      }
      adapter.changed?.(cart.size);
      if (page?.open) draw(focus,keepChips);
    }
    function option(value,label) {
      const opt=el('option','',label);
      opt.value=value;
      return opt;
    }
    function labeledCheck(label,on,cb) {
      const wrap=el('label','cc-check'), box=el('input','');
      box.type='checkbox';
      box.checked=on;
      box.addEventListener('change',()=>cb(box.checked));
      wrap.append(box,el('span','',label));
      return wrap;
    }
    function positionPicker() {
      const picker=el('select','cc-edge');
      picker.setAttribute('aria-label',t('Dock position','对比栏位置'));
      const labels=[t('Bottom','贴底'),t('Right','靠右'),t('Top','贴顶'),t('Left','靠左')];
      edges.forEach((key,i)=>picker.appendChild(option(key,labels[i])));
      picker.value=edge;
      picker.addEventListener('change',()=>{edge=picker.value;paintDock();save();});
      return picker;
    }
    function closePage(fromHistory=false) {
      if (!page?.open) return;
      page.close();
      if (!fromHistory && win.location.hash==='#compare') {
        if (pushed) win.history.back();
        else win.history.replaceState(win.history.state,'',win.location.pathname+win.location.search);
      }
      pushed=false;
      if (returnTo?.isConnected) returnTo.focus({preventScroll:true});
      panel.replaceChildren();
      matrix=[]; selected=[];
    }
    function openPage(fromHistory=false) {
      if (!active || !page || page.open) return;
      returnTo=doc.activeElement;
      if (!fromHistory && win.location.hash!=='#compare') {
        try {
          win.history.pushState(win.history.state,'','#compare');
          pushed=true;
        } catch { /* The dialog also works when URL changes are disabled. */ }
      }
      query.value=''; nav.value=''; onlyDiff.checked=false;
      pendingClear=false;
      page.showModal();
      draw();
      panel.scrollTop=0; panel.scrollLeft=0;
    }
    function navigate() {
      if (win.location.hash==='#compare') openPage(true);
      else closePage(true);
    }
    function mount() {
      if (!win || !doc.body || !doc.addEventListener) return;
      page=el('dialog','cc-page');
      if (typeof page.showModal!=='function') {page=null;return;}
      page.id='comparePage';
      page.setAttribute('aria-labelledby','compareTitle');
      dock=button('cc-dock','',()=>openPage());
      dock.id='compareDock';
      dock.setAttribute('aria-haspopup','dialog');
      dock.setAttribute('aria-controls',page.id);
      badge=el('strong','cc-badge');
      launcher=el('span','cc-launch');
      dock.append(el('span','cc-glyph'),launcher,badge,el('span','cc-chevron','›'));
      const mast=el('header','cc-mast');
      const back=button('cc-back','',()=>closePage());
      const title=el('h2','');
      title.id='compareTitle';
      count=el('span','cc-count');
      count.setAttribute('aria-live','polite');
      extra=el('div','cc-extra');
      mast.append(back,title,count,extra);
      chosen=el('div','cc-chosen');
      const tools=el('div','cc-tools');
      nav=el('select','cc-category');
      query=el('input','cc-search');
      query.type='search';
      query.addEventListener('input',paintTable);
      nav.addEventListener('change',paintTable);
      status=el('span','cc-total');
      status.setAttribute('role','status');
      panel=el('div','cc-scroll');
      panel.tabIndex=0;
      page.append(mast,chosen,tools,panel);
      page.addEventListener('cancel',event=>{event.preventDefault();closePage();});
      doc.body.append(dock,page);
      win.addEventListener('hashchange',navigate);
      function localize() {
        back.textContent='← '+t('Back','返回选车');
        title.textContent=t('Vehicle comparison','车型对比');
        chosen.setAttribute('aria-label',t('Saved variants','对比车中的车型'));
        nav.setAttribute('aria-label',t('Specification group','参数分类'));
        query.placeholder=t('Find a spec','搜索参数');
        query.setAttribute('aria-label',query.placeholder);
        const diff=labeledCheck(t('Differences only','只看差异'),!!onlyDiff?.checked,paintTable);
        const mark=labeledCheck(t('Highlight differences','高亮差异'),highlight?.checked??true,paintTable);
        onlyDiff=diff.firstChild;
        highlight=mark.firstChild;
        tools.replaceChildren(nav,query,diff,mark,positionPicker(),status);
      }
      return localize;
    }
    let localize;
    function draw(focus,keepChips=false) {
      const all=cart.all();
      selected=all.filter(item=>item.checked);
      count.textContent=t('Showing','已勾选')+' '+selected.length+' / '+all.length;
      const allOn=selected.length===all.length;
      // Keep the active checkbox mounted when its column disappears.
      // This preserves keyboard focus and the chip rail's scroll position.
      const scroll=chosen.scrollLeft;
      if (!keepChips) {
        chosen.replaceChildren();
        for (const [i,{id,row,checked}] of all.entries()) {
          const chip=el('div','cc-chip');
          const name=adapter.title(row);
          const label=labeledCheck(name,checked,on=>{
            cart.include(id,on);
            changed(null,true);
          });
          label.title=name;
          const remove=button('cc-remove','×',()=>{
            cart.remove(id);
            changed(Math.min(i,all.length-2));
          },t('Remove','移除')+' · '+name);
          chip.append(label,remove);
          chosen.appendChild(chip);
        }
        if (all.length) {
          chosen.appendChild(button('cc-link cc-toggle-all','',()=>{
            const on=selected.length!==all.length;
            for (const item of all) cart.include(item.id,on);
            changed(null,true);
          }));
          const clear=button('cc-link cc-clear','',()=>{
            if (!pendingClear) {pendingClear=true;clear.textContent=t('Confirm clear','确认清空');return;}
            for (const item of all) cart.remove(item.id);
            changed(-1);
          });
          chosen.appendChild(clear);
        }
      }
      const checks=chosen.querySelectorAll('input');
      if (all.length) {
        checks.forEach((box,i)=>{box.checked=all[i].checked;});
        chosen.querySelector('.cc-toggle-all').textContent=allOn?t('Uncheck all','全不选'):t('Select all','全选');
        chosen.querySelector('.cc-clear').textContent=t('Clear list','清空对比车');
      }
      chosen.scrollLeft=scroll;
      extra.replaceChildren();
      const rows=selected.map(item=>item.row);
      const link=adapter.extra?.(rows);
      if (link) extra.appendChild(link);
      matrix=rows.length ? comparisonMatrix(rows,adapter.groups(rows),adapter.read) : [];
      const section=nav.value;
      nav.replaceChildren(option('',t('All specs','全部参数')));
      for (const group of matrix) nav.appendChild(option(group.label,group.label));
      nav.value=matrix.some(group=>group.label===section)?section:'';
      onlyDiff.disabled=highlight.disabled=rows.length<2;
      query.disabled=nav.disabled=!rows.length;
      paintTable();
      if (focus!=null) (checks[focus]||page.querySelector('.cc-back')).focus({preventScroll:true});
    }
    function paintTable(event) {
      const term=query.value.trim().toLocaleLowerCase();
      const changes=onlyDiff.checked && selected.length>1;
      const table=el('table','cc-matrix'), head=el('thead',''), row=el('tr','');
      table.style.setProperty('--cc-cars',String(selected.length));
      const label=el('th','cc-corner',t('Spec','参数项目'));
      label.scope='col';
      row.appendChild(label);
      for (const [i,{id,row:item}] of selected.entries()) {
        const th=el('th','cc-variant');
        th.scope='col';
        const name=adapter.title(item);
        const controls=el('div','cc-actions');
        const price=adapter.price?.(item);
        if (price) controls.appendChild(el('strong','',price));
        for (const delta of [-1,1]) {
          const b=button('cc-shift',delta<0?'←':'→',()=>{
            cart.move(id,delta);
            changed();
            const next=panel.querySelectorAll('th.cc-variant')[i+delta];
            next?.scrollIntoView({block:'nearest',inline:'nearest'});
            next?.querySelector('.cc-shift:not(:disabled)')?.focus({preventScroll:true});
          },(delta<0?t('Move left','左移'):t('Move right','右移'))+' · '+name);
          b.disabled=i+delta<0 || i+delta>=selected.length;
          controls.appendChild(b);
        }
        th.append(el('div','cc-name',name),controls);
        if (adapter.sources) th.appendChild(adapter.sources(item));
        row.appendChild(th);
      }
      head.appendChild(row);
      table.appendChild(head);
      let total=0;
      for (const group of matrix) {
        if (nav.value && nav.value!==group.label) continue;
        const body=el('tbody','');
        for (const {field,values,different} of group.entries) {
          if (changes && !different) continue;
          if (term && !field.label.toLocaleLowerCase().includes(term)) continue;
          if (!body.children.length) {
            const tr=el('tr','cc-group');
            const heading=el('th','',group.label);
            heading.colSpan=selected.length+1;
            heading.scope='rowgroup';
            tr.appendChild(heading);
            body.appendChild(tr);
          }
          const tr=el('tr',different && highlight.checked ? 'cc-different' : '');
          const name=el('th','',field.label);
          name.scope='row';
          tr.appendChild(name);
          for (const [i,value] of values.entries()) {
            const td=value==null || value==='' ? el('td','cc-unknown','—') :
              adapter.cell?.(selected[i].row,field,value) || el('td','',value);
            tr.appendChild(td);
          }
          total++;
          body.appendChild(tr);
        }
        if (body.children.length) table.appendChild(body);
      }
      status.textContent=total+' '+t('specs','项参数');
      const left=panel.scrollLeft, top=event ? 0 : panel.scrollTop;
      panel.replaceChildren();
      if (total) panel.appendChild(table);
      else {
        const message = !cart.size ? t('No cars saved. Choose Compare on a variant.','对比车还是空的。展开车系，点击车型旁的“参与对比”。') :
          !selected.length ? t('Check a vehicle above to display it.','勾选上方车型即可恢复对比。') :
          t('No matching specifications.','当前条件下没有匹配的参数。');
        const blank=el('div','cc-empty',message);
        blank.appendChild(button('cc-back',!cart.size?t('Choose vehicles','去选车'):t('Reset view','恢复显示'),()=>{
          if (!cart.size) {closePage();return;}
          query.value=nav.value=''; onlyDiff.checked=false;
          if (!selected.length) for (const item of cart.all()) cart.include(item.id,true);
          changed(0);
        }));
        panel.appendChild(blank);
      }
      panel.scrollLeft=left;
      panel.scrollTop=top;
    }
    function refresh(rows,visible=true) {
      if (visible && !initialized) {
        const saved=readLocal();
        if (edges.includes(saved?.edge)) edge=saved.edge;
        cart.inventory(rows,saved?.items);
        initialized=true;
        localize=mount();
      } else if (visible) cart.inventory(rows);
      active=visible;
      if (!active) closePage();
      localize?.();
      paintDock();
      if (active && page?.open) { pendingClear=false; draw(); }
      else if (active && win?.location?.hash==='#compare') openPage(true);
    }
    return {pick,refresh,open:()=>openPage(),get size(){return cart.size;}};
  }

  function catalogueApp(adapter) {
    function render(edit) {
      adapter.prepare?.();
      const {exact,review=[],gaps=[]}=adapter.query();
      adapter.receive?.(exact,review,gaps);
      const groups=adapter.group(exact);
      const {columns,keepHeader=false}=adapter.columns(exact,edit);
      adapter.overview(exact,groups,columns);
      const table=adapter.tableMode();
      if (!table || adapter.bothViews) adapter.cards(groups);
      if (table || adapter.bothViews) adapter.table(exact,columns,keepHeader);
      adapter.finish?.();
    }
    function redraw() {
      adapter.configure?.();
      adapter.layout();
      adapter.filters();
      adapter.history();
      adapter.columnsPanel();
      adapter.sort();
      render(false);
      adapter.afterRedraw?.();
    }
    return {render,redraw};
  }

  function mountCatalogue(doc) {
    const shell = doc.querySelector?.('.app-shell');
    if (!shell || !doc.head || shell.dataset.catalogueLayout) return;
    const sheet = doc.createElement('style');
    sheet.id = 'catalogue-layout';
    sheet.textContent = `
[data-catalogue-layout] {
  --accent:#087f8c; --accent-strong:#045f69; --accent-soft:#e5f5f7;
  --surface:#fff; --surface-soft:#f1f5f7; --border:#dbe3e8; --radius:8px;
  --text:#172026; --muted:#65727c; --catalogue-gap:8px;
}
[data-catalogue-layout] .topbar { align-items:center; gap:12px; border-bottom:1px solid var(--border); }
[data-catalogue-layout] .toolbar { align-items:center; gap:6px; }
[data-catalogue-layout] .toolbar button { border-radius:6px; }
[data-catalogue-layout] .summary-strip { grid-column:1/-1; border-radius:var(--radius); }
[data-catalogue-layout] .summary-label { font-weight:600; }
[data-catalogue-layout] .workspace > .scope-note:not([hidden]) { display:block; grid-column:1/-1; margin:0; }
[data-catalogue-layout] .center-choice-options label:has(input:disabled) {
  color:var(--muted); opacity:0.65; cursor:not-allowed;
}
[data-catalogue-layout] .center-choice-options input:disabled { cursor:not-allowed; }
[data-catalogue-layout] .center-filters { display:grid; grid-template-columns:minmax(0,1fr); gap:6px; }
[data-catalogue-layout] .center-filters > section,
[data-catalogue-layout] .center-hero, [data-catalogue-layout] .series-card,
[data-catalogue-layout] .custom-sort-panel, [data-catalogue-layout] .side-panel > section {
  min-width:0; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius);
}
[data-catalogue-layout] .center-section-header,
[data-catalogue-layout] .center-section-actions {
  display:flex; flex-wrap:wrap; gap:var(--catalogue-gap); align-items:center;
}
[data-catalogue-layout] .center-section-header { justify-content:flex-start; margin-bottom:8px; }
[data-catalogue-layout] .center-section-header h3 { font-size:14px; margin:0; }
[data-catalogue-layout] .center-section-header > small { color:var(--muted); font-size:12px; }
[data-catalogue-layout] .center-section-actions { margin-left:auto; }
[data-catalogue-layout] #coreConditionList { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
[data-catalogue-layout] #coreConditionList .center-condition-item { display:inline-flex; margin:0; }
[data-catalogue-layout] #coreConditionList .center-condition-item > :is(label,button) {
  display:inline-flex; align-items:center; gap:6px; padding:5px 10px; min-height:32px;
  font-size:13px; font-weight:600; border:1px solid var(--border); border-radius:8px;
  color:var(--text); background:var(--surface); cursor:pointer;
}
[data-catalogue-layout] #coreConditionList label:has(input:checked),
[data-catalogue-layout] #coreConditionList button[aria-pressed="true"] {
  background:var(--accent-soft); border-color:var(--accent); color:var(--accent-strong);
}
[data-catalogue-layout] .selected-tags-bar { display:flex; gap:8px; align-items:flex-start; justify-content:space-between; }
[data-catalogue-layout] .selected-tags { min-width:0; flex-wrap:wrap; }
[data-catalogue-layout] .card-toolbar { gap:8px; align-items:center; }
[data-catalogue-layout] .card-list { gap:var(--catalogue-gap); }
[data-catalogue-layout] .series-card-toggle h3 { font-size:16px; margin:0 0 3px; }
[data-catalogue-layout] .table-filter-range { display:flex; gap:4px; }
[data-catalogue-layout] .table-filter-range > input { min-width:0; flex:1; }
[data-catalogue-layout] #tableBody td.cell-selected { background:#d6f3ef; box-shadow:inset 0 0 0 1px #36998d; }
[data-catalogue-layout] .pager { gap:6px; flex-wrap:wrap; }
[data-catalogue-layout] .side-panel h2 { font-size:14px; }
@media (min-width:721px) {
  [data-catalogue-layout] .center-filters > section { padding:7px 10px; margin-bottom:0; }
  [data-catalogue-layout] .center-section-header { margin-bottom:5px; gap:6px; }
  [data-catalogue-layout] #centerConditionList { display:block; column-width:290px; column-gap:10px; font-size:12px; }
  [data-catalogue-layout] #centerConditionList > .condition-major-group {
    display:inline-block; vertical-align:top; break-inside:avoid-column; width:100%;
    margin:0 0 4px; padding:0 0 4px; border:0; border-bottom:1px solid var(--border);
    border-radius:0; background:transparent; box-shadow:none;
  }
  [data-catalogue-layout] #centerConditionList > .condition-major-group:last-child { margin-bottom:0; padding-bottom:0; border-bottom:0; }
  [data-catalogue-layout] #centerConditionList > .condition-major-group > h3 { margin:0 0 3px; font-size:12px; line-height:1.3; }
  [data-catalogue-layout] #centerConditionList .condition-minor-group {
    display:inline-flex; flex-wrap:wrap; align-items:center; gap:3px 4px;
    min-width:0; max-width:100%; padding:0; margin:0 8px 3px 0; border:0; vertical-align:top;
  }
  [data-catalogue-layout] #centerConditionList .condition-minor-group:last-child { margin-bottom:0; }
  [data-catalogue-layout] #centerConditionList .condition-minor-group > h4 {
    margin:0 2px 0 0; font-size:11px; font-weight:600; line-height:1.3; color:var(--muted); white-space:nowrap;
  }
  [data-catalogue-layout] #centerConditionList .center-condition-item {
    display:inline-flex; align-items:center; max-width:100%; flex-wrap:wrap; margin:0; gap:3px; font-size:12px;
  }
  [data-catalogue-layout] #centerConditionList .center-condition-item > span { font-size:11.5px; color:var(--muted); }
  [data-catalogue-layout] #centerConditionList .center-condition-item label {
    min-height:23px; padding:2px 5px; font-size:12px; line-height:1.25; gap:3px;
  }
  [data-catalogue-layout] #centerConditionList .center-choice-options { display:contents; }
  [data-catalogue-layout] #centerConditionList .center-range-inputs { gap:3px; }
  [data-catalogue-layout] #centerConditionList .center-range-inputs input {
    width:58px; min-height:23px; padding:2px 4px; font-size:12px;
  }
  [data-catalogue-layout] #centerConditionList :is(h3, h4, label) small[lang] {
    display:inline; margin:0 0 0 4px; font-size:11px;
  }
  [data-catalogue-layout] .center-hero { padding:10px 12px; margin:6px 0; }
}
@media (max-width:720px) {
  [data-catalogue-layout] #coreConditionList { padding:0 10px 10px; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
  [data-catalogue-layout] #coreConditionList .center-condition-item > :is(label,button) {
    min-height:44px; width:100%; white-space:normal; text-align:left; padding:5px 7px; overflow-wrap:anywhere;
  }
  [data-catalogue-layout] .center-section-actions { margin-left:0; }
  [data-catalogue-layout] .center-section-actions button { min-height:44px; white-space:normal; }
  [data-catalogue-layout] .mobile-filter-layout { display:grid; grid-template-columns:minmax(82px,27%) minmax(0,1fr); }
  [data-catalogue-layout] .mobile-category-panel[hidden] { display:none; }
  [data-catalogue-layout] .major-category-button { min-height:44px; }
  [data-catalogue-layout] .minor-content-pane { min-width:0; }
  [data-catalogue-layout] .center-filters { order:2; }
  [data-catalogue-layout] .selected-tags-bar { order:3; }
  [data-catalogue-layout] .center-hero { order:4; }
  [data-catalogue-layout] .card-toolbar { order:5; }
  [data-catalogue-layout] .card-list { order:6; }
  [data-catalogue-layout] .center-actions { order:7; }
}
[data-catalogue-layout] input[type=number][data-range-side] { appearance:auto; font-variant-numeric:tabular-nums; }
[data-catalogue-layout] input[type=number][data-range-side]::-webkit-inner-spin-button { opacity:1; cursor:pointer; }
`;
    doc.head.appendChild(sheet);
    shell.dataset.catalogueLayout = 'shared';
  }

  return {
    delimitedCell, csvText, download, bindGrid, groupHeaders, measureHeader, renderRows,
    applyGridPlan, applyHeaderWidths, columnHeaders, renderGrid, verifyAsset, verifiedParts, verifiedRanges,
    textPixels, quantile, packLines, columnSamples, compactColumn, tablePlan, setCellWidth, fitScrollBoxes,
    filterPriority, enforceRequired, requiredFilterControls, mergeSaved,
    pageWindow, renderPager, bindPager, bindSearch, renderSidebar, renderView, bindPanel,
    columnTree, renderHistory, renderSortEditor, placePopup,
    filterLayout, clearCatalogueFilters, scopeInventory, choiceControls, energyControls, renderFilterGroups, mountCatalogue,
    catalogueShell, catalogueElements, bindCatalogue, catalogueApp, vehicleFields, evidenceCatalogue, evidencePanel,
    comparisonCart, comparisonMatrix, comparisonPage,
    buildInventory, belowRangeLimit, choiceCounts, coverageProfile,
    activateFilterTab, bindFilterTabs, updateFilterBadges,
    representativeStep, rangeBoundText, normalizeRangeBounds, rangeControls,
    monthIndex, listingMonths, inListingWindow, gridBounds,
    groupEvidence, hasConflict, agreedReading, resolveAvailability, uniqueIndex,
    resolveEvidence, evidenceVerdict, reportsByField, dateInInterval, readingOutcome, countOutcomes,
    validSheet, sheetColumn, decodeSheets, bindColumns, specificationDetails,
    detailReadings, reviewIssues, issueBlock, variantDetails, seriesCard, variantRow,
    withinBounds, assessConditions, partitionMatches,
    subsetCounts, populatedFields, countReportedFields, fieldCoverage, sourceCoverage, rankedWindow,
    compareByValue, groupRows, sortRows,
    splitEnumList, enumMembers, gradedMembers, enumSetKey, matchesEnum, matchesAllChoices,
  };
})();
// END cars-data-core

const $ = selector => document.querySelector(selector);
const aud = new Intl.NumberFormat('en-AU', {style: 'currency', currency: 'AUD', minimumFractionDigits: 0});
const fmt = number => number.toLocaleString('en-AU');
const norm = value => String(value).normalize('NFKC').trim().toLowerCase();
const uniq = values => [...new Set(values)];
const valid = value => value !== undefined && value !== null && value !== '';
let lang = 'both';
let data, comparisons, rows, fields, state, view = 'specs', mode = 'center', limit = 30;
let page=1, pageSize=100, allRows=false, collapsed=false, activeCategory='', mobile;
let matches=[], modelGroups=[], oneMissing=[];
let relaxationHistory=[];
let basicResultCount=0;
const expanded=new Set();
const views = {};

// BEGIN AU urban assist references
const urbanRegister = {
  "market": "AU",
  "reviewed": "2026-12-15",
  "reviewBy": "2027-03-15",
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
      "ai": "tesla-model-3",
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
      "ai": "tesla-model-y",
      "aiL": "tesla-model-y-l",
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
      "ai": "xpeng-g6",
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
      "ai": "byd-atto-2",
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
      "ai": "byd-atto-3",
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
      "ai": "byd-atto-3",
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
      "ai": "byd-sealion-7",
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
      "ai": "byd-shark-6",
      "context": "australia-diff"
    },
    {
      "make": "Zeekr",
      "model": "7X",
      "power": "BEV",
      "decision": "unverified",
      "scope": "reference",
      "oem": [],
      "ai": "zeekr-7x",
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
      "ai": "bmw-ix3",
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
      "ai": "volvo-ex90",
      "context": "sensors"
    }
  ]
};
// END AU urban assist references

// Keep the regional review separate from portal observations, prices and source counts.
const urbanFields = new Set(['city_noa','noa_status','noa_system','noa_monthly','noa_sources','noa_ai']);
const marketScopes = {
  supervised:'Supervised FSD', 'china-g6':'China-market XNGP', 'export-diff':'Regional differences',
  'australia-diff':'AU driver aids, city scope unknown', highway:'Motorway assistance', sensors:'Hardware and software'
};
const urbanLabels = {
  'AU subscription (HW4 + OTA)':'澳洲可订阅（需 HW4 和软件开通）',
  'Announced for AU':'澳洲已公布计划',
  'NGP hardware absent':'该版本未配备 NGP 硬件',
  'Not yet available in AU':'澳洲尚未开放',
  'Reference only':'仅供参考，澳洲未核实',
  'Needs review':'待重新核实',
  'Conflicting evidence':'来源有分歧',
  'HW3 rollout unconfirmed':'HW3 开放时间未确定',
  'Hardware unverified':'硬件资格待核实',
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
function agreedPowertrain(facts) {
  const reports=facts.filter(o=>valid(o.specs.powertrain));
  return CarsCore.agreedReading(reports,o=>o.specs.powertrain)?.value;
}
function urbanReview(row,market,today) {
  if (market!=='AU' || row.fuels || !row.observations?.length) return null;
  const ref=urbanIndex.get(norm(row.make+'|'+row.model));
  if (!ref) return null;
  const power=agreedPowertrain(row.observations);
  const powerX = row.make==='XPeng' && row.model==='L03' && row.trim==='PowerX Long Range' &&
    power==='PHEV' && (row.manufacturer_evidence||[]).some(o=>o.source==='xpeng-ngp-hardware' &&
      currentManufacturer(o,today) && o.specs.city_noa==='Not fitted');
  if (!power || (power!==ref.power && !powerX)) return null;
  const links=[];
  for (const [i,url] of ref.oem.entries()) links.push({
    source:'AU manufacturer',url,
    label:ref.decision==='subscription' ? [['Eligibility','开通条件'],['Owner’s manual','车主手册'],['Order options','选配页']][i]
      : ref.decision==='announced' && !i ? ['AU announcement','澳洲公告'] : ['AU model page','澳洲车型页']
  });
  const reviewSlug=ref.aiL && /^L Premium\b/i.test(row.trim) ? ref.aiL : ref.ai;
  if (reviewSlug) links.push(
    {source:'AI.Cars',label:['Market review','市场差异'],url:'https://www.ai.cars/reviews/'+reviewSlug},
    {source:'AI.Cars',label:['Compare','站内对比'],url:urbanRegister.comparison+'?v='+encodeURIComponent(reviewSlug)}
  );
  const specs={noa_status:'Reference only',noa_sources:uniq(links.map(l=>l.source))};
  if (reviewSlug) specs.noa_ai=marketScopes[ref.context];
  const review={market,scope:ref.scope,reviewed:urbanRegister.reviewed,reviewBy:urbanRegister.reviewBy,
    context:ref.context,reviewSlug,links,specs};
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
function overseas(o) {
  return o.source==='evkx' || (o.market && o.market!=='AU');
}
function localVariant(row) {
  if (!row.observations?.some(overseas)) return row;
  return {...row,observations:row.observations.filter(o=>!overseas(o)),
    reference_observations:[...(row.reference_observations||[]),...row.observations.filter(overseas)]};
}
let evidenceDay=urbanToday();
function currentManufacturer(o,today=evidenceDay) {
  return o.status==='verified' && !!o.specs && o.market==='AU' && !overseas(o) &&
    CarsCore.dateInInterval(today,o.date,o.valid_until);
}
function reviewedFacts(row) {
  const extra=(row.licensed_evidence||[]).filter(o=>['redbook','carsguide'].includes(o.source));
  return [...(row.manufacturer_evidence||[]),...extra].filter(o=>currentManufacturer(o));
}
function localFacts(row,verified=reviewedFacts(row)) {
  const local=localVariant(row).observations || [];
  const linked=(row.default_evidence||[]).filter(o=>o.peer_id && o.peer_id!==row.id && o.market==='AU' &&
    ['carexpert','carsales'].includes(o.source) && !local.some(v=>v.source===o.source));
  return verified.length||linked.length ? local.concat(linked,verified) : local;
}
// Project only explicit local readings. A CVT's simulated ratios and a
// model year alone do not establish a gear count or a launch month.
function localSpecs(observation) {
  if (overseas(observation)) return observation;
  const s=observation.specs;
  const gears=/^([1-9]|1[0-9])(?:AT|MT|DCT|-speed(?: auto(?:matic)?| manual| DCT| reduction)?)$/i.exec(s.transmission);
  const count=gears ? Number(gears[1]) : /^single-speed$/i.test(s.transmission) ? 1 : null;
  const month=/^20\d\d-(?:0[1-9]|1[0-2])$/.test(observation.launch_month);
  if ((!count || valid(s.gear_count)) && (!month || valid(s.launch_month))) return observation;
  const specs={...s};
  if (count && !valid(s.gear_count)) specs.gear_count=count;
  if (month && !valid(s.launch_month)) specs.launch_month=observation.launch_month;
  return {...observation,specs};
}
// Recover broader filter fields from explicit Australian readings. Each
// projected value stays on the reporting source, never a second vote.
const localEquipmentParents = [
  ['adaptive_cruise','cruise_control'], ['fog_led','front_fog'], ['pressure_display','tpms'],
  ['driver_electric','power_seat'], ['passenger_electric','power_seat'],
  ['heated_front','heated_seats'], ['heated_rear','heated_seats'],
  ['cooled_front','ventilated_seats'], ['driver_massage','massage_seats'],
  ['passenger_massage','massage_seats'], ['dual_wireless','wireless_charging'],
  ['powered_child_lock','child_lock'], ['hands_free_boot','powered_boot'],
  ['bt_multi','bluetooth_connect'], ['carplay','apple_carplay'], ['android','android_auto']
];

function projectLocalEquipment(row) {
  if ((row.market && row.market!=='AU') || row.identity_conflicts?.length || row.match_reviews?.length) return;
  const accepted=new Set(localFacts(row));
  const reports=new Set([...accepted,...(row.manufacturer_evidence||[])]);
  const present=new Set(), blocked=new Set();
  for (const o of reports) {
    if (o.market!=='AU' || overseas(o)) continue;
    for (const key of Object.keys(o.unverified_specs||{})) blocked.add(key);
    for (const [key,value] of Object.entries(o.specs||{})) {
      if (!valid(value)) continue;
      present.add(key);
      if (!accepted.has(o) || value!=='Standard') blocked.add(key);
    }
  }
  function project(o) {
    if (!accepted.has(o) || o.market!=='AU' || overseas(o) || (o.status && o.status!=='verified')) return o;
    const s=o.specs, additions={}, basis={};
    function derive(field,source) {
      if (present.has(field) || blocked.has(field) || blocked.has(source) || s[source]!=='Standard') return;
      additions[field]='Standard';
      basis[field]=source;
    }
    for (const [source,field] of localEquipmentParents) derive(field,source);
    // "Front and rear" requires both seat rows on this same report.
    if (s.front_auto_windows==='Standard' && !blocked.has('front_auto_windows'))
      derive('power_windows','rear_auto_windows');
    // carsales records this key from "Starter button". Other sources
    // can use the same key for passive start, which need not use a button.
    if (o.source==='carsales') derive('push_start','smart_key');
    if (!Object.keys(additions).length) return o;
    return {...o,specs:{...s,...additions},derived_from:{...o.derived_from,...basis}};
  }
  for (const field of ['observations','default_evidence','manufacturer_evidence']) {
    if (row[field]) row[field]=row[field].map(project);
  }
}

function reviewCatalogue(catalogue,today=urbanToday()) {
  evidenceDay=today;
  catalogue.variants=catalogue.variants.map(localVariant).filter(v=>v.observations.length);
  const checks=new Map((catalogue.urban_checks || []).map(c=>[norm(c.make+'|'+c.model),c]));
  for (const v of catalogue.variants) {
    v.observations=v.observations.map(localSpecs);
    if (catalogue.market==='AU' && catalogue.demo===false) projectLocalEquipment(v);
    delete v.urbanReview;
    const review=!catalogue.demo && urbanReview(v,catalogue.market,today);
    if (!review) continue;
    const check=checks.get(norm(v.make+'|'+v.model));
    if (check) {
      review.checks=check;
      if (check.conflict===true && (review.specs.city_noa || review.plan)) {
        review.specs={noa_status:'Conflicting evidence',noa_sources:review.specs.noa_sources,
          noa_ai:review.specs.noa_ai};
        delete review.plan;
        delete review.requirements;
      }
    }
    if (review.plan && v.make==='XPeng') {
      const evidence=(v.manufacturer_evidence||[]).find(o=>o.source==='xpeng-ngp-hardware' &&
        currentManufacturer(o,today) && ['Not fitted','Not yet available in AU'].includes(o.specs.city_noa));
      if (evidence) {
        review.specs.noa_status=evidence.specs.city_noa==='Not fitted'?'NGP hardware absent':'Not yet available in AU';
        review.specs.noa_sources.push(evidence.name);
        review.links.push({source:evidence.name,url:evidence.url,label:['Hardware eligibility','硬件要求']});
        review.reviewed=evidence.date;
        if (evidence.valid_until<review.reviewBy) review.reviewBy=evidence.valid_until;
        delete review.plan;
      }
    }
    v.urbanReview=review;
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
const paintNames = {
  White:'白色',Black:'黑色',Blue:'蓝色',Silver:'银色',Grey:'灰色',Red:'红色',Green:'绿色',
  Orange:'橙色',Yellow:'黄色',Purple:'紫色',Beige:'米色',Brown:'棕色',Pink:'粉色'
};
const meanings = {
  '5 years, unlimited km for non-commercial use':'非商用 5 年不限公里',
  '5 years, unlimited km for eligible new Australian vehicles':'符合条件的澳洲新车 5 年不限公里',
  'High voltage battery: 8 years or 160,000 km, first limit applies':'高压电池 8 年或 16 万公里，以先到者为准',
  '7 years / unlimited km, non-commercial use only':'7 年不限公里（仅限非商用）',
  '5 years / unlimited km, private passenger use':'5 年不限公里（私用乘用车）',
  '8 years / 160,000 km, HV capacity below 70%, first limit':'容量低于 70% 的保障期为 8 年或 16 万公里，以先到者为准',
  '7 years / 150,000 km, HV capacity below 70%, first limit':'容量低于 70% 的保障期为 7 年或 15 万公里，以先到者为准',
  IPMSM:'内置式永磁同步电机','Temporary spare':'非全尺寸备胎','Four-link rigid':'四连杆整体桥',
  '7 years / unlimited km, conditions apply':'7 年不限公里（适用条件限制）',
  '8 years / unlimited km, conditions apply':'8 年不限公里（适用条件限制）',
  '7 years for eligible new Australian imports; conditions and exclusions apply':'符合条件的澳洲新车 7 年（受适用条款和除外责任限制）',
  'Original high voltage battery: 10 years, unlimited km; conditions apply':'原装高压电池 10 年不限公里（适用条件限制）',
  'Original high voltage battery: 7 years or 150,000 km, first limit applies':'原装高压电池 7 年或 15 万公里，先到为准',
  '5 years / unlimited km; service-activated up to 10 years / 300,000 km':'5 年不限公里，符合保养要求可延长至最多 10 年或 30 万公里',
  '5 years / unlimited km, 150,000 km limit for specified commercial uses':'5 年不限公里，指定商用场景上限 15 万公里',
  '8 years / 160,000 km, first limit applies, conditions apply':'8 年或 16 万公里，先到为准（适用条件限制）',
  Flat:'水平对置','Double wishbone':'双叉臂','Euro 6B':'欧六 B',
  'Front grille':'前格栅','Passenger side rear':'乘客侧后方','Full-size spare':'全尺寸备胎',
  '5 years / unlimited km (conditions apply)':'5 年不限公里（适用条件限制）',
  'High-voltage battery: 8 years / 160,000 km (conditions apply)':'高压电池 8 年或 16 万公里（适用条件限制）',
  'Hybrid battery module: 8 years (conditions apply)':'混动电池模块 8 年（适用条件限制）',
  'Series hybrid':'串联混动','Range extender':'增程式','V':'V 型',
  PMSM:'永磁同步电机',
  'Electric power assist':'电动助力','Ventilated disc':'通风盘式','Solid disc':'实心盘式',Drum:'鼓式',
  'Temporary steel spare':'非全尺寸钢制备胎','Tyre inflation kit':'轮胎充气套件','Tyre repair kit':'补胎套件',
  'Multi-point injection':'多点电喷','Direct injection':'缸内直喷','Common rail direct injection':'共轨直喷',
  Inline:'直列',DOHC:'双顶置凸轮轴','Euro 5':'欧五','Driver side front':'驾驶员侧前方',
  'Driver side rear':'驾驶员侧后方','Via compatible adaptor':'通过兼容转接器',
  NMC:'镍锰钴三元锂',LFP:'磷酸铁锂','Lithium-ion':'锂离子','Ternary lithium':'三元锂',Pouch:'软包',
  'Optional':'选装', 'Subscription required':'需有效订阅', 'Not yet available in AU':'澳洲尚未开放',
  'On sale':'在售', 'Package only':'仅为选装包',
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
  if (key==='warranty_unlimited_km') {
    if (value==='Standard') return ['Unlimited','不限公里'];
    if (value==='Not fitted') return ['Capped','有里程上限'];
  }
  const en = String(value);
  if (en==='Announced update') return [en,'已公布更新计划，未确认推送'];
  if (key==='paint_families') return [en,en.split(' | ').map(v=>paintNames[v] || v).join(' / ')];
  if (key==='ancap_status') return [en,en==='Unrated'?'未评级':'有评估报告'];
  if (key==='ancap_result') return [en,en.replace(/ stars$/, ' 星')];
  if (key==='ancap_scope' && en==='All variants') return [en,'全部版本'];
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
  // Keep the translation slot when callers spread names before the click handler.
  if (!make) return [en, undefined];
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
  if (field === 'minutes') return chargeScope(specs);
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
  ['cyclist_aeb',4,'Automatic braking for cyclists','骑行者自动紧急制动'],
  ['rear_side_airbags',4,'Rear side airbags','后排侧气囊'],
  ['whiplash_seats',4,'Whiplash-reducing front seats','前排防鞭打座椅'],
  ['safety_pedal',4,'Intrusion-minimising brake pedal','防侵入式制动踏板'],
  ['cruise_control',8,'Cruise control (incl. adaptive)','巡航控制（含自适应）'],
  ['traffic_sign',8,'Traffic sign recognition','交通标志识别'],
  ['front_cross',8,'Front cross traffic alert','前方横向来车预警'],
  ['intersection_assist',8,'Intersection collision avoidance','路口防碰撞辅助'],
  ['split_three',10,'40:20:40 split rear seat','后排座椅 4:2:4 放倒'],
  ['easy_entry',10,'Easy entry seating','座椅便捷进出'],
  ['sunglass_storage',10,'Overhead sunglasses storage','顶置眼镜盒'],
  ['cupholders',10,'Cup holders','杯架'],
  ['adaptive_led',9,'Adaptive LED headlights','自适应 LED 大灯'],
  ['convex_mirror',9,'Passenger side wide-angle mirror','副驾侧广角后视镜'],
  ['tilt_reach',7,'Tilt and telescopic steering wheel','方向盘上下及前后调节'],
  ['map_lamps',11,'Map reading lamps','地图阅读灯'],
  ['panel_dimmer',11,'Instrument panel dimmer','仪表亮度调节'],
  ['radio_data',11,'Radio Data System (RDS)','广播数据系统（RDS）'],
  ['trip_computer',11,'Trip computer','行车电脑'],
  ['usb_audio',11,'USB audio input','USB 音频输入'],
  ['engine_oil_l',2,'Engine oil volume (L)','发动机机油量（升）',1],
  ['coolant_l',2,'Coolant capacity (L)','冷却液容量（升）',1],
  ['ac_7_hours',3,'0–100% on 7 kW AC (h)','7 千瓦交流 0–100% 充电时间（小时）',1],
  ['child_anchors',4,'Child restraint anchorage points','儿童座椅固定点'],
  ['powered_child_lock',4,'Power child locks','电动儿童锁'],
  ['passenger_sensor',4,'Front passenger occupancy sensor','副驾乘员感应'],
  ['three_point_all',4,'Three-point belts at all positions','全车三点式安全带'],
  ['third_curtain',4,'Third-row curtain airbags','第三排侧气帘'],
  ['e_call',4,'Emergency call system','紧急呼叫系统'],
  ['speed_limiter',8,'Adjustable speed limiter','可调限速器'],
  ['highway_assist',8,'Highway driving assist','高速公路驾驶辅助'],
  ['lane_change_assist',8,'Lane change assist','变道辅助'],
  ['nav_cruise',8,'Navigation-based cruise control','基于导航的巡航控制'],
  ['stop_go',8,'Adaptive cruise with stop and go','自适应巡航跟停跟走'],
  ['lead_departure',8,'Leading vehicle departure alert','前车起步提醒'],
  ['ground_camera',8,'Ground view monitor','车底影像'],
  ['fingerprint',9,'Fingerprint authentication','指纹认证'],
  ['window_remote',9,'Remote window control','遥控车窗'],
  ['remote_boot',9,'Remote tailgate release','遥控尾门开启'],
  ['push_start',9,'Push-button start','一键启动'],
  ['configurable_autolock',9,'Configurable automatic locking','可设置自动锁车'],
  ['loaded_clearance_mm',6,'Ground clearance at full load (mm)','满载离地间隙（毫米）',1],
  ['max_climb_deg',6,'Maximum climbing angle (°)','最大爬坡角（度）',1],
  ['tub_opening_mm',6,'Load bed rear opening (mm)','货厢后开口宽度（毫米）',1],
  ['tub_top_length_mm',6,'Load bed length at top (mm)','货厢上沿长度（毫米）',1],
  ['towing_limit_kg',6,'Towing limit · braking unspecified (kg)','最大拖挂质量（制动条件未注明，千克）',1],
  ['hands_free_boot',6,'Hands-free powered tailgate','感应式电动尾门'],
  ['bedliner',6,'Load bed liner','货厢内衬'],
  ['bed_lights',6,'Load bed lighting','货厢照明'],
  ['rear_spoiler',6,'Rear spoiler','后扰流板'],
  ['tow_electrics',6,'Towing electrical preparation','拖车电路预留'],
  ['passenger_memory',10,'Front passenger seat memory','副驾座椅记忆'],
  ['third_headroom_mm',10,'Third-row headroom (mm)','第三排头部空间（毫米）',1],
  ['third_legroom_mm',10,'Third-row legroom (mm)','第三排腿部空间（毫米）',1],
  ['third_shoulder_mm',10,'Third-row shoulder room (mm)','第三排肩部空间（毫米）',1],
  ['driver_lumbar',10,'Driver lumbar adjustment','主驾腰部调节'],
  ['driver_massage',10,'Driver massage','主驾按摩'],
  ['passenger_massage',10,'Front passenger massage','副驾按摩'],
  ['driver_relax',10,'Driver relaxation seat','主驾舒享座椅'],
  ['relax_front',10,'Both front relaxation seats','前排双舒享座椅'],
  ['legrest_driver',10,'Driver leg rest','主驾腿托'],
  ['rear_recline',10,'Reclining second row','第二排靠背调节'],
  ['rear_slide',10,'Sliding second row','第二排前后调节'],
  ['reversible_seat',10,'Reversible second-row centre seat','第二排中间座椅可反向安装'],
  ['rear_remote_fold',10,'Second-row remote fold release','第二排远端放倒开关'],
  ['third_split',10,'Split-folding third row','第三排分比例放倒'],
  ['rear_table',10,'Rear passenger table','后排小桌板'],
  ['adjustable_headrests',10,'Height-adjustable headrests throughout','全车头枕高度可调'],
  ['adjustable_floor',10,'Adjustable cargo floor','行李厢地板高度调节'],
  ['underfloor_storage',10,'Underfloor luggage storage','行李厢地板下储物'],
  ['cargo_hooks',10,'Luggage hooks','行李厢挂钩'],
  ['cargo_net',10,'Luggage net','行李厢网兜'],
  ['glovebox_light',10,'Glovebox lighting','手套箱照明'],
  ['console_storage',10,'Centre console storage','中央控制台储物'],
  ['door_pockets',10,'Door storage pockets','车门储物槽'],
  ['front_tray',10,'Front storage tray','前排储物托盘'],
  ['front_fog',9,'Front fog lights','前雾灯'],
  ['puddle_lights',9,'Puddle lights','照地灯'],
  ['headlight_wash',9,'Headlight washers','大灯清洗'],
  ['welcome_lights',9,'Welcome lighting','迎宾灯光'],
  ['high_stop_light',9,'High-mounted stop lamp','高位刹车灯'],
  ['led_turn_lights',9,'LED indicators','LED 转向灯'],
  ['sequential_turn',9,'Sequential indicators','流水转向灯'],
  ['digital_mirror',9,'Digital rear-view mirror','流媒体内后视镜'],
  ['mirror_reverse',9,'Exterior mirrors dip in reverse','倒车后视镜下翻'],
  ['washer_warning',9,'Low washer fluid warning','玻璃水低液位提醒'],
  ['window_pinch',9,'Anti-trap window protection','车窗防夹'],
  ['rear_auto_windows',9,'One-touch rear windows','后排一键升降车窗'],
  ['solar_rear_glass',9,'Solar control rear glass','后排隔热玻璃'],
  ['front_diff_lock',7,'Front differential lock','前差速锁'],
  ['brake_prefill',7,'Brake pre-fill','制动预充压'],
  ['brake_pad_warning',7,'Brake pad wear indicator','刹车片磨损提醒'],
  ['gradient_acceleration',7,'Gradient acceleration control','坡道加速控制'],
  ['gradient_release',7,'Gradient release control','坡道起步制动释放控制'],
  ['access_height',7,'Automatic access height','自动上下车高度调节'],
  ['third_vents',10,'Third-row air vents','第三排空调出风口'],
  ['manual_ac',10,'Manual air conditioning','手动空调'],
  ['driver_only_air',10,'Driver-only climate mode','仅驾驶位空调模式'],
  ['front_socket',11,'Front 12 V socket','前排 12 伏电源接口'],
  ['front_usb_a',11,'Front USB-A port','前排 USB-A 接口'],
  ['led_cabin',11,'LED interior lighting','LED 车内照明'],
  ['footrest',11,'Driver footrest','主驾脚踏休息板'],
  ['sliding_visors',11,'Sliding sun visors','可滑动遮阳板'],
  ['dual_wireless',11,'Dual phone wireless charging','双手机无线充电'],
  ['bluetooth_connect',11,'Bluetooth connectivity','蓝牙连接'],
  ['bt_multi',11,'Bluetooth multi-connection','蓝牙多设备连接'],
  ['user_profiles',11,'Personalised driver profiles','个性化用户档案'],
  ['quiet_mode',11,'Quiet mode','安静模式'],
  ['speed_volume',11,'Speed-sensitive volume','音量随车速调节'],
  ['active_sound',11,'Active sound design','主动模拟声浪'],
  ['soundscape',11,'Nature sounds','自然环境音效'],
  ['shark_fin_antenna',11,'Shark fin antenna','鲨鱼鳍天线'],
  ['passenger_screen_in',11,'Passenger display (in)','副驾屏尺寸（英寸）',1],
  ['climate_zones',11,'Climate control zones','空调温区数',1],
  ['accel_160_s',2,'0–160 km/h (s)','0–160 公里/小时加速（秒）',1],
  ['accel_200_s',2,'0–200 km/h (s)','0–200 公里/小时加速（秒）',1],
  ['accel_80_120_s',2,'80–120 km/h (s)','80–120 公里/小时再加速（秒）',1],
  ['launch_kw',2,'Launch Control output (kW)','弹射起步功率（千瓦）',1],
  ['launch_nm',2,'Launch Control torque (Nm)','弹射起步扭矩（牛·米）',1],
  ['range_wltp_city_km',2,'EV range · WLTP city (km)','WLTP 城市纯电续航（公里）',1],
  ['pass_noise_dba',2,'Pass-by noise (dB(A))','加速行驶车外噪声（分贝 A）',1],
  ['adblue_l',2,'AdBlue tank (L)','尿素箱容积（升）',1],
  ['engine_start_stop',2,'Automatic engine stop/start','发动机自动启停'],
  ['ac_11_hours',3,'0–100% on 11 kW AC (h)','11 千瓦交流 0–100% 充电时间（小时）',1],
  ['ac_22_hours',3,'0–100% on 22 kW AC (h)','22 千瓦交流 0–100% 充电时间（小时）',1],
  ['dc_400v_minutes',3,'10–80% on 400 V DC (min)','400 伏直流 10–80% 充电时间（分钟）',1],
  ['doors',6,'Doors','车门数',1],
  ['unladen_kg',6,'Unladen mass (kg)','空载质量（千克）',1],
  ['unladen_din_kg',6,'Unladen mass · DIN (kg)','DIN 空载质量（千克）',1],
  ['unladen_eu_kg',6,'Unladen mass · EU (kg)','欧盟标准空载质量（千克）',1],
  ['width_mirrors_mm',6,'Width with mirrors (mm)','含外后视镜车宽（毫米）',1],
  ['width_folded_mm',6,'Width with mirrors folded (mm)','后视镜折叠后车宽（毫米）',1],
  ['front_overhang_mm',6,'Front overhang (mm)','前悬长度（毫米）',1],
  ['rear_overhang_mm',6,'Rear overhang (mm)','后悬长度（毫米）',1],
  ['max_payload_kg',6,'Maximum payload across options (kg)','不同选装配置下最大载重（千克）',1],
  ['static_roof_kg',6,'Static roof load (kg)','静态车顶载荷（千克）',1],
  ['load_length_front_mm',10,'Luggage length behind front seats (mm)','前排座椅后行李厢长度（毫米）',1],
  ['load_length_rear_mm',10,'Luggage length behind rear seats (mm)','后排座椅后行李厢长度（毫米）',1],
  ['load_height_mm',10,'Luggage compartment height (mm)','行李厢高度（毫米）',1],
  ['load_width_mm',10,'Maximum luggage width (mm)','行李厢最大宽度（毫米）',1],
  ['load_arch_width_mm',10,'Load width between wheel arches (mm)','轮拱间载物宽度（毫米）',1],
  ['load_sill_mm',10,'Loading sill height (mm)','装载门槛高度（毫米）',1],
  ['boot_upper_mm',10,'Boot opening · upper width (mm)','尾门开口上部宽度（毫米）',1],
  ['boot_middle_mm',10,'Boot opening · middle width (mm)','尾门开口中部宽度（毫米）',1],
  ['boot_lower_mm',10,'Boot opening · lower width (mm)','尾门开口下部宽度（毫米）',1],
  ['steering_ratio',7,'Steering ratio','转向传动比',1],
  ['front_disc_thickness_mm',7,'Front disc thickness (mm)','前制动盘厚度（毫米）',1],
  ['rear_disc_thickness_mm',7,'Rear disc thickness (mm)','后制动盘厚度（毫米）',1],
  ['gear_7_ratio',7,'Seventh gear ratio','七挡传动比',1],
  ['gear_8_ratio',7,'Eighth gear ratio','八挡传动比',1],
  ['drive_modes',7,'Drive mode selection','驾驶模式选择'],
  ['progressive_steering',7,'Progressive steering','渐进式转向'],
  ['rear_diff_lock',7,'Rear differential lock','后桥差速锁'],
  ['electronic_diff_lock',7,'Electronic differential lock','电子差速锁'],
  ['trailer_brake_controller',7,'Trailer brake controller','拖车制动控制器'],
  ['heated_windscreen',9,'Heated windscreen','前风挡加热'],
  ['matrix_headlights',9,'Matrix headlights','矩阵式大灯'],
  ['steering_emergency',8,'Emergency steering assist','紧急转向辅助'],
  ['park_assist',8,'Automated parking','自动泊车'],
  ['warranty_years',1,'Private new-car warranty (years)','私用新车基础保修（年）',1],
  ['warranty_unlimited_km',1,'Private use · mileage limit','私用新车保修里程限制'],
  ['warranty_km',1,'Private new-car warranty limit (km)','私用新车保修上限（公里）',1],
  ['paint_warranty_years',1,'Paint warranty (years)','漆面保修（年）',1],
  ['aux_warranty_years',1,'12 V battery warranty (years)','12 伏电池保修（年）',1],
  ['battery_warranty_years',1,'Traction battery warranty (years)','动力电池保修（年）',1],
  ['battery_warranty_km',1,'Traction battery warranty limit (km)','动力电池保修上限（公里）',1],
  ['retention_pct',1,'Capacity warranty threshold (%)','电池容量保障门槛（%）',1],
  ['retention_years',1,'Capacity cover period (years)','电池容量保障期（年）',1],
  ['retention_km',1,'Capacity cover limit (km)','电池容量保障上限（公里）',1],
  ['roadside_included',1,'Initial roadside assistance','随新车提供道路救援'],
  ['roadside_years',1,'Included roadside assistance (years)','随车道路救援期（年）',1],
  ['rust_warranty_years',1,'Rust perforation warranty (years)','车身锈穿保修（年）',1],
  ['service_months',1,'Service interval (months)','常规保养间隔（月）',1],
  ['service_km',1,'Service interval (km)','常规保养间隔（公里）',1],
  ['engine_code',2,'Engine code','发动机型号'],
  ['dc_100_minutes',3,'10–80% on 100 kW DC (min)','100 千瓦直流桩 10–80% 充电时间（分钟）',1],
  ['dc_300_minutes',3,'10–80% on 300 kW DC (min)','300 千瓦直流桩 10–80% 充电时间（分钟）',1],
  ['airbag_count',4,'SRS airbag count','安全气囊数量',1],
  ['seat_cushion_airbag',4,'Seat cushion airbag','座椅坐垫气囊'],
  ['ebd',4,'Electronic brake-force distribution','电子制动力分配'],
  ['brake_assist',4,'Emergency brake assist','紧急制动辅助'],
  ['emergency_stop_signal',4,'Emergency stop signal','紧急制动警示灯'],
  ['roll_stability',4,'Roll stability control','防侧翻控制'],
  ['traction_control',4,'Traction control','牵引力控制'],
  ['cornering_brake',4,'Cornering brake control','弯道制动控制'],
  ['rear_occupant_reminder',4,'Rear seat reminder','后排乘员提醒'],
  ['driver_monitoring',8,'Driver monitoring','驾驶员监测'],
  ['driver_recognition',8,'Driver recognition','驾驶员身份识别'],
  ['lane_warning',8,'Lane departure warning','车道偏离预警'],
  ['road_departure',8,'Road departure mitigation','道路偏离抑制'],
  ['forward_warning',8,'Forward collision warning','前方碰撞预警'],
  ['rear_collision_monitor',8,'Rear collision monitor','后方碰撞监测'],
  ['traffic_jam_assist',8,'Traffic jam assist','拥堵辅助'],
  ['offroad_cruise',8,'Off-road cruise control','越野巡航'],
  ['wade_sensor',8,'Wade sensing','涉水深度监测'],
  ['tow_assist',8,'Trailer manoeuvring assist','拖车操控辅助'],
  ['front_sensors',8,'Front parking sensors','前驻车雷达'],
  ['intrusion_sensor',9,'Intrusion sensor','入侵传感器'],
  ['walk_away_lock',9,'Walk-away auto lock','离车自动锁止'],
  ['flush_handles',9,'Deployable flush handles','隐藏式弹出门把手'],
  ['remote_lights_horn',9,'Remote lights and horn','远程闪灯鸣笛'],
  ['vehicle_locator',9,'Vehicle location service','车辆位置查询'],
  ['geofence_alert',9,'Geofence alerts','电子围栏提醒'],
  ['tub_length_mm',6,'Load bed length (mm)','皮卡货厢长度（毫米）',1],
  ['tub_width_mm',6,'Load bed width (mm)','皮卡货厢宽度（毫米）',1],
  ['tub_depth_mm',6,'Load bed depth (mm)','皮卡货厢深度（毫米）',1],
  ['boot_folded_window_l',10,'Rear seats down to window line (L)','后排放倒至窗线容积（升）',1],
  ['front_headroom_mm',10,'Front headroom (mm)','前排头部空间（毫米）',1],
  ['rear_headroom_mm',10,'Rear headroom (mm)','后排头部空间（毫米）',1],
  ['front_legroom_mm',10,'Front legroom (mm)','前排腿部空间（毫米）',1],
  ['rear_legroom_mm',10,'Rear legroom (mm)','后排腿部空间（毫米）',1],
  ['front_shoulder_mm',10,'Front shoulder room (mm)','前排肩部空间（毫米）',1],
  ['rear_shoulder_mm',10,'Rear shoulder room (mm)','后排肩部空间（毫米）',1],
  ['front_hip_mm',10,'Front hip room (mm)','前排臀部空间（毫米）',1],
  ['rear_hip_mm',10,'Rear hip room (mm)','后排臀部空间（毫米）',1],
  ['cargo_cover',10,'Loadspace cover','行李厢遮物帘'],
  ['cargo_partition',10,'Loadspace partition net','行李厢隔离网'],
  ['cargo_socket',10,'Loadspace 12 V socket','行李厢 12 伏电源'],
  ['cargo_light',10,'Loadspace lighting','行李厢照明'],
  ['cargo_tie_downs',10,'Luggage tie-downs','行李固定装置'],
  ['lockable_glovebox',10,'Lockable glovebox','可上锁手套箱'],
  ['led_tail_lights',9,'LED tail lights','LED 尾灯'],
  ['rear_fog',9,'Rear fog lights','后雾灯'],
  ['headlamp_level',9,'Automatic headlamp levelling','大灯高度自动调节'],
  ['steering_responsive_headlights',9,'Steering-responsive headlights','转向随动大灯'],
  ['one_touch_signal',9,'One-touch turn signal','轻触式转向灯'],
  ['driver_mirror_dimming',9,'Auto-dimming driver mirror','驾驶员侧外后视镜自动防眩目'],
  ['electric_mirrors',9,'Power adjustable mirrors','电动调节外后视镜'],
  ['winter_wipers',9,'Winter wiper park position','雨刷冬季停放位置'],
  ['adaptive_damping',7,'Adaptive damping','自适应减振'],
  ['air_suspension',7,'Air suspension','空气悬架'],
  ['dual_range',7,'Two-speed transfer case','双速分动箱'],
  ['low_range_ratio',7,'Low-range reduction ratio','低速四驱减速比',1],
  ['low_traction_launch',7,'Low traction launch','低附着路面起步辅助'],
  ['power_steering_column',7,'Power adjustable steering column','方向盘电动调节'],
  ['gear_1_ratio',7,'First gear ratio','一挡传动比',1],
  ['gear_2_ratio',7,'Second gear ratio','二挡传动比',1],
  ['gear_3_ratio',7,'Third gear ratio','三挡传动比',1],
  ['gear_4_ratio',7,'Fourth gear ratio','四挡传动比',1],
  ['gear_5_ratio',7,'Fifth gear ratio','五挡传动比',1],
  ['gear_6_ratio',7,'Sixth gear ratio','六挡传动比',1],
  ['alloy_wheels',7,'Alloy wheels','合金轮毂'],
  ['locking_wheel_nuts',7,'Locking wheel nuts','防盗轮毂螺母'],
  ['air_purifier',10,'Cabin air purification','车载空气净化'],
  ['air_quality_sensor',10,'Air quality sensor','空气质量传感器'],
  ['outside_temp',10,'Outside temperature display','车外温度显示'],
  ['screen_in',11,'Centre touchscreen (in)','中控触摸屏尺寸（英寸）',1],
  ['cluster_in',11,'Driver information display (in)','驾驶信息屏尺寸（英寸）',1],
  ['lcd_cluster_in',11,'Digital instrument cluster (in)','液晶仪表尺寸（英寸）',1],
  ['usb_a_count',11,'USB-A ports','USB-A 接口数量',1],
  ['usb_c_count',11,'USB-C ports','USB-C 接口数量',1],
  ['rear_reading_lights',11,'Rear reading lights','后排阅读灯'],
  ['connect_included_years',11,'Connected service included (years)','车联网随车服务期（年）',1],
  ['paint_families',9,'Exterior colour family','外观色系'],
  ['combustion_fuel',2,'Hybrid engine fuel','混动车发动机燃料'],
  ['hybrid_architecture',2,'Hybrid architecture','混动架构'],
  ['motor_count',2,'Drive motor count','驱动电机数量',1],
  ['turbo_count',2,'Turbocharger count','涡轮增压器数量',1],
  ['mild_hybrid_v',2,'Mild hybrid voltage (V)','轻混系统电压（伏）',1],
  ['roof_load_kg',6,'Roof load (kg)','车顶载荷（千克）',1],
  ['motor_type',2,'Motor type','驱动电机类型'],
  ['launch_month',0,'Launch month','上市月份'],
  ['cylinder_layout',2,'Cylinder arrangement','气缸排列'],
  ['valve_train',2,'Valve train','配气机构'],
  ['valve_count',2,'Valves','气门总数',1],
  ['fuel_injection',2,'Fuel injection','供油方式'],
  ['engine_power_rpm_min',2,'Peak power at (rpm)','最大功率转速（起始，转/分）',1],
  ['engine_power_rpm_max',2,'Peak power band ends (rpm)','最大功率转速上限（转/分）',1],
  ['engine_torque_rpm_min',2,'Peak torque at (rpm)','最大扭矩转速（起始，转/分）',1],
  ['engine_torque_rpm_max',2,'Peak torque band ends (rpm)','最大扭矩转速上限（转/分）',1],
  ['min_ron',2,'Petrol octane (RON)','汽油标号（RON）',1],
  ['emissions_standard',2,'Emissions standard','排放标准'],
  ['fuel_charge_sustaining_l_100km',2,'Charge sustaining (L/100 km)','保电工况百公里油耗（升）',1],
  ['fuel_low_charge_l_100km',2,'Low charge (L/100 km)','低电量百公里油耗（升）',1],
  ['range_nedc_km',2,'EV range · NEDC (km)','NEDC 纯电续航（公里）',1],
  ['range_wltp_km',2,'EV range · WLTP (km)','WLTP 纯电续航（公里）',1],
  ['front_motor_kw',2,'Front motor (kW)','前电机功率（千瓦）',1],
  ['front_motor_nm',2,'Front motor (Nm)','前电机扭矩（牛米）',1],
  ['battery_type',2,'Traction battery chemistry','动力电池类型'],
  ['cell_format',2,'Cell format','电芯封装形式'],
  ['battery_mass_kg',2,'Traction battery weight (kg)','动力电池重量（千克）',1],
  ['battery_ah',2,'Traction battery (Ah)','动力电池容量（安时）',1],
  ['aux_ah',2,'12 V battery (Ah)','12 伏辅助电池容量（安时）',1],
  ['ac_port',3,'AC connector','交流充电接口'],
  ['dc_port',3,'DC connector','直流充电接口'],
  ['port_location',3,'Charge port location','充电口位置'],
  ['ac_single_kw',3,'Single-phase AC (kW)','单相交流充电功率（千瓦）',1],
  ['dc_50_minutes',3,'10–80% on 50 kW DC (min)','50 千瓦直流桩 10–80% 充电时间（分钟）',1],
  ['dc_350_minutes',3,'10–80% on 350 kW DC (min)','350 千瓦直流桩 10–80% 充电时间（分钟）',1],
  ['battery_preheat',3,'Battery preheating','电池预热'],
  ['scheduled_charging',3,'Scheduled charging','预约充电'],
  ['charge_indicator',3,'External charge indicator','车外充电状态指示灯'],
  ['utility_mode',3,'Utility mode','驻车用电模式'],
  ['v2l_kw',3,'V2L output (kW)','对外放电功率（千瓦）',1],
  ['v2l_socket',3,'Cabin V2L socket','车内交流放电插座'],
  ['v2l_adaptor',3,'External V2L adaptor','车外放电转接器'],
  ['front_track_mm',6,'Front track (mm)','前轮距（毫米）',1],
  ['rear_track_mm',6,'Rear track (mm)','后轮距（毫米）',1],
  ['unladen_clearance_mm',6,'Unladen clearance (mm)','空载离地间隙（毫米）',1],
  ['wading_mm',6,'Wading depth (mm)','涉水深度（毫米）',1],
  ['approach_deg',6,'Approach angle (°)','接近角（度）',1],
  ['departure_deg',6,'Departure angle (°)','离去角（度）',1],
  ['breakover_deg',6,'Breakover angle (°)','纵向通过角（度）',1],
  ['payload_kg',6,'Payload (kg)','有效载荷（千克）',1],
  ['gcm_kg',6,'Gross combination mass (kg)','最大组合总质量（千克）',1],
  ['front_gawr_kg',6,'Front axle rating (kg)','前轴额定载荷（千克）',1],
  ['rear_gawr_kg',6,'Rear axle rating (kg)','后轴额定载荷（千克）',1],
  ['towball_kg',6,'Max towball download (kg)','拖车球最大垂直载荷（千克）',1],
  ['roof_rails',6,'Roof rails','车顶行李架'],
  ['gear_count',7,'Forward gears','前进挡数',1],
  ['final_drive_ratio',7,'Final drive ratio','主减速比',1],
  ['reverse_ratio',7,'Reverse gear ratio','倒挡传动比',1],
  ['steering_assist',7,'Steering assistance','转向助力'],
  ['steering_turns',7,'Steering turns lock to lock','方向盘锁止到锁止圈数',1],
  ['front_brake_type',7,'Front brakes','前制动器类型'],
  ['rear_brake_type',7,'Rear brakes','后制动器类型'],
  ['brake_by_wire',7,'Brake by wire','线控制动'],
  ['shift_wire',7,'Electronic gear selector','电子换挡'],
  ['shift_paddles',7,'Paddle shifters','方向盘换挡拨片'],
  ['regen_paddles',7,'Regeneration control paddles','动能回收拨片'],
  ['smart_regen',7,'Smart regenerative braking','智能动能回收'],
  ['single_pedal',7,'One-pedal driving','单踏板驾驶'],
  ['spare_type',7,'Spare wheel or repair kit','备胎或补胎方案'],
  ['hill_start',4,'Hill start assist','上坡辅助'],
  ['hill_descent',4,'Downhill brake control','陡坡缓降'],
  ['trailer_stability',4,'Trailer stability assist','拖车稳定辅助'],
  ['vsm',4,'Vehicle stability management','车辆稳定管理系统'],
  ['impact_unlock',4,'Unlock on impact','碰撞自动解锁'],
  ['door_warning',4,'Door open warning','车门未关提醒'],
  ['belt_warning_all',4,'All-seat belt reminders','全车安全带未系提醒'],
  ['seatbelt_adjust',4,'Height-adjustable front belts','前排安全带高度调节'],
  ['front_pretension',4,'Front belt pretensioners with load limiters','前排预紧限力式安全带'],
  ['side_impact_beams',4,'Front and rear door beams','前后车门防撞梁'],
  ['steering_vibration',8,'Steering wheel haptic alerts','方向盘振动提醒'],
  ['speed_lock',9,'Speed-sensitive locking','行车自动落锁'],
  ['immobiliser',9,'Engine immobiliser','电子防盗锁止'],
  ['alarm',9,'Burglar alarm','防盗报警器'],
  ['turn_mirrors',9,'Mirror turn indicators','外后视镜转向灯'],
  ['follow_home',9,'Headlight escort','大灯延时关闭'],
  ['dimming_mirror',9,'Auto-dimming interior mirror','内后视镜自动防眩目'],
  ['folding_mirrors',9,'Power folding mirrors','外后视镜电动折叠'],
  ['power_windows',9,'Front and rear power windows','前后电动车窗'],
  ['front_auto_windows',9,'Front one-touch safety windows','前排一键升降防夹车窗'],
  ['acoustic_windscreen',9,'Acoustic windscreen','隔音前风挡'],
  ['solar_front_glass',9,'Solar glass, front','前排隔热玻璃'],
  ['rear_defrost',9,'Heated rear window','后窗除霜'],
  ['rear_wiper',9,'Rear wiper and washer','后雨刷及洗涤器'],
  ['frunk_l',10,'Front luggage compartment (L)','前备箱容积（升）',1],
  ['split_rear',10,'60:40 folding rear seat','后排座椅 6:4 放倒'],
  ['second_armrest',10,'Rear centre armrest','后排中央扶手'],
  ['storage_armrest',10,'Front centre armrest','前排中央扶手'],
  ['seat_pockets',10,'Front seatback pockets','前排座椅背袋'],
  ['air_defog',10,'Automatic windscreen defogging','前风挡自动除雾'],
  ['sports_pedals',11,'Alloy sports pedals','合金运动踏板'],
  ['vanity_lights',11,'Illuminated vanity mirrors','化妆镜照明'],
  ['ambient_lights',11,'Ambient lighting','车内氛围灯'],
  ['ota',11,'Over-the-air updates','OTA 远程升级'],
  ['audio_controls',11,'Steering wheel audio controls','方向盘音响控制'],
  ['voice_control',11,'Voice recognition','语音识别'],
  ['radio',11,'AM/FM radio','AM/FM 收音机'],
  ['front_usb_c',11,'Front USB-C charging','前排 USB-C 充电'],
  ['rear_usb_c',11,'Second-row USB-C charging','第二排 USB-C 充电'],
  ['paint_colours',9,'Exterior colours','车漆颜色'],
  ['paint_fees',1,'Paint surcharges (AUD)','车漆加价（澳元）'],
  ['boot_method',6,'Boot measurement method','行李厢测量标准'],
  ['large_screen',11,'Large screen (CarFitt classification)','大屏（CarFitt 分类）'],
  ['sales_region_note',1,'Regional sales restrictions','地区销售限制'],
  ['ancap_status',4,'ANCAP report status','ANCAP 报告状态'],
  ['ancap_scope',4,'ANCAP applicability','ANCAP 适用版本'],
  ['ancap_period',4,'ANCAP build dates / expiry','ANCAP 生产起始月及评级到期月'],
  ['ancap_result',4,'All-variant ANCAP report (year and stars)','ANCAP 全系报告（年份及星级）'],
  ['vehicle_warranty',1,'Vehicle warranty','整车保修'],
  ['battery_warranty',1,'Battery warranty','电池保修'],
  ['parking_brake',7,'Electronic parking brake','电子驻车制动'],
  ['connected_camera',8,'Connected camera','联网摄像头'],
  ['event_camera',8,'Event camera','事件记录摄像头'],
  ['remote_climate',9,'Remote climate control','远程空调'],
  ['mobile_key',9,'Mobile key (technology unspecified)','手机钥匙（技术未注明）'],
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
  ['drag_cd_digital',6,'Cd with optional digital mirrors','选装电子后视镜风阻系数',1],
  ['turn_radius_m',7,'Turning radius (m)','转弯半径（米）',1],
  ['rear_steer',7,'Rear-wheel steering','后轮转向'],
  ['city_noa',8,'City NOA incl. subscriptions','城市 NOA（含订阅）'],
  ['noa_status',8,'City NOA · AU status','城市领航 · 澳洲状态'],
  ['noa_system',8,'City NOA system','城市领航系统'],
  ['noa_monthly',8,'City NOA per month (AUD)','城市领航月费（澳元）',1],
  ['noa_sources',8,'City NOA references','城市领航核验渠道'],
  ['noa_ai',8,'AI.Cars · review scope','AI.Cars · 评测范围'],
  ['app_control',9,'Remote app control','手机远程控制'],
  ['phone_key',9,'Bluetooth or UWB key','手机蓝牙或 UWB 钥匙'],
  ['mirror_memory',9,'Mirror memory','外后视镜记忆'],
  ['sentry',4,'Sentry mode','哨兵模式'],
  ['pressure_display',7,'Tyre pressure display','胎压显示'],
  ['vehicle_fridge',10,'Integrated fridge','车载冰箱'],
  ['magnetic_mount',10,'Magnetic accessory mounts','可磁吸点位'],
  ['powered_threaded_port',10,'Powered threaded mounts','螺纹供电接口'],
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
  ['remote_start',9,'Remote start','远程启动'],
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
  ['min_kerb_kg',6,'Min kerb weight (kg)','最小整备质量（千克）',1],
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
  ['auto_hold',7,'Auto hold','自动驻车'],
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
const exclusions = {
  exclude_make:{en:'Exclude makes',zh:'排除品牌',field:'make'},
  exclude_rear:{en:'Exclude rear torsion beam',zh:'排除后悬架扭力梁',field:'rear_axle'}
};
Object.assign(byKey,exclusions);
// Keep the shared IDs but use AU defaults and AUD list prices.
const coreRules = [
  ['energy_type','powertrain',0,'choice',['BEV']],
  ['vehicle_length','length_mm',0,'range',['','5000'],false],
  ['vehicle_height','height_mm',0,'range',['','1600']],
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
  ['vehicle_fridge','vehicle_fridge',2,'feature',null,false],
  ['magnetic_mount','magnetic_mount',2,'feature',null,false],
  ['powered_threaded_port','powered_threaded_port',2,'feature',null,false],
  ['rain_sensor_wiper','rain_sensor',2],
  ['auto_headlight','auto_lights',2],
  ['bev_heat_pump','bev_heat_pump',2]
].map(([id,key,section,kind='feature',values,enabled=true]) => ({id,key,section,kind,values,enabled}));
const coreByKey = new Map(coreRules.map(c => [c.key,c]));
const filterLayout=CarsCore.filterLayout('exclude_make',id=>
  id==='exclude_make' ? id : coreRules.find(c=>c.id===id)?.key);

function requiredFilters(filters,dataset) {
  if (dataset!=='specs') return filters;
  return CarsCore.enforceRequired(filters,['remote_start'],()=>coreRule(coreByKey.get('remote_start')));
}
const availableEquipment=new Set(['remote_start','vehicle_fridge','magnetic_mount','powered_threaded_port']);
function coreRule(c) {
  if (availableEquipment.has(c.key)) return {op:'any',values:['Standard','Optional'],core:true};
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
  if (availableEquipment.has(condition.key)) {
    return values.length>0 && values.every(v=>['Standard','Optional'].includes(v));
  }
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
  isCondition: (_, key, rule) => rule.core && (coreByKey.has(key) || Object.hasOwn(exclusions,key)),
  applicable,
  valuesOf: (item, key) => item.values[exclusions[key]?.field || key],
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
    if (key==='exclude_rear') return !!values && values.every(v=>!/(?:torsion|twist)[ -]?beam|扭力梁/i.test(v));
    if (key==='exclude_make') return !!values && values.every(v=>!rule.values.includes(v));
    if (values && rule.op === 'any') {
      return matchesCoreSelection(coreByKey.get(key), values, rule.values);
    }
    return !exceedsBudget(item, key, rule) && filterField(item, key, rule);
  }
};
const chargingKeys = new Set(['window','from_pct','to_pct','minutes','charger_kw','charger_v','added_km','charge']);
const cycleKeys = new Set(['test_cycle','range_km','fuel_l_100km','energy_kwh_100km']);
function chargeScope(s) {
  return valid(s.from_pct) && valid(s.to_pct) ? s.from_pct+'–'+s.to_pct+'%' : s.window || '';
}
function pairedRules(rules) {
  const active=rules.filter(([,r])=>r.op!=='missing' && r.op!=='excludes');
  const charge=active.filter(([k])=>chargingKeys.has(k));
  const cycle=active.filter(([k])=>cycleKeys.has(k));
  return [charge,cycle.some(([k])=>k==='test_cycle') ? cycle : []].filter(g=>g.length>1);
}
function assess(item, rules, groups=pairedRules(rules)) {
  if (!groups.length) return CarsCore.assessConditions(item,rules,conditionChecks);
  // A measurement and its context must be attested together by one local source.
  const remaining=new Map(rules);
  for (const group of groups) {
    const coherent=localFacts(item.row).some(({specs})=>group.every(([key,r])=>
      valid(specs[key]) && filterField({values:{[key]:[specs[key]]}},key,r)));
    if (!coherent) return null;
    for (const [key] of group) remaining.delete(key);
  }
  const result=CarsCore.assessConditions(item,remaining,conditionChecks);
  if (result) result.checked+=groups.flat().filter(([,r])=>r.core).length;
  return result;
}
const options = {
  any:['Any selected','任选其一'], range:['Range','范围'], contains:['Contains','包含'],
  excludes:['Does not contain','不包含'], equals:['Equals','等于'], present:['Has value','有有效值'],
  missing:['Unknown','缺失值']
};
function priceField(specs) {
  if (specs.price_basis==='msrp_excl_on_roads') return 'msrp';
  if (['drive_away','drive_away_estimate'].includes(specs.price_basis)) return 'drive';
}
function hasStandardPhoneKeyType(types) {
  return keyMembers(types).some(v=>/^(Bluetooth|UWB digital) key$/i.test(v));
}
function entries(row, key, catalogue, observations=localFacts(row)) {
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
    if (key==='city_noa' && ['Conflicting evidence','HW3 rollout unconfirmed','Hardware unverified','Needs review'].includes(review.noa_status)) return [];
    if (valid(review[key])) return Array.isArray(review[key]) ? review[key] : [review[key]];
    if (key!=='city_noa') return [];
  }
  if (key === 'source') return uniq(row.observations.map(o=>catalogue.sources[o.source].name));
  return uniq(observations.flatMap(({specs:s}) => {
    if (key === 'msrp' || key === 'drive') return priceField(s)===key ? s.price_aud : [];
    if (key === 'key_types') return keyMembers(s.key_types);
    if (key === 'paint_colours' || key === 'paint_fees' || key === 'paint_families') return s[key]?.split(' | ') || [];
    if (key === 'phone_key' && s.phone_key === undefined) {
      return hasStandardPhoneKeyType(s.key_types) ? 'Standard' : [];
    }
    return s[key];
  }).filter(valid));
}
function fieldCount(row) {
  return CarsCore.countReportedFields(localFacts(row), {
    fieldsOf: observation => observation.specs,
    isPresent: valid,
    keyOf: key => key.startsWith('da_') ? 'regional_price' : key
  });
}
function indexRow(row, catalogue, current=beijingMonth(), months) {
  row=localVariant(row);
  const observations=localFacts(row);
  const values = {}, search = [];
  for (const f of definitions) {
    const items = entries(row, f.key, catalogue,observations);
    values[f.key] = items;
    for (const item of items) search.push(...words(f.key,item));
  }
  const onSale=!row.fuels && rowIsOnSale(row,current,catalogue,months);
  return {row, values, onSale, audit:row.fuels ? null : auditFields(observations), search:norm(search.join(' '))};
}
function filterField(item, key, rule) {
  const values = item.values[key];
  if (rule.op === 'present') return values.length > 0;
  if (rule.op === 'missing') return !values.length;
  if (rule.op === 'range') return CarsCore.withinBounds(values, rule.min, rule.max);
  if (rule.op === 'any') {
    const raw = key === 'key_types' ? localFacts(item.row).map(o => o.specs.key_types) : [];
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
function sortValue(item,level) {
  const values=item.values[level.field];
  if (!level.priority?.length || values.length<2) return values[0];
  const tags=values.map(v=>words(level.field,v).filter(valid).map(norm));
  for (const t of level.priority) {
    const i=tags.findIndex(labels=>labels.includes(t));
    if (i>=0) return values[i];
  }
  return values[0];
}
const compareRows = CarsCore.compareByValue(
  sortValue,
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
    if (config.saleScope==='onSale' && !original.row.fuels && !original.onSale) continue;
    const item = subsetFleet(original,config.filters);
    if (item && terms.every(term => item.search.includes(term))) yield item;
  }
}
function classifyRows(source, config) {
  const rules = Object.entries(config.filters);
  const groups=pairedRules(rules);
  const {exact: filtered, review, gaps} = CarsCore.partitionMatches(
    searchCandidates(source, config), item => assess(item, rules,groups)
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
function withoutKeys(filters,keys) {
  return Object.fromEntries(Object.entries(filters).filter(([k])=>!keys.includes(k)));
}
function relaxFilters(keys) {
  if (view==='specs') keys=keys.filter(k=>k!=='remote_start');
  if (!keys.length) return;
  relaxationHistory.push(state.filters);
  state.filters=withoutKeys(state.filters,keys);
  startOver();
  redraw();
}
function explainFilters(source,config) {
  const rules=Object.entries(config.filters);
  const groups=pairedRules(rules);
  const details=rules.map(([key,rule])=>({key,rule,failed:0,missing:0,gain:0}));
  const near=[];
  let total=0;
  for (const item of searchCandidates(source,config)) {
    total++;
    const failed=[],missing=[];
    for (const d of details) {
      const result=CarsCore.assessConditions(item,[[d.key,d.rule]],conditionChecks);
      if (!result) { d.failed++; failed.push(d.key); }
      else if (result.pending.length) { d.missing++; missing.push(d.key); }
    }
    // A scoped measurement can match even when the unscoped range would not.
    const scoped=groups.length && assess(item,rules,groups);
    if (scoped && !scoped.pending.length) continue;
    const deficits=[...failed,...missing];
    if (!groups.length && !deficits.length) continue;
    if (groups.length) {
      for (const d of details) {
        const result=assess(item,rules.filter(([k])=>k!==d.key));
        if (result && !result.pending.length) d.gain++;
      }
    } else if (deficits.length===1) details.find(d=>d.key===deficits[0]).gain++;
    if (deficits.length>0 && deficits.length<rules.length) near.push({item,failed,missing});
  }
  details.sort((a,b)=>b.gain-a.gain || (b.missing+b.failed)-(a.missing+a.failed));
  // Show a near-complete vehicle with no disqualifier before a known failure.
  // A sparse listing does not outrank a car with actual measurements.
  const pendingOnly=x=>!x.failed.length && x.missing.length<=3 && x.missing.length*2<rules.length;
  near.sort((a,b)=>Number(pendingOnly(b))-Number(pendingOnly(a)) ||
    a.missing.length+a.failed.length-b.missing.length-b.failed.length || a.failed.length-b.failed.length);
  return {total,details,near:near.slice(0,5)};
}
// Match the public crawl_cars page hierarchy, retaining AU field names and units.
const hierarchy = [
  ['Basic information','基本信息',[
    ['Vehicle identity','车型身份','trim make model model_year grade body seats coverage count source sources launch_month'],
    ['Pricing','价格与销售','msrp drive price_basis price_location ex_lct_aud service_5yr_aud da_nsw da_vic da_qld da_wa da_sa da_tas da_act da_nt'],
    ['Paint & availability','车漆与地区','paint_colours paint_families paint_fees sales_region_note'],
    ['Warranty','保修条件','vehicle_warranty warranty_years warranty_unlimited_km warranty_km paint_warranty_years rust_warranty_years aux_warranty_years'],
    ['Battery cover','动力电池保障','battery_warranty battery_warranty_years battery_warranty_km retention_pct retention_years retention_km'],
    ['Scheduled service and assistance','保养与救援','service_months service_km roadside_included roadside_years']]],
  ['Powertrain','动力参数',[
    ['Acceleration','加速性能','accel_s accel_160_s accel_200_s accel_80_120_s'],['Range','续航里程','range_km test_cycle range_nedc_km range_wltp_km range_wltp_city_km'],
    ['Top speed','最高车速','top_kmh'],['Energy type','动力与能源','powertrain combustion_fuel hybrid_architecture mild_hybrid_v'],
    ['Engine','发动机','displacement_cc cylinders engine_l turbo turbo_count power_hp bore_mm stroke_mm compression engine_kw torque_nm cylinder_layout valve_train valve_count fuel_injection engine_power_rpm_min engine_power_rpm_max engine_torque_rpm_min engine_torque_rpm_max engine_code engine_oil_l coolant_l'],
    ['Motors & output','电机及系统功率','power_kw motor_type motor_count motor_kw motor_nm rear_motor_kw gross_kwh usable_kwh rear_motor_nm system_kw system_nm battery_kwh battery_v front_motor_kw front_motor_nm battery_type cell_format battery_mass_kg battery_ah aux_ah launch_kw launch_nm'],
    ['Efficiency','能耗与排放','fuel_l_100km urban_l extra_l tank_l co2 energy_kwh_100km min_ron emissions_standard fuel_charge_sustaining_l_100km fuel_low_charge_l_100km pass_noise_dba adblue_l engine_start_stop'],
    ['Charging','充电','minutes window from_pct ac_kw dc_kw v2l to_pct charger_kw charger_v added_km charge ac_port dc_port port_location ac_single_kw dc_50_minutes dc_350_minutes battery_preheat scheduled_charging charge_indicator utility_mode v2l_kw v2l_socket v2l_adaptor dc_100_minutes dc_300_minutes ac_11_hours ac_22_hours dc_400v_minutes ac_7_hours']]],
  ['Driver assistance','辅助/操控',[
    ['Intelligent driving','智能驾驶','city_noa noa_status noa_system noa_monthly noa_sources noa_ai adaptive_cruise lane_keep lane_follow blind_assist blind_detect speed_assist fatigue_alert cabin_camera steering_vibration driver_monitoring driver_recognition lane_warning road_departure forward_warning rear_collision_monitor traffic_jam_assist offroad_cruise wade_sensor tow_assist steering_emergency speed_limiter highway_assist lane_change_assist nav_cruise stop_go lead_departure cruise_control traffic_sign front_cross intersection_assist'],
    ['Safety & braking','安全与制动辅助','sentry pressure_display tpms pedestrian_aeb aeb abs esc multi_brake rear_cross reverse_brake exit_warning child_lock isofix front_airbags side_airbags curtain centre_airbag knee_airbag hill_start hill_descent trailer_stability vsm impact_unlock door_warning belt_warning_all seatbelt_adjust front_pretension side_impact_beams airbag_count seat_cushion_airbag ebd brake_assist emergency_stop_signal roll_stability traction_control cornering_brake rear_occupant_reminder child_anchors powered_child_lock passenger_sensor three_point_all third_curtain e_call cyclist_aeb rear_side_airbags whiplash_seats safety_pedal'],
    ['Parking','泊车辅助','parking_sensors side_sensors around_camera blind_camera rear_camera remote_park connected_camera event_camera front_sensors park_assist ground_camera'],
    ['Crash testing','碰撞测试','rating stars rating_year van_score safety ancap_status ancap_scope ancap_period ancap_result']]],
  ['Exterior & security','外部/防盗',[
    ['Remote access','远程 / 钥匙','remote_start remote_climate app_control phone_key mobile_key smart_key remote_lock keyless_entry key_types speed_lock immobiliser alarm intrusion_sensor walk_away_lock flush_handles remote_lights_horn vehicle_locator geofence_alert fingerprint window_remote remote_boot push_start configurable_autolock'],
    ['Body & equipment','车身与外部配置','length_mm height_mm kerb_kg drag_cd drag_cd_digital width_mm wheelbase_mm clearance_mm tare_kg min_kerb_kg max_kerb_kg reported_mass_kg gvm_kg braked_kg unbraked_kg powered_boot sliding_doors sunroof roof_glass front_track_mm rear_track_mm unladen_clearance_mm wading_mm approach_deg departure_deg breakover_deg payload_kg gcm_kg front_gawr_kg rear_gawr_kg towball_kg roof_rails roof_load_kg tub_length_mm tub_width_mm tub_depth_mm doors unladen_kg unladen_din_kg unladen_eu_kg width_mirrors_mm width_folded_mm front_overhang_mm rear_overhang_mm max_payload_kg static_roof_kg loaded_clearance_mm max_climb_deg tub_opening_mm tub_top_length_mm towing_limit_kg hands_free_boot bedliner bed_lights rear_spoiler tow_electrics']]],
  ['Seats','座椅',[
    ['Seat memory','座椅记忆','driver_memory passenger_memory'],['Seats & space','座椅与空间','flat_front driver_electric passenger_electric power_seat heated_seats ventilated_seats massage_seats heated_front heated_rear cooled_front boot_l boot_five_l boot_folded_l boot_method frunk_l split_rear second_armrest storage_armrest seat_pockets boot_folded_window_l front_headroom_mm rear_headroom_mm front_legroom_mm rear_legroom_mm front_shoulder_mm rear_shoulder_mm front_hip_mm rear_hip_mm cargo_cover cargo_partition cargo_socket cargo_light cargo_tie_downs lockable_glovebox load_length_front_mm load_length_rear_mm load_height_mm load_width_mm load_arch_width_mm load_sill_mm boot_upper_mm boot_middle_mm boot_lower_mm third_headroom_mm third_legroom_mm third_shoulder_mm driver_lumbar driver_massage passenger_massage driver_relax relax_front legrest_driver rear_recline rear_slide reversible_seat rear_remote_fold third_split rear_table adjustable_headrests adjustable_floor underfloor_storage cargo_hooks cargo_net glovebox_light console_storage door_pockets front_tray split_three easy_entry sunglass_storage cupholders']]],
  ['Lighting','灯光',[['Exterior lights','灯光功能','auto_lights high_beam day_lights led_headlights fog_led turn_mirrors follow_home led_tail_lights rear_fog headlamp_level steering_responsive_headlights one_touch_signal matrix_headlights front_fog puddle_lights headlight_wash welcome_lights high_stop_light led_turn_lights sequential_turn adaptive_led']]],
  ['Glass & mirrors','玻璃/视镜',[
    ['Mirrors','后视镜','mirror_memory heated_mirror dimming_mirror folding_mirrors driver_mirror_dimming electric_mirrors digital_mirror mirror_reverse convex_mirror'],['Wipers','雨刷','rain_sensor rear_wiper winter_wipers washer_warning'],['Glazing','车窗','privacy_glass sun_blinds power_windows front_auto_windows acoustic_windscreen solar_front_glass rear_defrost heated_windscreen window_pinch rear_auto_windows solar_rear_glass']]],
  ['Chassis','底盘与操控',[
    ['Driving & braking','行驶与制动','drivetrain rear_steer turn_radius_m transmission front_axle rear_axle front_disc rear_disc tow_hitch parking_brake auto_hold gear_count final_drive_ratio reverse_ratio steering_assist steering_turns front_brake_type rear_brake_type brake_by_wire shift_wire shift_paddles regen_paddles smart_regen single_pedal adaptive_damping air_suspension dual_range low_range_ratio low_traction_launch power_steering_column gear_1_ratio gear_2_ratio gear_3_ratio gear_4_ratio gear_5_ratio gear_6_ratio steering_ratio front_disc_thickness_mm rear_disc_thickness_mm gear_7_ratio gear_8_ratio drive_modes progressive_steering rear_diff_lock electronic_diff_lock trailer_brake_controller front_diff_lock brake_prefill brake_pad_warning gradient_acceleration gradient_release access_height tilt_reach'],
    ['Wheels & tyres','车轮与轮胎','tyre_mm profile_pct wheel_in spare_type alloy_wheels locking_wheel_nuts']]],
  ['Interior & comfort','内饰与舒适',[
    ['Climate control','空调与空气','bev_heat_pump dual_climate rear_climate rear_vents heated_wheel air_defog air_purifier air_quality_sensor outside_temp climate_zones third_vents manual_ac driver_only_air'],
    ['Cabin accessories','内饰与便利','vehicle_fridge magnetic_mount powered_threaded_port'],
    ['Cabin & media','座舱与多媒体','hud wireless_charging carplay android dab connected_services apple_carplay android_auto premium_audio navigation speakers large_screen sports_pedals vanity_lights ambient_lights ota audio_controls voice_control radio front_usb_c rear_usb_c screen_in cluster_in lcd_cluster_in usb_a_count usb_c_count rear_reading_lights connect_included_years passenger_screen_in front_socket front_usb_a led_cabin footrest sliding_visors dual_wireless bluetooth_connect bt_multi user_profiles quiet_mode speed_volume active_sound soundscape shark_fin_antenna map_lamps panel_dimmer radio_data trip_computer usb_audio']]],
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
// Match the Chinese catalogue's calendar boundary even on an Australian device.
function beijingMonth(now) { return CarsCore.monthIndex(now,480); }
function launchMonths(row) {
  const months=[];
  for (const entry of [row,...row.observations]) {
    for (const fields of [entry,entry.specs || {}]) {
      for (const key of ['launch_month','launch_date','listing_month','listing_date']) {
        months.push(...CarsCore.listingMonths(fields[key]));
      }
    }
  }
  return months;
}
function keepListingMonth(row, current, months=launchMonths(row)) {
  return CarsCore.inListingWindow(current,months,row.model_year,{modelYearLead:1});
}
function shortRangeBev(row) {
  const facts=localFacts(row);
  if (agreedPowertrain(facts)!=='BEV') return false;
  return CarsCore.belowRangeLimit(
    facts.flatMap(({specs:s})=>[s.range_km,s.range_wltp_km,s.range_adr_km]),300,999);
}
function listedNewInAustralia(o, catalogue) {
  // Only a published Australian new-car price-list entry from the current
  // source snapshot qualifies. Historical "price when new" isn't an offer.
  const src=catalogue.sources?.carfitt;
  if (catalogue.market!=='AU' || catalogue.demo || o.source!=='carfitt' ||
      !src || !/^https:\/\/carfitt\.com\/au\//.test(src.url) || !o.slug ||
      o.date!==src.observed || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(o.price_date) || o.price_date>o.date) return false;
  const s=o.specs;
  return (s.price_basis==='msrp_excl_on_roads' && s.price_aud>0) ||
    Object.keys(s).some(k=>/^da_(nsw|vic|qld|sa|wa|act|tas|nt)$/.test(k) && s[k]>0);
}
function saleEvidence(row, catalogue) {
  if (catalogue.market!=='AU' || catalogue.demo!==false || row.fuels) return [];
  return (row.au_offers||[]).filter(o=>currentManufacturer(o) && publicLink(o.url) &&
    ['On sale','Package only'].includes(o.specs.sale_status));
}
function rowIsOnSale(row, current, catalogue, months=launchMonths(row)) {
  if (months.length && months[0]>current) return false;
  let approved=false;
  for (const entry of [row,...row.observations]) {
    for (const fields of [entry,entry.specs || {}]) {
      for (const key of ['sale_status','sales_status','listing_status','on_sale']) {
        if (!valid(fields[key])) continue;
        for (const part of String(fields[key]).split(/[|;；]/)) {
          const status=norm(part).replace(/[\s_-]/g,'');
          if (!status) continue;
          if (!['approved','onsale','在售','销售中','在售中','true'].includes(status)) return false;
          approved=true;
        }
      }
    }
  }
  const offers=saleEvidence(row,catalogue);
  if (offers.some(o=>o.specs.sale_status==='Package only')) return false;
  return approved || row.observations.some(o=>listedNewInAustralia(o,catalogue)) ||
    offers.some(o=>o.specs.sale_status==='On sale');
}
function saleInventory(catalogue,current) {
  return CarsCore.buildInventory(catalogue.variants,current,{
    prepare(original) {
      const row=localVariant(original);
      return row.observations.length ? row : null;
    },
    months:launchMonths,listed:keepListingMonth,exclude:shortRangeBev,
    index:(row,month,months)=>indexRow(row,catalogue,month,months)
  });
}
function defaults(fleet) {
  return {q:'',saleScope:fleet ? null : 'onSale',filters:fleet ? {} : initialConditions(),order:[fleet ? {field:'total',dir:'desc'} : {field:'msrp',dir:'asc'}],
    columns:fleet ? ['make','model','built','fuels','total'] : [...basicColumns],
    cardOrder:fleet ? 'total:desc' : 'msrp:asc'};
}
function initView(fleet) {
  const scopeMonth=beijingMonth();
  const indexed = fleet ? data.fleet.map(row=>indexRow(row,data)) : saleInventory(data,scopeMonth);
  const visible = columnKeys(indexed,{columns:[...paths.keys()]}).map(k => byKey[k]).filter(Boolean);
  const choices = {};
  for (const f of visible) {
    const counts = CarsCore.choiceCounts(indexed,item=>item.values[f.key]);
    choices[f.key] = [...counts.keys()].sort((a,b) => f.number ? a-b : String(a).localeCompare(String(b),'en-AU',{numeric:true}));
  }
  const initial = defaults(fleet);
  if (!fleet && !visible.includes(byKey.msrp)) {
    initial.order = [{field:'make',dir:'asc'}];
    initial.cardOrder = 'model:asc';
  }
  return {indexed, scopeMonth, visible, initial, choices, config:structuredClone(initial)};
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
  relaxationHistory=[];
  state = views[view].config = structuredClone(views[view].initial);
  startOver();
  redraw();
}
function clearFilters() {
  relaxationHistory=[];
  state.q = '';
  state.filters = {};
  startOver();
  redraw();
}
function commonFilters(current,defaults={}) {
  return filterLayout.resetCommon(current,defaults,rule=>!!rule.core);
}
function setCommon(reset) {
  relaxationHistory=[];
  state.q='';
  state.filters=commonFilters(state.filters,reset ? views[view].initial.filters : {});
  startOver();
  redraw();
}
function update(key,rule,editingRange=false) {
  relaxationHistory=[];
  if (rule) state.filters[key] = rule;
  else delete state.filters[key];
  startOver();
  render(editingRange);
}
function filterText(key,rule,i) {
  const f = byKey[key];
  const name = i ? f.zh : f.en;
  if (key==='exclude_rear') return name;
  if (key==='exclude_make') return name+' '+rule.values.map(v=>words('make',v)[i]||v).join(' / ');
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
  if (key==='remote_start' && view==='specs') {
    return part('span','required-filter',...pair);
  }
  const b = button(...pair,() => {relaxFilters([key]);});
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
const centerChoices=new Map();
function bindChoices(target,key,values,saved=[],apply) {
  // A saved value can outlive its catalogue entry. Keep it when editing a sibling option.
  const controls=CarsCore.choiceControls([...values,...saved]);
  const inputs=[];
  for (const value of values) {
    const row=element('label'), box=element('input');
    const caption=words(key,value);
    if (apply) {
      box.dataset.choice=key;
      box.choiceValue=value;
    } else row.term=norm(caption.join(' '));
    box.onchange=()=>{
      const picks=controls.change(value,box.checked);
      apply?.(picks);
    };
    row.append(box,bi('span',...caption));
    target.append(row);
    inputs.push([box,row,value]);
  }
  function reset(picks) {
    controls.reset(picks);
    for (const [box,row,value] of inputs) controls.sync(box,row,value);
  }
  reset(saved);
  return {reset,selected:controls.selected};
}
function conditionItem(key) {
  const f = byKey[key];
  const c = coreByKey.get(key) || {kind:key==='exclude_rear'?'feature':f.number?'range':'choice'};
  const item = part('div','center-condition-item');
  item.dataset.conditionId=c.id || key;
  item.dataset.conditionType = c.kind;
  if (c.kind === 'choice') {
    const block = part('div','center-choice-options');
    const values = key === 'powertrain' ? uniq(['BEV','EREV','PHEV','HEV','MHEV','Petrol','Diesel','Other',...(f.choices || [])])
      : key === 'drivetrain' ? uniq(['AWD','FWD','RWD',...(f.choices || [])]) : f.choices;
    centerChoices.set(key,bindChoices(block,key,values,state.filters[key]?.values,picks=>{
      update(key,picks.length ? {op:'any',values:picks,core:view==='specs'} : null);
    }));
    item.append(block);
    return item;
  }
  const toggle = element('input');
  toggle.type = 'checkbox';
  toggle.dataset.condition = key;
  if (key==='remote_start') {
    toggle.checked=true;
    toggle.disabled=true;
    toggle.title=plain('Required, standard or optional','必选，含选装');
  }
  toggle.onchange = () => update(key,toggle.checked ? (key === 'total' ? {op:'range',min:'1',max:''}
    : key==='exclude_rear' ? {core:true,op:'any',values:['Torsion beam']} : coreRule(c)) : null);
  const caption = part('label',c.kind==='range'?'center-range-label':'');
  caption.append(toggle,availableEquipment.has(key) ? bi('span',f.en+' (incl. optional)',f.zh+'（含选装）') : bi('span',f.en,f.zh));
  item.append(caption);
  if (c.kind==='range') bindRange(item,f,view==='specs');
  return item;
}
function coreItem(key) {
  if (key!=='exclude_make') return conditionItem(key);
  const wrap=part('div','center-condition-item');
  wrap.dataset.conditionId=key;
  const button=action('text-button',exclusions[key].en,exclusions[key].zh,()=>
    openChoices({...byKey.make,en:exclusions[key].en,zh:exclusions[key].zh},
      button,state.filters[key]?.values||[],values=>update(key,values.length?{core:true,op:'any',values}:null)));
  button.id='excludeMakes';
  wrap.append(button);
  return wrap;
}
function commonCategories() {
  const categories=conditionOptions().map(([id,en,zh,parts])=>({id,en,zh,
    sections:parts.map(([sub,e,z,keys])=>({id:sub,en:e,zh:z,conditionIds:keys}))
  }));
  if (view==='fleet') return categories;
  const chassis=categories.find(c=>c.sections.some(s=>s.conditionIds.includes('turn_radius_m')));
  if (chassis) chassis.sections.push({id:'rear-suspension',en:'Rear suspension',zh:'后悬挂',conditionIds:['exclude_rear']});
  return filterLayout.commonGroups(categories,[...coreByKey.keys(),'exclude_rear']);
}
function renderCenterFilters() {
  const container=$('#centerConditionList'), fixed=$('#coreConditionList');
  centerChoices.clear();
  $('#coreConditionSection').hidden=view==='fleet';
  $('#modelPicker').hidden=$('#sideModelPicker').hidden=view==='fleet';
  if (view==='fleet') ui('commonHeading','Registration filters','登记筛选');
  fixed.replaceChildren();
  if (view!=='fleet') fixed.append(...filterLayout.order.map(coreItem));
  activeCategory=CarsCore.renderFilterGroups(document,container,commonCategories(),{
    makeItem:conditionItem, mobile:mobile.matches, active:activeCategory,
    caption:(el,item)=>label(el,item.en,item.zh),
    railLabel:plain('Categories','筛选大类'),paneLabel:plain('Filters','筛选具体条件')
  });
}
function syncConditions() {
  for (const [key,choices] of centerChoices) choices.reset(state.filters[key]?.values);
  for (const el of document.querySelectorAll('[data-condition]')) {
    const r = state.filters[el.dataset.condition];
    el.checked = !!(r?.core || r?.op==='range');
  }
  for (const el of document.querySelectorAll('[data-bound]')) {
    const [key,side] = el.dataset.bound.split('-');
    const value = state.filters[key]?.[side] ?? '';
    if (document.activeElement!==el && el.value!==value) el.value=value;
    if (side==='max') {
      const min=el.parentNode.querySelector('[data-range-side=min]');
      if (min!==document.activeElement && el!==document.activeElement) {
        ranges.sync(min,el,rangeCap(key,el.closest('.center-condition-item')),{min:min.value,max:el.value});
      }
    }
  }
  CarsCore.updateFilterBadges($('#centerConditionList'),key=>state.filters[key]);
  const chosen = Object.entries(state.filters);
  $('#selectedTags').replaceChildren(...chosen.map(([key,r])=>tag(key,r)));
  const advanced = chosen.filter(([k,r])=>!r.core);
  $('#activeFilters').replaceChildren(...advanced.map(([key,r])=>tag(key,r)));
  $('#clearFieldFilters').hidden = !advanced.length;
  const n=chosen.filter(([key,r])=>r.core && filterLayout.isCore(key)).length;
  const common=chosen.filter(([key,r])=>r.core && !filterLayout.isCore(key)).length;
  const total=coreRules.length+Object.keys(exclusions).length-filterLayout.order.length;
  ui('coreNote',n+' / '+filterLayout.order.length+' active · standard unless specified',
    '已启用 '+n+' / '+filterLayout.order.length+' 项，未注明时要求标配');
  $('#commonNote').hidden=view==='fleet';
  ui('commonNote',common+' / '+total+' active', '已启用 '+common+' / '+total+' 项');
  const make=$('#excludeMakes');
  if (make) {
    const count=state.filters.exclude_make?.values?.length || 0;
    make.setAttribute('aria-pressed',String(count>0));
    const suffix=count?' ('+count+')':'';
    label(make,exclusions.exclude_make.en+suffix,exclusions.exclude_make.zh+suffix);
  }
  segment($('#saleScopeOnSale'),state.saleScope==='onSale');
  segment($('#saleScopeAll'),state.saleScope==='all');
}
const ranges=CarsCore.rangeControls({
  rows:()=>rows,
  read:(item,key)=>item.values[key],
  floor:0,
  messages:(key,side)=>{
    if (!key) return {
      invalid:plain('Enter a number','请输入有效数值'),
      inverted:lo=>plain('Maximum must be at least '+lo,'上限不能小于下限 '+lo)
    };
    const f=byKey[key], high=side==='max';
    return {
      placeholder:lang==='zh' ? (high?'最大':'最小') : (high?'Max':'Min'),
      label:plain(f.en+(high?' maximum':' minimum'),f.zh+(high?'上限':'下限'))
    };
  }
});
function rangeCap(key,central) {
  return central && key==='accel_s' ? 10 : null;
}
function rangeInputs(f,rule,cap,live) {
  const values=['min','max'].map(side=>{
    const node=ranges.configure(element('input'), f.key, side);
    node.value=rule?.op==='range' ? rule[side] ?? '' : '';
    if (live) node.dataset.bound=f.key+'-'+side;
    const edit=commit=>{
      const {min,max}=ranges.apply(...values,'','',side,cap,commit);
      if (live) live(min,max);
    };
    node.oninput=()=>edit(false);
    node.onchange=()=>edit(true);
    node.onkeydown=e=>{if (e.key==='Enter') edit(true);};
    return node;
  });
  ranges.sync(...values,cap,{min:values[0].value,max:values[1].value});
  return values;
}
function bindRange(box,f,core=false) {
  const wrap=part('div','center-range-inputs');
  const inputs=rangeInputs(f,state.filters[f.key],rangeCap(f.key,core),(min,max)=>{
    update(f.key,min || max ? {op:'range',min,max,core} : null,true);
  });
  wrap.append(inputs[0],element('span','–'),inputs[1]);
  box.append(wrap);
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
function ownershipField(key) {
  return /(?:^|_)warranty(?:_|$)|^(?:roadside_|retention_|service_(?:km|months)$)/.test(key);
}
function ownershipTerms() {
  return plain(
    'New private purchases in Australia. Check the linked terms for dates, exclusions and service requirements. The first applicable time or distance limit applies.',
    '适用于澳洲私用新车。年限和里程以先到者为准，购车日期、适用条件和保养要求请查看原文。');
}
function manufacturerDetails(row) {
  // Searchable supplementary specifications, with no second copy of a
  // reading already supplied by the portals or a preceding document.
  const panels=[], seen=readingGroups(localFacts(row,[]));
  for (const obs of row.manufacturer_evidence || []) {
    if (!currentManufacturer(obs) || !publicLink(obs.url)) continue;
    const entries=[];
    for (const [field,value] of Object.entries(obs.specs)) {
      if (!detailField(field,value)) continue;
      const previous=seen.get(field)||[];
      const {scope}=readingRules(field);
      if (previous.some(o=>scope(o)===scope(obs))) continue;
      seen.set(field,previous.concat(obs));
      const f=field==='price_aud' ? price : byKey[field];
      entries.push([plain(f.en,f.zh),plain(...report(obs.specs,field))]);
    }
    if (!entries.length) continue;
    const header=[];
    if (obs.scope) header.push(element('div',obs.scope));
    if (Object.keys(obs.specs).some(ownershipField)) header.push(element('small',ownershipTerms()));
    panels.push(CarsCore.specificationDetails(document,entries,{
      caption:plain('Manufacturer specifications','车企配置表')+' · '+entries.length+' · '+(obs.name||obs.source),
      header,label:plain('Search manufacturer specifications','查找车企原表项目'),
      placeholder:plain('Find a field or value','搜索车企项目或参数值'),normalize:norm
    }));
  }
  return panels;
}
function sourceNodes(row) {
  if (row.fuels) return [linkFor(data.sources.bitre.name,data.sources.bitre.url)];
  const links=[], seen=new Set();
  for (const obs of [...row.observations,...localFacts(row),...(row.manufacturer_evidence||[])]) {
    const ref=evidence(data,obs);
    const key=ref.url||ref.name;
    for (const field of Object.keys(obs.specs||{})) {
      if (!obs.ancap_report_url && !obs.references) break;
      const original=supplier(obs,field);
      if (original?.href && !seen.has(original.href)) {
        seen.add(original.href);
        links.push(original);
      }
    }
    if (seen.has(key)) continue;
    seen.add(key);
    const entry=element('span');
    entry.append(linkFor(ref.name,ref.url));
    if (overseas(obs) || obs.status==='reference' || (obs.valid_until && !currentManufacturer(obs))) {
      entry.append(bi('small',' · Reference only',' · 仅供参考'));
    }
    if (obs.date) entry.append(element('small',' · '+obs.date));
    if (obs.source_trim) entry.append(element('small',' · '+[obs.source_year,obs.source_trim].filter(Boolean).join(' ')));
    if (obs.scope) entry.append(element('small',' · '+obs.scope));
    if (obs.price_date) entry.append(bi('small',' · Price date '+obs.price_date,' · 价格日期 '+obs.price_date));
    links.push(entry);
  }
  return links;
}
function sourceDetails(row) {
  return CarsCore.variantDetails(document,{
    summary:bi('summary','Source links','来源链接'),records:reviewRecords(row),
    describeCount:n=>plain(n+' to check',n+' 项待核'),
    renderIssue,sources:()=>sourceNodes(row),
    extra:details=>{
      if (row.urbanReview) details.append(urbanLinks(row.urbanReview));
      for (const sheet of manufacturerDetails(row)) details.append(sheet);
    }
  });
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
  return compareCars.pick(row);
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
    const first=group.items[0].row;
    const local=brands[first.make.toUpperCase()], count=group.items.length;
    const reg=fleet ? fmt(first.total) : '';
    const title=bi('h3',group.name,local && local+' '+first.model);
    const status=bi('small',fleet ? reg+' registered' : count+' matching '+(count===1?'variant':'variants'),
      fleet ? reg+' 辆在册车辆' : count+' 款车型符合条件');
    stack.append(CarsCore.seriesCard(document,{
      id:'series-models-'+index,key:group.key,title,count:status,expanded:expanded.has(group.key),
      meta:metadata(group.items,fleet ? ['fuels','built'] : ['make','body','powertrain','msrp','drive','accel_s','range_km','fuel_l_100km']),
      describe:on=>on ? plain('Collapse','收起') : fleet ? plain('View counts','查看登记量') : plain('View variants','查看型号'),
      onChange:on=>on ? expanded.add(group.key) : expanded.delete(group.key),
      rows:()=>group.items.map(item=>{
        const nodes=[];
        let heading;
        if (fleet) {
          for (const [fuel,n] of Object.entries(item.row.fuels)) {
            const pair=words('fuels',fuel);
            nodes.push(bi('b',pair[0]+' · '+fmt(n),(pair[1]||pair[0])+' · '+fmt(n)));
          }
        } else {
          heading=element('h4');
          heading.append(variantLink(item));
          nodes.push(metadata([item],['powertrain','msrp','drive','drivetrain','range_km','fuel_l_100km','transmission']),pickControl(item.row));
        }
        return CarsCore.variantRow(document,heading,[...nodes,sourceDetails(item.row)]);
      })
    }));
  }
  if (!modelGroups.length) stack.append(part('div','empty-state','No matches. Remove a filter to see more vehicles.','没有匹配的数据，请移除部分条件。'));
  $('#loadMoreCards').hidden = modelGroups.length<=limit;
}
function hasReportedPrice(row) {
  return localFacts(row).some(o => valid(o.specs.price_aud));
}
function columnKeys(items,config) {
  return CarsCore.populatedFields(config.columns,items,(item,key) =>
    key === 'price_aud' ? hasReportedPrice(item.row) : item.values[key]?.length);
}
function visibleColumns() {
  return columnKeys(matches.length ? matches : rows,state).map(k=>byKey[k]).filter(Boolean);
}
// Bind the shared view to this site's existing offline HTML shell.
let tableUI;
function sortLevels() {
  const free=fields.filter(f=>!state.order.some(level=>level.field===f.key));
  CarsCore.renderSortEditor(document,tableUI,state.order,{
    labels:{field:plain('Sort field','排序字段'),dir:plain('Direction','方向'),customOrder:plain('Priority values','优先值'),
      placeholder:'A, B, C',asc:plain('Ascending','升序'),desc:plain('Descending','降序'),
      up:plain('Move up','上移'),down:plain('Move down','下移'),remove:plain('Remove','移除')},
    next:()=>free.length ? {field:free[0].key,dir:'asc'} : null,
    fields:(select,level)=>optionsFor(select,fields.filter(f=>free.includes(f)||f.key===level.field).map(f=>[f.key,f.en,f.zh])),
    read:level=>(level.priority||[]).join(', '),
    resetPriority:true,
    write:(level,text)=>{level.priority=uniq(text.split(/[,，\r\n]/).map(norm).filter(Boolean));},
    changed:redraw=>{page=1;if(redraw)sortLevels();render();}
  });
}
function measureHead() {
  if (mode==='table') CarsCore.measureHeader($('#tableHead'));
}
function compactClass(key) {
  return key==='trim' ? 'sku' : key==='make' ? 'col-compact-brand' : key==='model' ? 'col-compact-series'
    : byKey[key].number ? 'col-compact-range' : '';
}
let tableEpoch=0, tableColumns=null;
const gridBounds=CarsCore.gridBounds;
function gridText(text) {
  return CarsCore.delimitedCell(text,{separator:'\t'});
}
function bindCellSelection() {
  return CarsCore.bindGrid(document,window,$('#tableBody'),{
    read:cell=>cell.querySelector('.variant-link')?.innerText || cell.innerText,
    status:$('#tableRenderStatus'),
    describe:(rows,cols)=>plain(rows+' rows × '+cols+' columns · Ctrl/Cmd+C to copy · Esc to cancel',
      '已选 '+rows+' 行 × '+cols+' 列 · Ctrl/Cmd+C 复制 · Esc 取消')
  });
}
let clearCells;
function tableLayout(columns,items,viewport) {
  const keys=columns.map(f=>f.key);
  const format=(item,key)=> {
    if (key==='trim') return {text:title(item.row)};
    const values=item.values[key] || [];
    if (!values.length) return null;
    const text=values.map(v=>plain(...words(key,v))).join('\n');
    return {text,minLines:values.length+(item.audit?.[key] && item.audit[key]!=='agreed' ? 1 : 0)};
  };
  return CarsCore.tablePlan(keys,items,viewport,{
    identity:'trim',read:format,numeric:key=>!!byKey[key].number,
    minWidth:key=>key==='trim' ? 148 : byKey[key].number ? 94 : 88,
    headerWidth:key=>{
      const f=byKey[key];
      return Math.ceil(Math.max(...plain(f.en,f.zh).split(' · ').map(CarsCore.textPixels))*.65)+26;
    }
  });
}
function renderTableHeader(columns,head) {
  CarsCore.columnHeaders(document,head,columns,{
    keyOf:f=>f.key,classes:f=>compactClass(f.key),markTag:'b',
    path:f=>paths.get(f.key).map(pair=>({id:pair[0],label:pair})),
    caption:(cell,pair)=>label(cell,...pair),
    sort(f,{button,name,mark}) {
      const level=state.order.find(x=>x.field===f.key);
      label(name,f.en,f.zh);
      mark.textContent=level ? level.dir==='asc' ? '↑' : '↓' : '↕';
      button.onclick=()=>{
        state.order=[{field:f.key,dir:level?.dir==='asc'?'desc':'asc'}];
        page=1;sortLevels();render();
      };
    },
    filter(f,filter) {
      if (f.number) {
        bindRange(filter,f,false);
        filter.firstChild.className = 'table-filter-range';
        filter.firstChild.querySelector('span').remove();
        for (const el of filter.querySelectorAll('input')) {
          el.className='filter-input';
        }
      } else {
        const rule = state.filters[f.key];
        const b = action('filter-input'+(rule?' active':''), rule ? filterText(f.key,rule,lang==='zh'?1:0) : plain('Filter','筛选'),null,
          ()=>openChoices(f,b,rule?.values || [],values=>update(f.key,values.length ? {op:'any',values}:null)));
        b.title = plain('Filter '+f.en,'筛选'+f.zh);
        if (f.key==='remote_start' && view==='specs') {
          b.disabled=true;
          b.title=plain('Required, standard or optional','必选，含选装');
        }
        b.setAttribute('aria-label',b.title);
        filter.append(b);
      }
    }
  });
}
// Keep the live number input mounted while the results change. Replacing it
// mid-edit drops partial decimals, focus and held native spinner presses.
function renderTable(columns,editingRange) {
  const wrap=$('#tableWrap'), head=$('#tableHead'), prevX=wrap.scrollLeft, epoch=tableEpoch;
  const active=document.activeElement;
  const focusKey=!editingRange && head.contains(active) && active.dataset.bound;
  const pager=CarsCore.renderGrid(document,tableUI,matches,columns,{
    page,size:pageSize,all:allRows,active:()=>epoch===tableEpoch,keepHeader:editingRange,
    keyOf:f=>f.key,plan:(list,slice)=>tableLayout(list,slice,wrap.clientWidth),
    header(list){renderTableHeader(list,head);if(epoch===tableEpoch)tableColumns=list;},
    schedule:fn=>requestAnimationFrame(fn),
    progress:offset=>ui('tableRenderStatus',offset+' / '+matches.length+' rows','已显示 '+offset+' / '+matches.length+' 条'),
    cell(item,f){
      const td=tableValue(item,f.key);
      td.className=compactClass(f.key);
      return td;
    },
    afterCell(td,item,f){
      if (f.key==='trim') td.append(pickControl(item.row),sourceDetails(item.row));
    }
  });
  if (!pager) return;
  page=pager.page;
  tableUI.carTable.hidden=!columns.length;
  CarsCore.renderPager(tableUI,pager,allRows,plain('Page '+page+' / '+pager.count,'第 '+page+' / '+pager.count+' 页'));
  if (focusKey) head.querySelector('[data-bound="'+focusKey+'"]')?.focus({preventScroll:true});
  wrap.scrollLeft=prevX;
  measureHead();
}
function searchableChoices(f,current=[],placeholder=plain('Find an option','查找选项')) {
  const search=element('input'), list=part('div','enum-list');
  search.type='search';
  search.placeholder=placeholder;
  search.setAttribute('aria-label',placeholder);
  const values=uniq([...(f.choices||[]),...current]);
  const choices=bindChoices(list,f.key,values,current);
  search.oninput=()=>{
    const query=norm(search.value);
    for (const row of list.children) row.hidden=!row.term.includes(query);
  };
  return {search,list,...choices};
}
function openModels() {
  const dlg=$('#modelDialog'),container=$('#modelChoices');
  container.replaceChildren();
  const changes=[];
  for (const key of ['make','model','model_year']) {
    const f=byKey[key];
    if (!f.choices.length) continue;
    const column=element('section');
    const old=state.filters[key];
    const {search,list,reset,selected}=searchableChoices(f,old?.values,plain(f.en,f.zh));
    column.append(bi('h3',f.en,f.zh),search,list);
    if (old && old.op!=='any') column.append(bi('small',filterText(key,old,0),filterText(key,old,1)));
    container.append(column);
    changes.push({key,reset,selected,old});
  }
  let cleared=false;
  $('#clearModels').onclick=()=>{
    cleared=true;
    for (const {reset} of changes) reset();
  };
  $('#cancelModels').onclick=()=>dlg.close();
  $('#applyModels').onclick=()=>{
    for (const {key,selected,old} of changes) {
      const values=selected();
      if (values.length) state.filters[key]={op:'any',values};
      else if (cleared || old?.op==='any') delete state.filters[key];
    }
    relaxationHistory=[];
    dlg.close();startOver();redraw();
  };
  dlg.showModal();
}
function openChoices(f,anchor,current,apply) {
  const panel = $('#enumPopup');
  const {search,list,reset,selected}=searchableChoices(f,current);
  const foot = part('div','enum-actions');
  foot.append(action('text-button','Clear','清空',()=>reset()),
    action('text-button','Cancel','取消',()=>{panel.hidden=true;anchor.focus();}),
    action('text-button','Apply','应用',()=>{panel.hidden=true;apply(selected());}));
  panel.replaceChildren(bi('strong',f.en,f.zh),search,list,foot);
  panel.setAttribute('aria-label',plain(f.en,f.zh));
  panel.hidden = false;
  CarsCore.placePopup(window,panel,anchor,()=>{panel.hidden=true;});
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
  const note=$('#ownershipTerms');
  note.hidden=!ownershipField(field.key);
  if (!note.hidden) note.textContent=ownershipTerms();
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
    const values=op==='range' ? rangeInputs(field,rule,null,null) : [];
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
        const {min,max}=ranges.apply(...values,'','','',null,true);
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
  const groups=hierarchy.flatMap(([en,zh,parts])=>parts.map(([sub,cn,keys])=>({
    major:en,minor:sub,zh,cn,columns:keys.split(' ').map(k=>byKey[k]).filter(f=>fields.includes(f)
      && norm([f.en,f.zh,en,zh,sub,cn].join(' ')).includes(term))
  })));
  CarsCore.columnTree(document,list,groups,{
    expanded:g=>term || opened.has(g.minor) || (!opened.size && g.major==='Basic information'),
    title:(node,g)=>label(node,g.major,g.zh),
    subtitle:(node,g,n)=>label(node,g.minor+' ('+n+')',g.cn+' ('+n+')'),
    populate(group,g) {
      for (const f of g.columns) {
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
    }
  });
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
  CarsCore.renderHistory(document,$('#historyList'),history,{
    name:item=>item.name,
    empty:list=>list.append(bi('span','No saved searches','暂无筛选历史。')),
    decorate(row,button,item,index) {
      button.onclick=()=>restore(item.config);
      row.append(action('delete','Delete','删除',()=>{
        if (storeLocal(historyKey(),history.filter((_,i)=>i!==index))) historyList();
      }));
    }
  });
}
function snapshotFilters() {
  return {...state,presentation:{mode,pageSize,allRows,collapsed,page}};
}
const historyFormat='AU-Cars-history/1';
const historyLimit=4*1024*1024;
let openedHistory=null;
function validateSnapshot(config) {
  if (!config || !Array.isArray(config.columns) || !Array.isArray(config.order) || typeof config.q!=='string' ||
      !config.filters || typeof config.filters!=='object' || Array.isArray(config.filters)) throw new Error();
  for (const [k,r] of Object.entries(config.filters)) {
    if (!Object.hasOwn(byKey,k) || !Object.hasOwn(options,r.op)) throw new Error();
    if (Object.hasOwn(exclusions,k) && (!r.core || r.op!=='any' || !r.values?.length)) throw new Error();
    if (r.op==='any' && (!Array.isArray(r.values) || !r.values.every(v=>['string','number'].includes(typeof v)))) throw new Error();
    if (r.op==='range' && ![r.min,r.max].every(v=>typeof v==='string' && Number.isFinite(Number(v)))) throw new Error();
    if (['contains','excludes','equals'].includes(r.op) && typeof r.value!=='string') throw new Error();
  }
  if (!config.columns.every(k=>typeof k==='string') || !config.order.every(l=>l && typeof l.field==='string' &&
    ['asc','desc'].includes(l.dir) && (!l.priority || Array.isArray(l.priority) && l.priority.every(t=>typeof t==='string')))) throw new Error();
}
function readHistoryText(text,dataset) {
  if (text.length>historyLimit) throw new Error();
  const doc=JSON.parse(text);
  if (doc.format!==historyFormat || doc.dataset!==dataset || !Array.isArray(doc.items) ||
      Object.keys(doc).some(k=>!['format','dataset','items'].includes(k))) throw new Error();
  for (const item of doc.items) {
    if (typeof item?.name!=='string' || !item.name.trim() || Object.keys(item).some(k=>!['name','config'].includes(k))) throw new Error();
    validateSnapshot(item.config);
  }
  return doc.items;
}
function historyText(items,dataset) {
  const text=JSON.stringify({format:historyFormat,dataset,items});
  if (new TextEncoder().encode(text).byteLength>historyLimit) throw new Error();
  readHistoryText(text,dataset);
  return text;
}
function combineHistory(local,incoming) {
  return CarsCore.mergeSaved(local,incoming,item=>JSON.stringify([item.name,item.config]));
}
async function readHistoryFile(file) {
  if (!file || file.size>historyLimit || !/\.json$/i.test(file.name)) throw new Error();
  return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
}
async function writeMergedHistory(opened,local) {
  const {handle,baseline,dataset}=opened;
  const merged=combineHistory(readHistoryText(baseline,dataset),local);
  const text=historyText(merged,dataset);
  const unchanged=async()=>dataset===view && await readHistoryFile(await handle.getFile())===baseline;
  if (!await unchanged()) throw new Error();
  // Exclusive locks the writer, not the file's existence. A second open stream
  // must not replace a concurrently edited history with a stale copy.
  // https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createWritable#mode
  let writer;
  try {
    writer=await handle.createWritable({mode:'exclusive'});
    if (!await unchanged()) throw new Error();
    await writer.write(text);
    if (!await unchanged()) throw new Error();
    await writer.close();
  } catch (error) {
    if (writer) await writer.abort().catch(()=>{});
    throw error;
  }
  if (await readHistoryFile(await handle.getFile())!==text) throw new Error();
  opened.baseline=text;
  return merged.length;
}
function detachHistory() {
  openedHistory=null;
  $('#writeHistory').hidden=true;
  $('#fileStatus').textContent='';
}
function bindHistoryFiles() {
  const input=$('#historyFile');
  const fail=()=>ui('fileStatus','Check your AU history file, dataset, permissions and available storage (4 MiB maximum).',
    '请检查澳洲站历史文件、数据集、存储空间及权限，文件上限为 4 MiB。');
  $('#exportHistory').onclick=()=>{
    try {
      const list=savedItems();
      if (!list.length) {ui('fileStatus','Save a search first.','请先保存筛选。');return;}
      const a=element('a');
      a.download='aucars-'+view+'-history.json';
      a.href=URL.createObjectURL(new Blob([historyText(list,view)],{type:'application/json'}));
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      ui('fileStatus','Open the exported file to merge future changes.','下次打开导出的文件即可合并新增记录。');
    } catch {fail();}
  };
  async function load(file,handle,dataset) {
    const baseline=await readHistoryFile(file);
    if (dataset!==view) return;
    const incoming=readHistoryText(baseline,dataset);
    const local=savedItems(),merged=combineHistory(local,incoming);
    const n=merged.length-local.length;
    if (!window.confirm(plain('Merge '+file.name+'? Add '+n+' saved searches, keep '+local.length+' local.',
      '合并 '+file.name+'？将新增 '+n+' 条，并保留本地 '+local.length+' 条。'))) return;
    if (n && !storeLocal(historyKey(),merged)) throw new Error();
    historyList();
    if (handle?.createWritable) {
      openedHistory={handle,baseline,dataset};
      $('#writeHistory').hidden=false;
    }
    ui('fileStatus',file.name+' · '+n+' added locally. File unchanged.',file.name+' · 本地新增 '+n+' 条，文件未修改。');
  }
  $('#importHistory').onclick=async()=>{
    detachHistory();
    const dataset=view;
    if (window.showOpenFilePicker) {
      try {
        const [handle]=await window.showOpenFilePicker({types:[{description:'AU Cars JSON',accept:{'application/json':['.json']}}]});
        await load(await handle.getFile(),handle,dataset);
        return;
      } catch (e) {
        if (e.name==='AbortError') return;
        if (e.name!=='SecurityError') {fail();return;}
      }
    }
    input.value='';
    input.onchange=()=>load(input.files[0],null,dataset).catch(fail);
    input.click();
  };
  $('#writeHistory').onclick=async()=>{
    const file=openedHistory;
    if (!file || file.dataset!==view || !window.confirm(plain('Merge this browser’s saved searches into '+file.handle.name+'? Existing entries will be retained.',
      '将当前浏览器的筛选历史合并到 '+file.handle.name+'？文件中的已有记录会保留。'))) return;
    $('#writeHistory').disabled=true;
    try {
      const n=await writeMergedHistory(file,savedItems());
      if (openedHistory===file) ui('fileStatus','Verified '+n+' saved searches in '+file.handle.name,file.handle.name+' · 已回读核对 '+n+' 条。');
    } catch (error) {
      if (openedHistory===file) {
        detachHistory();
        if (error.name==='NoModificationAllowedError')
          ui('fileStatus','Close other writers and reopen this history file.','文件正被占用，请结束其他写入后重新打开。');
        else if (error.name==='NotAllowedError')
          ui('fileStatus','No write access. Export a new history file.','没有写入权限，请另存历史文件。');
        else ui('fileStatus','File changed or write could not be verified. Reopen it to merge.',
            '文件已变化或未能核对写入结果，请重新打开并合并。');
      }
    } finally {$('#writeHistory').disabled=false;}
  };
}
function saveCurrent() {
  const name=$('#historyName').value.trim() || (state.q.trim()+' '+new Date().toLocaleString()).trim();
  const saved=[{name,config:snapshotFilters()},...savedItems()];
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
    validateSnapshot(config);
    config.saleScope=view==='fleet' ? null : config.saleScope==='all' ? 'all' : 'onSale';
    const allowed = k => fields.some(f=>f.key===k);
    // Legacy saved AU searches had one combined column with mixed price bases.
    config.columns = uniq([...fields.filter(f=>lockedColumn(f.key)).map(f=>f.key),
      ...config.columns.flatMap(k=>k==='price_aud'?['msrp','drive','price_basis']:k).filter(allowed)]);
    config.order = config.order.filter(l=>allowed(l.field) && ['asc','desc'].includes(l.dir)
      && (!l.priority || Array.isArray(l.priority) && l.priority.every(t=>typeof t==='string')));
    if (!cardOptions().some(([k])=>k===config.cardOrder)) config.cardOrder='default';
    const p=config.presentation;
    delete config.presentation;
    relaxationHistory=[];
    state=views[view].config=config;
    startOver();
    if (p && ['center','table'].includes(p.mode)) {
      mode=p.mode;
      allRows=p.allRows===true;
      collapsed=p.collapsed===true;
      if (Number.isSafeInteger(p.pageSize) && p.pageSize>0) pageSize=p.pageSize;
      if (Number.isSafeInteger(p.page) && p.page>0) page=p.page;
      $('#pageSize').value=pageSize;
    }
    redraw();
    ui('historyStatus','Loaded','已载入');
  } catch {
    ui('historyStatus','Invalid search or dataset','同步码或数据集不匹配');
  }
}
async function copyCode() {
  const input=$('#historySyncId');
  const bytes=new TextEncoder().encode(JSON.stringify({view,config:snapshotFilters()}));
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
  return CarsCore.delimitedCell(value,{alwaysQuote:true});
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
  const lines = type==='csv' ? CarsCore.csvText(values,cols,(record,f)=>{
    const value=record[f.key];
    return Array.isArray(value) ? value.join(' | ') : value;
  },{title:f=>plain(f.en,f.zh),alwaysQuote:true}) :
    JSON.stringify({market:'AU',dataset:view,batch:data.batch,columns:cols.map(f=>f.key),rows:values,
      records:list.map(item=>({vehicle:item.row,pending:item.pending||[]})),sources:data.sources},null,2);
  CarsCore.download(document,['aucars',view,which,data.batch].join('-')+'.'+type,
    type==='csv'?'text/csv;charset=utf-8':'application/json',lines);
}
function publicLink(value) {
  if (typeof value!=='string' || !/^https:\/\/[^/]/i.test(value)) return '';
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password ? url.href : '';
  } catch {return '';}
}
function linkFor(name,url) {
  const href=publicLink(url);
  const node = bi(href ? 'a' : 'span',...words('source',name));
  if (href) node.href=href;
  return node;
}
function report(specs, key) {
  const value = specs[key];
  if (key==='minutes' && chargeScope(specs)) return [chargeScope(specs)+' · '+value+' min',chargeScope(specs)+' · '+value+' 分钟'];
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
  const source = catalogue.sources?.[obs.source];
  return {name:source?.name || obs.name || obs.source, url:publicLink(obs.url) || publicLink(source?.url)};
}
function supplier(obs,field) {
  if (obs.source==='carfitt' && field.startsWith('ancap_') &&
      obs.ancap_report_url?.startsWith('https://www.ancap.com.au/safety-ratings/')) {
    return linkFor(plain('ANCAP report','ANCAP 报告'),obs.ancap_report_url);
  }
  const url=obs.references?.[obs.ref_index?.[field]];
  if (obs.source==='bevdir' && typeof url==='string' && url.startsWith('https://')) {
    return linkFor(plain('Manufacturer','车厂原始资料'),url);
  }
  return null;
}
function priceWarning(row) {
  const specs=localFacts(row).map(o=>o.specs);
  const prices=specs.filter(s=>priceField(s)==='msrp').map(s=>s.price_aud).filter(valid);
  return uniq(prices).length>1 || specs.some(s=>valid(s.ex_lct_aud) && prices.some(v=>v<s.ex_lct_aud));
}
function readingRules(field) {
  return {
    identity:o=>{
      const value=o.specs[field];
      if (field==='key_types') return CarsCore.enumSetKey(keyMembers(value));
      // The local feeds label the same one-speed electric drive in different ways.
      if (field==='transmission' && o.specs.powertrain==='BEV' &&
          /^(?:1-speed(?: auto(?:matic)?)?|single-speed)$/i.test(value)) return '1-speed';
      return value;
    },
    scope:o=>scopeOf(o.specs,field),
    // These two records can originate from one supplier.
    source:o=>o.source==='redbook'?'carsales':o.source||o.url
  };
}
function detailField(k,v) {
  return (Object.hasOwn(byKey,k) || k==='price_aud') && valid(v) &&
    !['test_cycle','price_basis','price_location','from_pct','to_pct','window'].includes(k);
}
function readingGroups(observations) {
  return CarsCore.reportsByField(observations,o=>o.specs,detailField);
}
function fieldVerdict(facts,field) {
  return facts.length<2 ? '' : CarsCore.evidenceVerdict(facts,readingRules(field));
}
function reviewRecords(row) {
  if (row.fuels) return [];
  const reports=readingGroups(localFacts(row));
  // Current AU document values may be held out specifically because they
  // disagree. Compare against an eligible reading in that same scope for
  // display only. Never add the held values to localFacts or filter indexes.
  for (const doc of row.manufacturer_evidence || []) {
    if (doc.status!=='reference' || doc.market!=='AU' || overseas(doc) ||
        !/^[a-f0-9]{64}$/.test(doc.sha256) || !publicLink(doc.url) || !CarsCore.dateInInterval(evidenceDay,doc.date,doc.valid_until)) continue;
    for (const [field,value] of Object.entries(doc.specs||{})) {
      const local=reports.get(field);
      if (!local || !detailField(field,value)) continue;
      const {scope,identity}=readingRules(field);
      const basis=scope(doc);
      if (basis && local.some(o=>o.status!=='reference' && scope(o)===basis && identity(o)!==identity(doc))) {
        local.push(doc);
      }
    }
  }
  const records=[];
  for (const [field,facts] of reports) {
    if (facts.length<2) continue;
    const plan=CarsCore.detailReadings(facts,readingRules(field));
    records.push({field,outcome:plan.verdict,values:plan.values});
  }
  return records;
}
function readingLinks(catalogue,reports,field) {
  const credits=part('div','source-by-field');
  const seen=new Set();
  for (const obs of reports) {
    const ref=evidence(catalogue,obs);
    const token=JSON.stringify([ref.name,ref.url,obs.status==='reference']);
    if (seen.has(token)) continue;
    seen.add(token);
    if (credits.childElementCount) credits.append(' · ');
    credits.append(linkFor(ref.name,ref.url));
    const original=supplier(obs,field);
    if (original) credits.append(' · ',original);
    if (obs.status==='reference') credits.append(bi('span',' · Reference only',' · 参考值，不参与筛选'));
    if (obs.batch && obs.batch!==catalogue.batch)
      credits.append(' · '+plain('from','来自')+' '+obs.batch.slice(0,8));
  }
  return credits;
}
function readingNode(catalogue,field,{first,reports},tag='div',credit=true) {
  const node=bi(tag,...report(first.specs,field));
  if (credit) node.append(readingLinks(catalogue,reports,field));
  return node;
}
function renderIssue(record) {
  const field=record.field, f=field==='price_aud' ? price : byKey[field];
  const lines=record.values.map(group=>readingNode(data,field,group));
  return CarsCore.issueBlock(document,plain(f.en,f.zh)+' · '+plain(...verdictLabels.conflict),lines);
}
function auditFields(observations) {
  const verdicts={};
  if (observations.length<2) return verdicts;
  const reports=readingGroups(observations);
  for (const [k,facts] of reports) {
    const result=fieldVerdict(facts,k);
    if (result) verdicts[k]=result;
  }
  return verdicts;
}
const verdictLabels={
  conflict:['Sources disagree','同口径冲突'],
  pending:['Check scope or test conditions','待核对口径或工况'],
  agreed:['Sources agree','多源一致']
};
function badgeFor(verdict) {
  return part('strong',verdict,...verdictLabels[verdict]);
}
function specCell(catalogue, variant, field) {
  const cell = element('td'), list = element('ul');
  if (urbanFields.has(field) && variant.urbanReview) {
    for (const v of entries(variant,field,catalogue)) cell.append(bi('div',...words(field,v)));
    if (!cell.childElementCount) cell.textContent='—';
    else if (field==='noa_status') cell.append(urbanLinks(variant.urbanReview));
    return cell;
  }
  const facts = localFacts(variant).filter(obs => valid(obs.specs[field]));
  const plan=CarsCore.detailReadings(facts,readingRules(field));
  if (plan.warning) cell.append(badgeFor(plan.warning));
  for (const group of plan.values) list.append(readingNode(catalogue,field,group,'li'));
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
function unverifiedNote(values) {
  const note=part('details','reference-only');
  note.append(bi('summary','Unverified source values · excluded from filters','来源推断待核 · 不参与筛选'));
  for (const [k,v] of Object.entries(values)) {
    note.append(bi('p',(byKey[k]?.en||k)+' · '+v,(byKey[k]?.zh||k)+' · '+(words(k,v)[1]||v)));
  }
  return note;
}
function openSheet(variant) {
  const box = $('#sheet-body');
  label($('#sheet-title'),...names(variant));
  label($('#close-sheet'),'Close','关闭');
  box.replaceChildren();
  if (!variant.fuels) {
    box.append(pickControl(variant));
    const current=saleEvidence(variant,data);
    for (const o of variant.au_offers||[]) {
      const line=part('div','source-credit');
      const packageOnly=o.specs.sale_status==='Package only';
      const reason=current.includes(o)?(packageOnly?['Option package, not a separate grade','选装包，不单列在售']:
        ['Current new-car offer','澳洲新车在售依据']):['Offer needs review','在售依据待复核'];
      line.append(bi('strong',...reason),linkFor(o.name,o.url),element('span',o.scope),
        bi('span','Reviewed '+o.date+' · review by '+o.valid_until,'核验于 '+o.date+' · 复核期限 '+o.valid_until));
      box.append(line);
    }
    box.append(focusSummary(indexRow(variant,data)));
  }
  if (variant.urbanReview) box.append(urbanPanel(variant.urbanReview));
  const factsAU=localFacts(variant);
  const issues=CarsCore.reviewIssues(reviewRecords(variant));
  const disputed=new Set(issues.map(record=>record.field));
  if (issues.length) {
    box.append(bi('h3',issues.length+' differences to check',issues.length+' 项差异待核'));
    for (const issue of issues) box.append(renderIssue(issue));
  }
  if (variant.identity_conflicts?.length) {
    box.append(part('p','fact-warning','Check variant identity · '+variant.identity_conflicts.map(k=>byKey[k]?.en||k).join(', '),
      '版本身份有冲突 · '+variant.identity_conflicts.map(k=>byKey[k]?.zh||k).join('、')));
  }
  // The sheet already shows the values. List source links once without
  // the successful verification history or a second copy of the sheet.
  const sources=CarsCore.variantDetails(document,{
    summary:bi('summary','Source links','来源链接'),records:[],sources:()=>sourceNodes(variant)
  });
  box.append(sources);
  if (factsAU.some(obs=>Object.keys(obs.specs).some(ownershipField))) {
    sources.append(element('small',ownershipTerms()));
  }
  for (const obs of factsAU) {
    if (obs.unverified_specs && Object.keys(obs.unverified_specs).length) {
      sources.append(unverifiedNote(obs.unverified_specs));
    }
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
      if (disputed.has(f.key) || (focusFields.includes(f.key) && !variant.fuels)) continue;
      const facts=factsAU.filter(o=>valid(o.specs[f.key]));
      if (!facts.length && !(f.key==='model_year' && variant.model_year)
          && !(f.key==='registrations' && variant.registrations)) continue;
      const dd=element('dd');
      const plan=CarsCore.detailReadings(facts,readingRules(f.key));
      for (const group of plan.values) dd.append(readingNode(data,f.key,group,'div',false));
      if (!facts.length && f.key==='model_year') dd.append(element('div',String(variant.model_year)));
      if (!facts.length && f.key==='registrations') {
        dd.append(element('div',fmt(variant.registrations.count)+' · '+variant.registrations.fuel));
      }
      grid.append(bi('dt',f.en,f.zh),dd);
    }
    if (grid.childElementCount) box.append(bi('h3',...group),grid);
  }
  for (const obs of [...(variant.reference_observations||[]),...(variant.manufacturer_evidence||[]).filter(o=>!currentManufacturer(o))]) {
    const source=evidence(data,obs);
    const details=part('details','reference-only');
    details.append(bi('summary',source.name+' · Reference only, excluded from AU filters',
      source.name+' · 仅供参考，不用于澳洲筛选'));
    if (source.url?.startsWith('https://')) details.append(linkFor(source.name,source.url));
    if (obs.date) details.append(element('span',' · '+obs.date));
    if (obs.valid_until) details.append(bi('span',' · Valid until '+obs.valid_until,' · 有效至 '+obs.valid_until));
    if (obs.scope) details.append(element('span',' · '+obs.scope));
    const grid=element('dl');
    for (const f of definitions) if (valid(obs.specs?.[f.key]) && !urbanFields.has(f.key) &&
        !issues.some(issue=>issue.field===f.key && issue.values.some(v=>v.reports.includes(obs)))) {
      grid.append(bi('dt',f.en,f.zh),bi('dd',...report(obs.specs,f.key)));
    }
    details.append(grid);
    if (obs.unverified_specs && Object.keys(obs.unverified_specs).length) details.append(unverifiedNote(obs.unverified_specs));
    box.append(details);
  }
  for (const record of variant.match_reviews||[]) {
    const other=data.variants.find(r=>r.id===record.id);
    if (!other) continue;
    box.append(part('p','fact-warning','Not merged with '+title(other)+' · '+record.fields.map(k=>byKey[k]?.en||k).join(', '),
      '关联待核，未合并到 '+title(other)+' · '+record.fields.map(k=>byKey[k]?.zh||k).join('、')));
  }
  $('#sheet').showModal();
  $('#sheet').scrollTop = 0;
}
function comparisonUrl(variants) {
  const slugs=uniq(variants.map(v=>v.urbanReview?.reviewSlug));
  if (slugs.length<2 || slugs.some(v=>!v)) return null;
  return urbanRegister.comparison+'?v='+encodeURIComponent(slugs.join(','));
}
function comparisonValue(row,{key}) {
  if (key==='registrations') return row.registrations ? fmt(row.registrations.count)+' · '+row.registrations.fuel : null;
  if (key==='model_year') return row.model_year || null;
  if (urbanFields.has(key) && row.urbanReview) {
    const values=entries(row,key,data);
    return values.length ? JSON.stringify([...values].sort()) : null;
  }
  const facts=localFacts(row).filter(obs=>valid(obs.specs[key]));
  if (!facts.length) return null;
  const rules=readingRules(key);
  const readings=uniq(facts.map(obs=>JSON.stringify([rules.scope(obs),rules.identity(obs)])));
  return JSON.stringify(readings.sort());
}

let compareCars;
function createComparison() {
  return CarsCore.comparisonPage(document,{
    market:'AU', text:plain,
    keyOf:row=>comparisons?.canPick(row.id) ? row.id : null,
    title:row=>plain(...names(row)),
    price(row) {
      const values=localFacts(row).map(obs=>obs.specs)
        .filter(spec=>priceField(spec)==='msrp' && valid(spec.price_aud)).map(spec=>spec.price_aud);
      return values.length ? 'MSRP '+priceSpan(values) : '';
    },
    groups:()=>detailGroups().map(([group,items])=>({
      label:plain(...group), fields:items.map(f=>({key:f.key,label:plain(f.en,f.zh)}))
    })),
    read:comparisonValue,
    cell(row,{key},value) {
      return ['registrations','model_year'].includes(key) ? element('td',String(value)) : specCell(data,row,key);
    },
    extra(variants) {
      const url=variants.length>=2 && publicLink(comparisonUrl(variants));
      if (url) return linkFor(plain('Compare on AI.Cars','在 AI.Cars 对比'),url);
    },
    changed(){updateStatus();}
  });
}

function tableValue(item,key) {
  const row = item.row;
  if (key === 'trim') {
    const cell = element('td');
    cell.append(variantLink(item));
    return cell;
  }
  const cell = element('td');
  const verdict=item.audit?.[key];
  if (verdict && verdict!=='agreed') cell.append(badgeFor(verdict));
  if (!row.fuels && ['range_km','fuel_l_100km','energy_kwh_100km','minutes'].includes(key) && item.values[key].length) {
    for (const text of uniq(localFacts(row).filter(o=>valid(o.specs[key])).map(o=>plain(...report(o.specs,key))))) {
      cell.append(element('div',text));
    }
    return cell;
  }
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
    const url=publicLink(ref.url);
    if (!url) continue;
    a.href=url;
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
  } else if (s.noa_status==='NGP hardware absent') {
    wrap.append(bi('p','This Australian version lacks the hardware required for NGP.',
      '此澳版车型缺少 NGP 所需的硬件。品牌公布的升级计划不适用于该版本。'));
  } else if (s.noa_status==='Not yet available in AU') {
    wrap.append(bi('p','This Ultra has NGP hardware. Australian activation is planned for 2027 and remains unconfirmed.',
      '此 Ultra 版本已配备 NGP 硬件。澳洲计划于 2027 年开放，目前尚未开通。'));
  } else if (s.noa_status==='Announced for AU') {
    wrap.append(bi('p','XPENG plans NGP in Australia in 2027. No activation or upgrade is confirmed for this version.',
      '小鹏计划于 2027 年在澳洲推出 NGP，尚未确认此版本能够使用或升级。'));
  } else {
    wrap.append(bi('p','Australian city driving is unconfirmed for this version.','此版本在澳洲能否使用城市领航仍需核实。'));
  }
  if (review.links.some(link=>link.source==='AI.Cars')) wrap.append(bi('p',...urbanCases[review.context]));
  wrap.append(urbanLinks(review),bi('small','Reviewed '+review.reviewed+' · Review by '+review.reviewBy,
    '核验于 '+review.reviewed+' · 复核期限 '+review.reviewBy));
  return wrap;
}
function sources() {
  const box = $('#sources');
  box.replaceChildren(bi('h2','Data sources','数据来源'));
  if (data.variants.some(v=>v.urbanReview)) {
    box.append(bi('p','Australian manufacturers confirm local City NOA offers. AI.Cars provides context. Reviewed '+urbanRegister.reviewed+'.',
      '城市 NOA 开放情况以澳洲官网为准。AI.Cars 供参考。核验日期 '+urbanRegister.reviewed+'。'));
    box.append(linkFor('AI.Cars',urbanRegister.comparison));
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
  basicResultCount=0;
  const panel=$('#evidence');
  const priorOpen = new Set([...panel.querySelectorAll('details[open]')].map(node=>node.id));
  panel.replaceChildren();
  const active=Object.keys(state.filters);
  panel.hidden = view==='fleet' || (!active.length && !relaxationHistory.length);
  if (panel.hidden) return;
  if (relaxationHistory.length) panel.append(action('text-button','Undo last relaxation','撤回上次放宽',()=>{
    state.filters=relaxationHistory.pop();
    startOver();redraw();
  }));
  if (gaps.length || !matches.length) {
    const row=part('div','gap-row');
    const details=element('details');
    details.id='missingBreakdown';
    details.open=priorOpen.has(details.id);
    const counts=gaps.map(keys=>keys.length);
    const low=counts.length ? Math.min(...counts) : 0, high=counts.length ? Math.max(...counts) : 0;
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
    if (gaps.length) row.append(details);
    const filters=basicConditions(state.filters);
    if (!matches.length && filters) {
      const count=findRows(rows,{...state,filters}).length;
      basicResultCount=count;
      if (count) row.append(action('text-button basic-search',
        'Use powertrain, MSRP and range ('+count+')','只筛动力、指导价和续航（'+count+' 款）',()=>{
          relaxFilters(active.filter(k=>!Object.hasOwn(filters,k)));
        }));
    }
    if (!matches.length && Object.keys(state.filters).length) {
      const n=Array.from(searchCandidates(rows,state)).length;
      row.append(action('text-button','Remove conditions · '+fmt(n)+' variants',
        '移除条件，保留搜索范围（'+fmt(n)+' 款）',()=>relaxFilters(active)));
    }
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
  if (!active.length) return;
  const diagnostics=element('details');
  diagnostics.id='diagnostics';
  diagnostics.open=priorOpen.has('diagnostics');
  const report=explainFilters(rows,state);
  const absent=report.details.filter(d=>report.total && d.missing===report.total);
  if (absent.length) {
    panel.prepend(part('p','absent-fields',
      'No local data for '+absent.map(d=>byKey[d.key].en).join(', ')+'. These filters require evidence.',
      '当前范围内以下条件缺少澳洲数据，无法核实匹配。'+absent.map(d=>byKey[d.key].zh).join('、')));
  }
  const best=report.details[0];
  if (!matches.length && best.gain) {
    panel.append(action('text-button', 'Remove '+byKey[best.key].en+' · '+best.gain+' matches',
      '移除'+byKey[best.key].zh+'可匹配 '+best.gain+' 款',()=>relaxFilters([best.key])));
  }
  diagnostics.append(bi('summary','Filter impact · '+fmt(report.total)+' candidates','条件影响 · '+fmt(report.total)+' 个候选版本'),
    bi('p','Counts overlap. Gains keep all other filters.','各项独立统计，可重叠。新增数保留其他条件。'));
  const list=part('div','diagnostic-list');
  for (const d of report.details) {
    const line=element('div');
    line.append(bi('span',filterText(d.key,d.rule,0),filterText(d.key,d.rule,1)),
      bi('span',d.failed+' excluded · '+d.missing+' unknown',d.failed+' 不符 · '+d.missing+' 缺失'),
      action('link-button','Remove (+'+d.gain+')','移除（+'+d.gain+'）',()=>relaxFilters([d.key])));
    list.append(line);
  }
  diagnostics.append(list);
  panel.append(diagnostics);
  if (!matches.length && report.near.length) {
    const preview=element('details');
    preview.id='nearMatches';
    preview.open=priorOpen.has(preview.id);
    preview.append(bi('summary','Closest variants · excluded from results and current exports',
      '接近的版本 · 不计入匹配和当前导出'));
    for (const {item,failed,missing} of report.near) {
      const line=part('div','near-variant');
      line.append(action('variant-link',...names(item.row),()=>openSheet(item.row)));
      if (!failed.length && active.every(key=>state.filters[key].core)) {
        const result=assess(item,Object.entries(state.filters));
        if (result?.pending.length) {
          const score=result.checked+'/'+(result.checked+result.pending.length);
          line.append(bi('b',score+' confirmed · pending',score+' 项已符合 · 其余待核'));
        }
      }
      for (const [keys,en,zh] of [[failed,'Outside filters','不符'],[missing,'Unknown','缺失']]) {
        if (keys.length) line.append(bi('span',en+' · '+keys.map(k=>byKey[k].en).join(', '),zh+' · '+keys.map(k=>byKey[k].zh).join('、')));
      }
      preview.append(line);
    }
    panel.append(preview);
  }
}
function updateStatus() {
  const review = oneMissing.length;
  const count = fmt(matches.length);
  if (view==='fleet') {
    const n=fmt(matches.reduce((acc,item)=>acc+item.row.total,0));
    ui('status',count+' models · '+n+' registered vehicles',count+' 个车系 · '+n+' 辆在册车辆');
  } else {
    ui('status',count+' matches · '+review+' for review · '+compareCars.size+' saved for comparison',
      count+' 个匹配版本 · 另有 '+review+' 个待核实 · 对比车 '+compareCars.size+' 款');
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
  const {perSource,twoSource,threeSource}=CarsCore.sourceCoverage(items,activeIds,item=>
    ((item.row || item).observations || []).filter(o=>!overseas(o)).map(o=>o.source));
  return {
    twoSource,
    threeSource,
    sources: activeIds.map(id => {
      const [en, zh] = summarySourceLabels[id] || [sourcesMap?.[id]?.name || id, (sourcesMap?.[id]?.name || id) + ' 覆盖'];
      return { id, en, zh, count: perSource[id] || 0 };
    }),
  };
}
const coverageExclusions=new Set(['trim','make','model','model_year','registrations','built','fuels',
  'total','count','coverage','sources','source','noa_sources','noa_ai']);
function* coverageItems(items) {
  for (const item of items) {
    const extra=reviewedFacts(item.row);
    const base=localFacts(item.row,[]);
    const reported=base.filter(o=>Object.hasOwn(summarySourceLabels,o.source));
    yield {item,reported,base,extra};
  }
}
function reportsField({specs},key) {
  if (key==='msrp' || key==='drive') return priceField(specs)===key && valid(specs.price_aud);
  if (key==='phone_key' && !valid(specs.phone_key)) return hasStandardPhoneKeyType(specs.key_types);
  return valid(specs[key]);
}
function coverageRows(items,full=false) {
  const initial=initialConditions();
  const keys=full ? definitions.map(f=>f.key).filter(k=>!coverageExclusions.has(k)) : Object.keys(initial);
  const stats=CarsCore.fieldCoverage(coverageItems(items),keys,{
    applicable:({item},key)=>applicable(item,key),
    classify({item,reported,base,extra},key) {
      const {row}=item;
      if (!item.values[key]?.length) {
        return row.reference_observations?.some(o=>reportsField(o,key)) ? {flags:['reference']} : null;
      }
      const flags=[];
      if (initial[key] && assess(item,[[key,initial[key]]])) flags.push('met');
      if (item.audit?.[key]==='conflict') flags.push('conflicts');
      for (const o of reported) if (reportsField(o,key)) flags.push(o.source);
      // Count a variant once, even when several grade documents agree.
      if (extra.length && !base.some(o=>reportsField(o,key)) &&
          !valid(row.urbanReview?.specs?.[key]) &&
          extra.some(o=>o.sha256 && row.manufacturer_evidence?.includes(o) && reportsField(o,key)) &&
          !extra.some(o=>!row.manufacturer_evidence?.includes(o) && reportsField(o,key))) flags.push('sheetOnly');
      if (extra.some(o=>reportsField(o,key)) || (urbanFields.has(key) && valid(row.urbanReview?.specs?.[key]))) flags.push('other');
      return {observed:true,flags};
    }
  });
  return stats.map(({field:key,total,observed:known,counts})=>({
    key,total,known,met:0,reference:0,carexpert:0,carsales:0,carfitt:0,other:0,conflicts:0,...counts
  })).sort((a,b)=>a.known/(a.total||1)-b.known/(b.total||1));
}
const coverageProfile=CarsCore.coverageProfile;
const focusFields=['drag_cd','sentry','city_noa','phone_key'];
const focusLabels={
  confirmed:['Confirmed value','已核实数值'], standard:['Standard','标配'], optional:['Optional','选装'],
  paid:['Subscription required','需有效订阅'], absent:['Not fitted','明确未配备'],
  pending:['Awaiting AU rollout','澳洲尚未开放'], planned:['Announcement only','仅有预告'],
  conflict:['Conflicting evidence','来源冲突'], legacy:['Legacy claim to verify','历史线索待核'],
  expired:['Review expired','已过复核期'], overseas:['Overseas only','仅有海外资料'],
  reference:['Reference only','仅供参考'], unknown:['Not documented','资料未披露']
};
function focusStatus(item,key) {
  const row=item.row, values=item.values[key]||[];
  const old=(row.observations||[]).some(o=>!overseas(o) && valid(o.unverified_specs?.[key]));
  const refs=(row.manufacturer_evidence||[]).filter(o=>valid(o.specs?.[key]));
  const external=(row.reference_observations||[]).some(o=>valid(o.specs?.[key]));
  const status=row.urbanReview?.specs?.noa_status;
  let kind;
  if (values.length>1 || item.audit?.[key]==='conflict' || key==='city_noa' && status==='Conflicting evidence') kind='conflict';
  else if (values.length) {
    const first=values[0];
    if (key==='drag_cd') kind='confirmed';
    else if (first==='Standard') kind='standard';
    else if (first==='Not fitted') kind='absent';
    else if (first==='Optional') kind='optional';
    else if (first==='Not yet available in AU') kind='pending';
    else if (first==='Subscription required'||first==='AU subscription (HW4 + OTA)') kind='paid';
    else kind='reference';
  } else if (refs.some(o=>o.valid_until<evidenceDay) || key==='city_noa' && status==='Needs review') kind='expired';
  else if (refs.some(o=>o.specs[key]==='Announced update') || key==='city_noa' && row.urbanReview?.plan) kind='planned';
  else if (old) kind='legacy';
  else if (refs.length) kind='reference';
  else if (external) kind='overseas';
  else kind='unknown';
  const rule=coreRule(coreByKey.get(key));
  const result=values.length && assess(item,[[key,rule]]);
  return {kind,old,known:!!values.length,met:!!result && !result.pending.length,external};
}
function focusValue(item,key,info) {
  if (info.kind==='confirmed') return 'Cd '+item.values[key][0];
  if (key==='city_noa' && info.kind==='absent' && item.values.noa_status?.includes('NGP hardware absent'))
    return plain('No NGP hardware','未配备 NGP 硬件');
  return plain(...focusLabels[info.kind]);
}
function focusSummary(item) {
  const summary=part('section','focus-summary');
  for (const key of focusFields) {
    const info=focusStatus(item,key), f=byKey[key];
    const cell=part('div','focus-fact');
    cell.append(bi('small',f.en,f.zh),element('strong',focusValue(item,key,info)));
    summary.append(cell);
  }
  return summary;
}
let focusKey='drag_cd', focusLimit=30;
function showFocus(pool) {
  if (!$('#focusReview').open) return;
  const target=$('#focusChoices'), filter=$('#focusFilter'), search=$('#focusSearch');
  const groups=focusFields.map(key=>pool.map(item=>({item,...focusStatus(item,key)})));
  const choices=groups[focusFields.indexOf(focusKey)];
  choices.forEach((entry,index)=>{entry.allFour=groups.every(group=>group[index].met);});
  target.replaceChildren(...focusFields.map((key,index)=>{
    const entries=groups[index],f=byKey[key];
    const tab=button(f.en,f.zh,()=>{
      focusKey=key; focusLimit=30; filter.value='all'; showFocus(pool);
      target.children[index].focus({preventScroll:true});
    },key===focusKey);
    const n=entries.filter(e=>e.known).length, m=entries.filter(e=>e.met).length;
    tab.append(element('span',plain(n+' known · '+m+' meet default','已知 '+n+' · 达标 '+m)));
    return tab;
  }));
  search.placeholder=plain('Find make or grade','搜索品牌或车型版本');
  const categories={
    all:['All statuses','全部状态'], met:['Meets default','符合默认条件'],
    four:['Meets all four','四项均达标'],
    reviewed:['Verified legacy claims','旧线索已复核'], unresolved:['Legacy claims pending','旧线索未确认'],
    ...focusLabels
  };
  const includes=(e,c)=>c==='all' || c==='four' && e.allFour || c==='met' && e.met || c==='reviewed' && e.old && e.known ||
    c==='unresolved' && e.old && !e.known || e.kind===c;
  const options=Object.entries(categories).map(([id,[en,zh]])=>{
    const count=choices.filter(e=>includes(e,id)).length;
    return [id,en+' ('+count+')',zh+'（'+count+'）',count];
  }).filter(opt=>['all','four'].includes(opt[0])||opt[3]);
  optionsFor(filter,options,options.some(opt=>opt[0]===filter.value)?filter.value:'all');
  const query=norm(search.value);
  const list=choices.filter(e=>includes(e,filter.value) && (!query ||
    norm(names(e.item.row).join(' ')).includes(query))).sort((a,b)=>Number(b.known)-Number(a.known));
  $('#focusTotal').textContent=plain(list.length+' versions',list.length+' 个版本');
  const container=$('#focusRows');
  const previous=container.scrollTop;
  container.replaceChildren(...list.slice(0,focusLimit).map(e=>{
    const row=e.item.row;
    const link=action('link-button',...names(row),()=>openSheet(row));
    const state=element('span',focusValue(e.item,focusKey,e));
    const source=localFacts(row).find(o=>valid(o.specs[focusKey]));
    const ref=source && evidence(data,source);
    const url=ref?.url || (focusKey==='city_noa' && row.urbanReview?.links?.[0]?.url);
    const line=part('div','focus-row');
    line.append(link,state,publicLink(url)?linkFor(ref?.name||plain('AU source','澳洲来源'),url):
      element('span',e.old?plain('Legacy claim','旧记录'):'—'));
    return line;
  }));
  if (!list.length) container.append(bi('p','No versions in this scope and status.','当前范围和核验状态下没有匹配版本。'));
  container.scrollTop=focusLimit>30 ? previous : 0;
  $('#moreFocus').hidden=list.length<=focusLimit;
}
function coverageGroup(items,scope) {
  if (scope==='recent') return items;
  const fuels={fuel:['Petrol','Diesel'],hybrid:['HEV','MHEV','PHEV']};
  return items.filter(item=>{
    const power=item.values.powertrain;
    if (!item.onSale) return false;
    if (scope==='sale') return true;
    if (scope==='bev') return power.includes('BEV');
    return power.length===1 && !!fuels[scope]?.includes(power[0]);
  });
}
function showCoverage() {
  const section=$('#fieldCoverage');
  section.hidden=view==='fleet';
  if (section.hidden || !section.open) return;
  const scope=$('#coverageScope').value;
  const pool=scope==='matches'?matches:coverageGroup(rows,scope);
  showFocus(pool);
  const query=norm($('#coverageSearch').value);
  const header=element('thead'),line=element('tr'),body=element('tbody');
  for (const title of [['Parameter','参数'],['Known in AU','澳版已知'],['Meets default','达到默认要求'],['Missing','缺失'],
    ['Overseas only','仅海外有值'],['CarExpert'],['carsales'],['CarFitt'],['AU checks','澳版专项'],['Sheet only','仅原表补齐'],['Conflicts','冲突']])
    line.append(bi('th',...title));
  header.append(line);
  const active=initialConditions();
  const full=$('#coverageAll').checked || !!query;
  const stats=coverageRows(pool,full);
  const summary=$('#specCoverageSummary');
  summary.hidden=!full;
  if (full) {
    const totals=coverageProfile(stats,pool.length);
    summary.textContent=plain(
      fmt(pool.length)+' variants · '+totals.reported+' fields with data · '+totals.mean.toFixed(1)+' per variant · '+fmt(totals.sheetOnly)+' cells supplied only by Australian documents',
      fmt(pool.length)+' 个版本 · '+totals.reported+' 项有数据 · 平均每版 '+totals.mean.toFixed(1)+' 项 · 仅澳版原表补齐 '+fmt(totals.sheetOnly)+' 格');
  }
  for (const stat of stats) {
    const f=byKey[stat.key];
    if (query && !norm([f.en,f.zh,f.key].join(' ')).includes(query)) continue;
    const tr=element('tr'), cell=element('td');
    const pct=stat.total ? 100*stat.known/stat.total : null;
    cell.textContent=pct==null?'—':stat.known+' / '+stat.total+' ('+pct.toFixed(1)+'%)';
    if (pct!=null) {
      const bar=element('progress');bar.max=stat.total;bar.value=stat.known;
      bar.setAttribute('aria-label',plain(f.en,f.zh));cell.append(bar);
    }
    tr.append(bi('th',f.en,f.zh),cell);
    for (const n of [active[stat.key]?stat.met:'—',stat.total-stat.known,stat.reference,stat.carexpert,stat.carsales,stat.carfitt,stat.other,stat.sheetOnly||0,stat.conflicts])
      tr.append(element('td',String(n)));
    body.append(tr);
  }
  if (!body.childElementCount) {
    const tr=element('tr'),cell=bi('td','No such parameter','找不到该参数');cell.colSpan=line.childElementCount;tr.append(cell);body.append(tr);
  }
  $('#coverageTable').replaceChildren(header,body);
}
function overview(columns) {
  showCoverage();
  const fleet = view==='fleet';
  $('#auditStats').hidden=fleet;
  if (!fleet) {
    const totals={agreed:0,conflict:0,pending:0};
    for (const item of rows) for (const verdict of Object.values(item.audit)) totals[verdict]++;
    ui('auditStats','36-month attributes · '+fmt(totals.agreed)+' agree · '+fmt(totals.conflict)+' conflicts · '+fmt(totals.pending)+' to check',
      '近三年属性 · 一致 '+fmt(totals.agreed)+' · 冲突 '+fmt(totals.conflict)+' · 待核 '+fmt(totals.pending));
  }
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
      makeCell('totalCount', '36-month scope', '近三年范围', rows.length),
      multi,
      ...stats.sources.map(s => makeCell(s.id + 'Count', s.en, s.zh, s.count)),
      makeCell('columnCount', 'Visible columns', '可见列', columns.length),
    ];
  }
  $('#summary').replaceChildren(...cells);
  $('#centerVisibleCount').textContent=fmt(modelGroups.length);
  $('#centerVariantCount').textContent=fmt(matches.length);
  if (modelGroups.length) ui('mobileViewResults','View '+modelGroups.length+' models','查看 '+modelGroups.length+' 个车系');
  else if (basicResultCount) ui('mobileViewResults','Use power, MSRP & range ('+basicResultCount+')','只筛动力、指导价和续航（'+basicResultCount+' 款）');
  else if (!$('#evidence').hidden) ui('mobileViewResults','View missing specs','查看缺项');
  else ui('mobileViewResults','Adjust filters','调整筛选条件');
  updateStatus();
}
// Units come from the published field definitions, never from a vehicle value.
function evidenceUnit(field) {
  const descriptor=byKey[field];
  if (!descriptor?.number) return null;
  if (field==='noa_monthly') return 'AUD/month';
  if (field==='pass_noise_dba') return 'dB(A)';
  if (field==='rating_year') return 'year';
  if (field==='stars') return 'stars';
  if (field==='steering_turns') return 'turns';
  if (field.endsWith('_ratio') || field==='compression' || field==='drag_cd_digital') return '1';
  if (field.endsWith('_count') || ['cylinders','speakers','climate_zones'].includes(field)) return 'count';
  return descriptor.en.match(/\(([^()]+)\)$/)?.[1]??null;
}

// Shared snapshot fields use the same reviewed readings as the filter index.
const marketEvidence=CarsCore.evidenceCatalogue({
  unit:evidenceUnit,
  localFields:()=>definitions.map(f=>f.key).filter(k=>!coverageExclusions.has(k)),
  market:'AU',fields:Object.fromEntries(Object.keys(CarsCore.vehicleFields).map(key=>[key,key])),
  identify:({row})=>({id:row.id,make:row.make,model:row.model,year:row.model_year,trim:row.trim}),
  read(item,key) {
    const status=item.audit?.[key];
    const focus=focusFields.includes(key) ? focusStatus(item,key).kind : '';
    return {values:item.values[key]||[],applicable:applicable(item,key),conflict:status==='conflict'||focus==='conflict',
      pending:status==='pending'||['planned','pending','expired','legacy','reference','overseas'].includes(focus)};
  },
  reports({row},key) {
    const reports=[];
    for (const obs of localFacts(row)) {
      if (!reportsField(obs,key)) continue;
      reports.push({source:obs.source,sourceId:obs.source_id||obs.peer_id||obs.slug,date:obs.date,
        scope:scopeOf(obs.specs,['msrp','drive'].includes(key)?'price_aud':key),
        value:['msrp','drive'].includes(key) ? obs.specs.price_aud :
          key==='phone_key' ? obs.specs[key]??obs.specs.key_types : obs.specs[key],reference:obs.sha256||obs.url,status:obs.status||'local'});
    }
    if (key==='city_noa' && row.urbanReview?.specs?.noa_status) {
      const facts=row.urbanReview.specs;
      reports.push({source:'urbanReview',scope:key,value:facts.city_noa??null,status:facts.noa_status,
        reference:facts.noa_sources??null});
    } else if (urbanFields.has(key) && valid(row.urbanReview?.specs?.[key])) {
      const review=row.urbanReview;
      reports.push({source:'urbanReview',scope:review.scope??key,date:review.reviewed,
        value:review.specs[key],status:review.specs.noa_status,reference:review.specs.noa_sources??null});
    }
    return reports;
  }
});
let updateEvidence;
const catalogueApp=CarsCore.catalogueApp({
  configure:configureView,layout:updateLayout,
  filters(){renderCenterFilters();renderFieldEditor();},
  history:historyList,columnsPanel:columnList,sort:sortLevels,afterRedraw:sources,
  prepare() {
    state.filters=requiredFilters(state.filters,view);
    tableEpoch++;
    clearCells?.();
    $('#enumPopup').hidden=true;
    syncConditions();
  },
  query:()=>classifyRows(rows,state),
  receive(exact,review,gaps){matches=exact;oneMissing=review;renderEvidence(gaps);},
  group(exact){modelGroups=groupModels(exact,state.cardOrder);return modelGroups;},
  columns(_,editingRange) {
    // Keep the edited filter and the body on the same column snapshot.
    const keepHeader=editingRange===true && mode==='table' && tableColumns!==null &&
      $('#tableHead').contains(document.activeElement);
    return {columns:keepHeader ? tableColumns : visibleColumns(),keepHeader};
  },
  overview(_,groups,columns){overview(columns);},
  tableMode:()=>mode==='table',cards:showCards,
  table:(_,columns,keepHeader)=>renderTable(columns,keepHeader)
});
function render(editingRange=false) { catalogueApp.render(editingRange); }
function redraw() { catalogueApp.redraw(); }
function updateLayout() {
  CarsCore.renderView(tableUI,mode==='table',{heroInTable:false});
  CarsCore.renderSidebar(tableUI,collapsed,(button,hidden)=>
    label(button,...(hidden?['Show sidebar','显示侧栏']:['Hide sidebar','隐藏侧栏'])));
  $('#tableDisplayMode').value=allRows?'all':'paged';
  $('#pageSize').disabled=$('#applyPageSize').disabled=allRows;
}
function changeMode(value) {
  mode=value;
  updateLayout();render();
}
function panelToggle(el) {
  CarsCore.bindPanel(el,$('#'+el.getAttribute('aria-controls')),(button,hidden)=>
    label(button,...(hidden ? ['Expand','展开']:['Collapse','收起'])));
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
function configureView() {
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
  $('#saleScopeSection').setAttribute('aria-label',plain('Sales status filter','在售范围切换'));
  $('#saleScopeSection .segmented').setAttribute('aria-label',plain('Sales status','在售范围'));
  $('#saleScopeOnSale').title=plain('Only cars confirmed on sale by the recorded sources and already launched. Unknown status is excluded.',
    '只显示已保存来源确认在售且上市时间已到的车型；未知状态不算在售。');
  $('#saleScopeAll').title=plain('Cars launched in the last 36 months, including unknown sales status. Other filters still apply.',
    '显示近36个月上市的车型，含未知销售状态；仍受其它已选条件约束。');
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
  updateEvidence(fleet ? null : coverageGroup(rows,'sale'));
  compareCars.refresh(fleet ? [] : rows.map(item=>item.row),!fleet);
}
function refreshSaleMonth() {
  const previous=views.specs;
  const today=urbanToday();
  if (!previous || (previous.scopeMonth===beijingMonth() && evidenceDay===today)) return;
  if (evidenceDay!==today) reviewCatalogue(data,today);
  const latest=initView(false);
  latest.config=previous.config;
  views.specs=latest;
  if (view==='specs') switchView('specs');
}
function switchView(next) {
  detachHistory();
  relaxationHistory=[];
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
const catalogueLabels={
  coreHeading:'Core filters|核心条件',commonHeading:'Common filters|常见条件',
  clearCoreFilters:'Clear common & field filters|清空常见和字段条件',restoreCoreDefaults:'Reset common filters|恢复常见条件默认值',
  applyFilterRefresh:'Refresh|应用刷新',displayLabel:'Variant display|SKU 显示方式',
  rowsPerPage:'Rows per page|每页条数',applyPageSize:'Apply page size|应用每页条数',
  fieldHeading:'Field filters|字段筛选',applyFieldFilter:'Apply|添加条件',
  applyObservedFieldFilter:'Has value|有有效值',clearFieldFilters:'Clear|清空筛选',
  historyHeading:'Filter history|筛选历史',historyCode:'Transfer code|同步码',copySyncId:'Copy code|复制同步码',
  loadHistory:'Load|载入',columnsHeading:'Columns|显示列',showCoreColumns:'Common|常用',showAllColumns:'All|全部',
  findColumn:'Find a column|查找列',downloadsHeading:'Data files|原始文件',
  centerMode:'Filter centre|筛选中心',tableMode:'Table / Advanced|数据表/高级模式',search:'Search|搜索',
  saveHistory:'Save filters|保存筛选',exportCsv:'Export CSV|导出当前 CSV',exportJson:'Export JSON|导出当前 JSON',
  loadMoreCards:'Load more|加载更多',sortTitle:'Custom order|自定义排序',
  sortHint:'Separate priority values with commas or line breaks. Drag across cells and copy to a spreadsheet.|优先值可用逗号或换行分隔。拖选单元格后可复制到电子表格。',
  addSortLevel:'Add sort level|增加排序级别',clearSortLevels:'Clear order|清空排序'
};
function setup(catalogue) {
  CarsCore.catalogueShell(document,{
    layout:{active:'Active filters · 已选条件'},
    modeLabel:'Mode · 模式切换',search:'Model or feature',reset:'Restore default filters',cards:'Matching models',
    label(node,key) {
      if (key!=='toggleSidePanel') node.dataset.ui=catalogueLabels[key];
    }
  });
  tableUI=CarsCore.catalogueElements(document,[],'pager');
  CarsCore.mountCatalogue(document);
  const controls=$('#centerConditionList');
  CarsCore.bindFilterTabs(controls,(id,focus)=>{
    if (CarsCore.activateFilterTab(controls,id,focus)) activeCategory=id;
  });
  data=catalogue;
  updateEvidence=CarsCore.evidencePanel(document,marketEvidence,{
    labels:()=>({title:plain('On-sale coverage · compare 15 or choose a field','在售参数覆盖 · 15 项对照与按字段核查'),
      group:plain('15 shared fields','15 个共用字段'),search:plain('Find a field','查找字段'),
      select:plain('Evidence field','选择核对字段'),none:plain('No fields found','未找到字段'),
      download:plain('Download evidence (JSON)','下载逐款依据（JSON）'),
      headings:[['Field','参数'],['Reported','已知'],['Missing','缺失'],['Conflict','冲突'],['Review','待核'],['Coverage','覆盖率']].map(pair=>plain(...pair))}),
    caption:(_,field)=>plain(byKey[field].en,byKey[field].zh),fileName:'au-evidence.json'
  });
  $('#fieldCoverage').ontoggle=showCoverage;
  $('#focusReview').ontoggle=showCoverage;
  $('#focusFilter').onchange=$('#focusSearch').oninput=()=>{focusLimit=30;showCoverage();};
  $('#moreFocus').onclick=()=>{focusLimit+=30;showCoverage();};
  $('#coverageScope').onchange=$('#coverageAll').onchange=$('#coverageSearch').oninput=showCoverage;
  reviewCatalogue(data);
  comparisons=indexComparisons(data.variants);
  compareCars=createComparison();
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
  CarsCore.bindCatalogue(document,{
    mode:changeMode,scope(value){state.saleScope=value;startOver();redraw();},
    search(value){state.q=value;startOver();render();},
    reset:resetView,save:saveCurrent,clearCommon:()=>setCommon(false),resetCommon:()=>setCommon(true),
    refresh(){startOver();redraw();},more(){limit+=30;showCards();},
    order(value){state.cardOrder=value;limit=30;render();},
    csv:()=>downloadFile('csv','current'),json:()=>downloadFile('json','current')
  });
  clearCells=bindCellSelection();
  $('#modelPicker').onclick=$('#sideModelPicker').onclick=openModels;
  $('#clearAllFilters').onclick=clearFilters;
  setInterval(refreshSaleMonth,60000);
  document.addEventListener('visibilitychange',refreshSaleMonth);
  $('#clearFieldFilters').onclick=()=>{
    relaxationHistory=[];
    state.filters=Object.fromEntries(Object.entries(state.filters).filter(([k,r])=>r.core));
    startOver();redraw();
  };
  $('#mobileViewResults').onclick=()=>{
    if (!modelGroups.length && basicResultCount) $('#evidence .basic-search')?.click();
    const target = modelGroups.length ? $('#cardList') : $('#evidence').hidden ? $('#centerConditionList') : $('#evidence');
    const details = target === $('#evidence') && target.querySelector('details');
    if (details) details.open=true;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  };
  $('#toggleSidePanel').onclick=()=>{collapsed=!collapsed;updateLayout();};
  $('#saveLocal').onclick=saveCurrent;
  bindHistoryFiles();
  $('#copySyncId').onclick=copyCode;
  $('#loadHistory').onclick=loadCode;
  $('#columnSearch').oninput=columnList;
  $('#showCoreColumns').onclick=()=>{state.columns=[...views[view].initial.columns];columnList();render();};
  $('#showAllColumns').onclick=()=>{state.columns=fields.map(f=>f.key);columnList();render();};
  const pageTo=n=>{page=n;render();$('#tableWrap').scrollTop=0;};
  CarsCore.bindPager(tableUI,{
    current:()=>({page,size:pageSize}),
    go:pageTo,
    resize:size=>{pageSize=size;pageTo(1);},
    display:all=>{allRows=all;updateLayout();pageTo(1);}
  });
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
  $('#tableHead').addEventListener('focusout', event=>{
    if (!event.target.dataset.bound) return;
    requestAnimationFrame(()=>{
      if (mode!=='table' || $('#tableHead').contains(document.activeElement) || !tableColumns) return;
      const next=visibleColumns();
      if (next.length!==tableColumns.length || next.some((field,i)=>field!==tableColumns[i])) render();
    });
  });
}
// Keep the unsealed path for local demos. Production pins the byte stream in the page.
function catalogueRequest(start=0) {
  const declaration=document.querySelector('meta[name="au-catalogue"]');
  const pin=declaration?.content;
  if (!declaration) return {cache:'no-cache'};
  if (!/^\d{8}T\d{6}Z [1-9]\d{0,7} [0-9a-f]{64}$/.test(pin)) throw Error('Invalid catalogue manifest');
  const size=Number(pin.split(' ')[1]);
  if (size>=24*1024*1024 || start>=size) throw Error('Invalid catalogue size');
  const end=Math.min(size,start+4*1024*1024)-1;
  return {cache:'no-store',headers:size>8*1024*1024 ? {Range:'bytes='+start+'-'+end} : {}};
}
async function readCatalogue(response) {
  if (!response.ok) throw Error('Catalogue unavailable');
  const pin=document.querySelector('meta[name="au-catalogue"]')?.content;
  if (!pin) return response.json();
  const [batch,bytes,hash]=pin.split(' ');
  const parsed=await CarsCore.verifiedRanges(response,{
    size:Number(bytes),digest:hash,subtle:crypto.subtle,blockSize:4*1024*1024,maxBytes:24*1024*1024-1,
    read:start=>fetch('./catalogue.json',catalogueRequest(start))
  });
  if (parsed.batch!==batch || parsed.demo!==false || parsed.market!=='AU') throw Error('Catalogue mismatch');
  return parsed;
}
async function loadCatalogue() {
  const request=catalogueRequest();
  return readCatalogue(await fetch('./catalogue.json',request));
}
// Load after the functions used by the offline audit and tests.
loadCatalogue().then(setup).catch(() => {
  label($('#dataMeta'),'Catalogue unavailable or out of sync. Reload to retry.','车辆目录暂时无法加载或版本不一致，请刷新重试。');
});
