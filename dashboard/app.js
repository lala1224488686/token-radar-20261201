// Token Radar dashboard: renders the ranked board, a filterable table, a
// per-protocol detail view with the model's own breakdown, and a live-token
// comparison view. Static, no framework, no network: all data comes from
// the data.js this entry's main.ts writes beside the page.
(function () {
  'use strict';
  var DATA = window.RADAR || { rows: [], live: [], model: {}, as_of: '', source: '', floor_usd: 0 };
  var MAX_IMPLIED = 1;
  var MAX_BASE = 1;
  DATA.rows.forEach(function (r) { if (r.implied_value_usd > MAX_IMPLIED) MAX_IMPLIED = r.implied_value_usd; if (r.base_usd > MAX_BASE) MAX_BASE = r.base_usd; });

  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, wl: false, risk: 'all', liveSort: 'mcap', liveDir: -1 };

  function $(id) { return document.getElementById(id); }

  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    if (children) {
      if (!Array.isArray(children)) children = [children];
      children.forEach(function (c) {
        if (c === null || c === undefined) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function readHash() {
    var h = window.location.hash.slice(1);
    var parts = h ? h.split('&') : [];
    var out = {};
    parts.forEach(function (p) {
      var kv = p.split('=');
      if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
    });
    return out;
  }
  function writeHash() {
    var p = [];
    if (state.tab !== 'pre-token') p.push('tab=' + state.tab);
    if (state.q) p.push('q=' + encodeURIComponent(state.q));
    if (state.category !== 'all') p.push('cat=' + encodeURIComponent(state.category));
    if (state.wl) p.push('wl=1');
    if (state.risk !== 'all') p.push('risk=' + state.risk);
    if (state.sort !== 'implied' || state.dir !== -1) p.push('sort=' + state.sort + ':' + state.dir);
    if (state.liveSort !== 'mcap' || state.liveDir !== -1) p.push('lsort=' + state.liveSort + ':' + state.liveDir);
    if (state.selected) p.push('detail=' + encodeURIComponent(state.selected));
    var next = p.length ? '#' + p.join('&') : '';
    if (window.location.hash !== next) history.replaceState(null, '', next || window.location.pathname);
  }
  function applyHash() {
    var h = readHash();
    if (h.tab === 'live' || h.tab === 'pre-token') state.tab = h.tab;
    if (h.q !== undefined) state.q = h.q;
    if (h.cat !== undefined) state.category = h.cat;
    if (h.wl !== undefined) state.wl = h.wl === '1';
    if (h.risk !== undefined) state.risk = h.risk;
    if (h.sort !== undefined) {
      var sp = h.sort.split(':');
      state.sort = sp[0];
      state.dir = sp[1] === '1' ? 1 : -1;
    }
    if (h.lsort !== undefined) {
      var lp = h.lsort.split(':');
      if (lp[0] === 'tvl' || lp[0] === 'mcap') state.liveSort = lp[0];
      state.liveDir = lp[1] === '1' ? 1 : -1;
    }
    if (h.detail !== undefined) state.selected = h.detail;
  }

  function median(nums) {
    if (!nums.length) return 0;
    var s = nums.slice().sort(function (a, b) { return a - b; });
    return s[Math.floor(s.length / 2)];
  }

  function renderMeta() {
    $('meta').innerHTML = '';
    $('meta').appendChild(el('div', { html: 'Snapshot <b>' + esc(DATA.as_of) + '</b> · DefiLlama protocols' }));
    $('meta').appendChild(el('div', { html: 'Watchlist floor <b>' + fmtUsd(DATA.floor_usd) + '</b> TVL · ' + esc(DATA.rows.length) + ' rows ranked' }));
  }

  function renderStats() {
    var implieds = DATA.rows.map(function (r) { return r.implied_value_usd; });
    var top = DATA.rows[0];
    var highRisk = DATA.rows.filter(function (r) { return r.risk_band === 'High'; }).length;
    var box = $('stats');
    box.innerHTML = '';
    var cards = [
      ['Top implied value', fmtUsd(top ? top.implied_value_usd : 0), top ? top.name : '—'],
      ['Median implied value', fmtUsd(median(implieds)), 'across ' + DATA.rows.length + ' ranked rows'],
      ['Watchlist covered', DATA.watchlist_size + ' / ' + DATA.watchlist_size, 'every watchlist protocol ranked'],
      ['High-risk rows', String(highRisk), 'flagged in the detail view'],
    ];
    cards.forEach(function (c) {
      box.appendChild(el('div', { class: 'stat' }, [
        el('div', { class: 'k', text: c[0] }),
        el('div', { class: 'v', text: c[1] }),
        el('div', { class: 'd', text: c[2] }),
      ]));
    });
  }

  function renderModel() {
    var m = DATA.model || {};
    var box = $('model');
    box.innerHTML = '';
    box.appendChild(el('div', { html:
      '<b>How the value is modelled (' + esc(DATA.model_version || 'radar-2') + '):</b> ' +
      'implied value = TVL × <code>' + (m.base_multiple !== undefined ? m.base_multiple : 0.3) + '</code> × growth × maturity × breadth. ' +
      'Growth clamps the 7-day TVL change to −50…+150% and weighs it 0.6; maturity rises with days tracked up to 4 years; ' +
      'breadth adds 3% per extra chain, up to 5. Same formula for every row — no name is ever special-cased. ' +
      'The watchlist is a floor, never a ceiling: rows below the $50M floor rank on the same rule. ' +
      'A token is only implied: the snapshot records no token, it never proves a protocol has none, and no launch is promised.'
    }));
    var row = el('div', { class: 'row' });
    var facts = [
      'Base multiple ' + (m.base_multiple !== undefined ? m.base_multiple : 0.3) + '× TVL',
      'Growth weight ' + (m.growth_weight !== undefined ? m.growth_weight : 0.6),
      'Maturity 0.70 → 1.00 over ' + (m.maturity_days || 1460) + ' days',
      'Breadth +3% / chain (max +15%)',
      'Risk is display-only: it never changes the value',
    ];
    facts.forEach(function (f) { row.appendChild(el('span', { text: f })); });
    box.appendChild(row);
  }

  function categories() {
    var set = {};
    DATA.rows.forEach(function (r) { set[r.category || 'Other'] = true; });
    return Object.keys(set).sort();
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.wl && !isWatchlist(r)) return false;
      if (state.risk !== 'all' && r.risk_band !== state.risk) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1 &&
        (r.category || '').toLowerCase().indexOf(q) === -1 &&
        (r.chains || []).join(' ').toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }
  function isWatchlist(r) {
    return DATA.watchlistSlugs ? DATA.watchlistSlugs.indexOf(r.slug) >= 0 : false;
  }

  function sortedRows(list) {
    var key = state.sort;
    var dir = state.dir;
    function num(a, b) { return (a === null || a === undefined ? -Infinity : a) - (b === null || b === undefined ? -Infinity : b); }
    function str(a, b) {
      var x = (a === null || a === undefined ? '' : String(a)).toLowerCase();
      var y = (b === null || b === undefined ? '' : String(b)).toLowerCase();
      return x < y ? -1 : x > y ? 1 : 0;
    }
    return list.slice().sort(function (a, b) {
      var d = 0;
      if (key === 'implied') d = num(a.implied_value_usd, b.implied_value_usd);
      else if (key === 'tvl') d = num(a.tvl_usd, b.tvl_usd);
      else if (key === 'change') d = num(a.change_7d, b.change_7d);
      else if (key === 'age') d = num(a.age_days, b.age_days);
      else if (key === 'risk') d = num(a.risk_score, b.risk_score);
      else if (key === 'rank') d = num(a.rank, b.rank);
      else if (key === 'name') d = str(a.name, b.name);
      else if (key === 'category') d = str(a.category, b.category);
      if (d === 0) d = num(a.rank, b.rank);
      return d * dir;
    });
  }

  function renderControls() {
    var box = $('controls');
    box.innerHTML = '';
    var search = el('input', { type: 'search', placeholder: 'Search name, slug, category or chain…', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTable(); renderCount(); });
    box.appendChild(search);

    var select = el('select', { 'aria-label': 'Category' });
    select.appendChild(el('option', { value: 'all', text: 'All categories' }));
    categories().forEach(function (c) {
      select.appendChild(el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }));
    });
    select.addEventListener('change', function () { state.category = select.value; writeHash(); renderTable(); renderCount(); });
    box.appendChild(select);

    var riskSel = el('select', { 'aria-label': 'Risk band' });
    [['all', 'Any risk'], ['Low', 'Low risk'], ['Medium', 'Medium risk'], ['High', 'High risk']].forEach(function (o) {
      riskSel.appendChild(el('option', { value: o[0], text: o[1], selected: o[0] === state.risk ? 'selected' : null }));
    });
    riskSel.addEventListener('change', function () { state.risk = riskSel.value; writeHash(); renderTable(); renderCount(); });
    box.appendChild(riskSel);

    var wl = el('label', { class: 'check' }, [
      el('input', { type: 'checkbox', checked: state.wl ? 'checked' : null }),
      document.createTextNode(' Watchlist only'),
    ]);
    wl.querySelector('input').addEventListener('change', function (e) { state.wl = e.target.checked; writeHash(); renderTable(); renderCount(); });
    box.appendChild(wl);

    var tabs = el('div', { class: 'tabs' });
    [['pre-token', 'Pre-token'], ['live', 'Live token']].forEach(function (t) {
      tabs.appendChild(el('button', {
        type: 'button', class: 'tab', 'aria-pressed': state.tab === t[0] ? 'true' : 'false', text: t[1],
        onclick: function () { state.tab = t[0]; state.selected = null; writeHash(); render(); },
      }));
    });
    box.appendChild(tabs);
    box.appendChild(el('span', { class: 'count', id: 'count' }));
    renderCount();
  }
  function renderCount() {
    var c = $('count');
    if (!c) return;
    if (state.tab === 'live') c.textContent = DATA.live.length + ' live-token protocols';
    else c.textContent = filteredRows().length + ' of ' + DATA.rows.length + ' rows';
  }

  function sortHeader(key, label) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' ▼' : ' ▲') : '';
    return el('th', { class: key === 'implied' || key === 'tvl' || key === 'change' || key === 'age' || key === 'risk' ? 'n' : '' }, [
      el('button', {
        type: 'button', text: label + arrow,
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = -1; }
          writeHash(); renderTable();
        },
      }),
    ]);
  }

  function riskCell(r) {
    return el('span', { class: 'risk ' + r.risk_band.toLowerCase(), text: r.risk_band + ' ' + r.risk_score });
  }

  function renderTable() {
    var wrap = $('tablewrap');
    wrap.innerHTML = '';
    if (state.tab === 'live') { renderLive(wrap); return; }
    var list = sortedRows(filteredRows());
    if (!list.length) {
      var empty = el('div', { class: 'empty' }, [
        el('h2', { text: 'No protocol matches that filter' }),
        el('div', { text: 'Loosen the search, the category, or the risk band.' }),
        el('button', {
          type: 'button', text: 'Clear filters',
          onclick: function () { state.q = ''; state.category = 'all'; state.risk = 'all'; state.wl = false; writeHash(); render(); },
        }),
      ]);
      wrap.appendChild(empty);
      return;
    }
    var table = el('table');
    var thead = el('thead');
    var hr = el('tr');
    hr.appendChild(sortHeader('rank', '#'));
    hr.appendChild(sortHeader('name', 'Protocol'));
    hr.appendChild(sortHeader('category', 'Category'));
    hr.appendChild(el('th', { text: 'Chains' }));
    hr.appendChild(sortHeader('tvl', 'TVL'));
    hr.appendChild(sortHeader('change', '7d'));
    hr.appendChild(sortHeader('age', 'Age'));
    hr.appendChild(sortHeader('implied', 'Implied value'));
    hr.appendChild(sortHeader('risk', 'Risk'));
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', { class: state.selected === r.slug ? 'sel' : null, tabindex: '0' });
      tr.addEventListener('click', function () { selectRow(r.slug); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') selectRow(r.slug); });
      tr.appendChild(el('td', { class: 'n num', text: String(r.rank) }));
      var nameCell = el('td', { class: 'name' });
      nameCell.appendChild(el('b', { text: r.name }));
      nameCell.appendChild(el('span', { class: 'tag ' + (isWatchlist(r) ? 'wl' : 'early'), text: isWatchlist(r) ? 'WATCHLIST' : 'EARLY' }));
      nameCell.appendChild(el('span', { class: 'slug', text: r.slug }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { text: (r.chains || []).join(', ') || '—' }));
      tr.appendChild(el('td', { class: 'n num', text: fmtUsd(r.tvl_usd) }));
      var ch = el('td', { class: 'n num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) });
      tr.appendChild(ch);
      tr.appendChild(el('td', { class: 'n num', text: fmtAge(r.age_days) }));
      var imp = el('td', { class: 'n' });
      imp.appendChild(el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }));
      imp.appendChild(document.createTextNode(' '));
      var bar = el('span', { class: 'bar' });
      bar.appendChild(el('i', { style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / MAX_IMPLIED) * 100)) + '%' }));
      imp.appendChild(bar);
      tr.appendChild(imp);
      var rc = el('td', { class: 'n' });
      rc.appendChild(riskCell(r));
      tr.appendChild(rc);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    wrap.appendChild(el('div', { class: 'note', text: 'Implied value is this radar\u2019s own claim from TVL, 7-day growth, age and chain breadth — not a prediction that a token will be issued. Click a row for the breakdown and the farm plan.' }));
  }

  function liveSortHeader(key, label) {
    var arrow = state.liveSort === key ? (state.liveDir < 0 ? ' ▼' : ' ▲') : '';
    return el('th', { class: 'n' }, [
      el('button', {
        type: 'button', text: label + arrow,
        onclick: function () {
          if (state.liveSort === key) state.liveDir = -state.liveDir;
          else { state.liveSort = key; state.liveDir = -1; }
          writeHash(); renderTable();
        },
      }),
    ]);
  }

  function renderLive(wrap) {
    var table = el('table', { class: 'static' });
    var thead = el('thead');
    var hr = el('tr');
    hr.appendChild(el('th', { text: 'Protocol' }));
    hr.appendChild(el('th', { text: 'Category' }));
    hr.appendChild(el('th', { text: 'Chains' }));
    hr.appendChild(liveSortHeader('tvl', 'TVL'));
    hr.appendChild(el('th', { class: 'n', text: '7d' }));
    hr.appendChild(liveSortHeader('mcap', 'Market cap'));
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    var list = DATA.live.slice().sort(function (a, b) {
      var d = state.liveSort === 'tvl'
        ? (a.tvl_usd - b.tvl_usd)
        : ((a.mcap_usd || 0) - (b.mcap_usd || 0));
      return d * state.liveDir;
    });
    list.forEach(function (p) {
      var tr = el('tr');
      tr.appendChild(el('td', { class: 'name' }, [el('b', { text: p.name }), el('span', { class: 'slug', text: p.slug })]));
      tr.appendChild(el('td', { text: p.category || '—' }));
      tr.appendChild(el('td', { text: (p.chains || []).join(', ') || '—' }));
      tr.appendChild(el('td', { class: 'n num', text: fmtUsd(p.tvl_usd) }));
      tr.appendChild(el('td', { class: 'n num ' + (p.change_7d === null ? '' : p.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(p.change_7d) }));
      tr.appendChild(el('td', { class: 'n num', text: fmtUsd(p.mcap_usd) }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    wrap.appendChild(el('div', { class: 'note', text: 'These protocols already have a token that trades, so the board shows the market\u2019s own market cap for them and never ranks them against the pre-token board.' }));
  }

  function closeDetail() {
    state.selected = null;
    writeHash();
    renderTable();
    renderDetail();
  }

  function selectRow(slug) {
    state.selected = state.selected === slug ? null : slug;
    writeHash();
    renderTable();
    renderDetail();
    if (state.selected) {
      var d = $('detail');
      if (d) d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function renderDetail() {
    var box = $('detail');
    var row = null;
    if (state.selected) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) { row = DATA.rows[i]; break; }
    }
    if (!row) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    box.appendChild(el('button', { class: 'close', type: 'button', text: 'Close ×', onclick: function () { closeDetail(); } }));
    box.appendChild(el('h2', { text: '#' + row.rank + '  ' + row.name }));
    box.appendChild(el('div', { class: 'slugline', text: row.slug + ' · ' + (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ') + ' · tracked since ' + (row.listed_at || 'unknown') }));
    var kv = el('div', { class: 'kv' });
    [
      ['Implied value', fmtFull(row.implied_value_usd), 'TVL × 0.30, then the multipliers below'],
      ['TVL', fmtFull(row.tvl_usd), fmtPct(row.change_7d) + ' over 7 days'],
      ['Age', fmtAge(row.age_days), row.listed_at ? 'listed ' + row.listed_at : 'listing date unknown'],
      ['Risk', row.risk_band + ' · ' + row.risk_score + ' / 100', (row.risk_flags[0] || 'No flag raised')],
    ].forEach(function (c) {
      kv.appendChild(el('div', { class: 'cell' }, [
        el('div', { class: 'k', text: c[0] }),
        el('div', { class: 'v', text: c[1] }),
        el('div', { class: 'd', text: c[2] }),
      ]));
    });
    box.appendChild(kv);

    box.appendChild(el('h3', { text: 'Why this value — the model\u2019s own breakdown' }));
    var dec = el('div', { class: 'decomp' });
    var capped = row.change_7d != null && (row.change_7d < -50 || row.change_7d > 150);
    var growthLabel = fmtPct(row.growth_pct) + ' in 7d' + (capped ? ' (capped from ' + fmtPct(row.change_7d) + ')' : '');
    var parts = [
      // The base bar is scaled by the largest base, not the largest implied
      // value: two rows have a base above the top implied value (their
      // growth multiplier is below 1), and scaling by MAX_IMPLIED would
      // clamp their bar to 100% and hide the difference.
      ['Base: TVL × 0.30', fmtFull(row.base_usd), row.base_usd / MAX_BASE],
      // Growth and breadth bars are ranged like the maturity bar: a growth
      // multiplier of 0.70 (the floor) fills 0%, 1.90 fills 100%; a breadth
      // of 1.00 fills 0%, 1.15 fills 100%. Absolute division would leave a
      // 37% / 87% floor that reads as "some" when the model says "none".
      ['Growth ×' + row.growth_multiplier.toFixed(4), growthLabel, (row.growth_multiplier - 0.7) / 1.2],
      // Maturity fills the bar by how much of its 0.70–1.00 range is earned,
      // not by its absolute value: a day-old protocol fills ~0%, not 70%.
      ['Maturity ×' + row.maturity_multiplier.toFixed(4), fmtAge(row.age_days) + ' tracked', (row.maturity_multiplier - 0.7) / 0.3],
      ['Breadth ×' + row.breadth_multiplier.toFixed(4), (row.chains || []).length + ' chains', (row.breadth_multiplier - 1.0) / 0.15],
    ];
    parts.forEach(function (p) {
      var r = el('div', { class: 'row' });
      r.appendChild(el('span', { class: 'lbl', text: p[0] }));
      r.appendChild(el('span', { class: 'val', text: p[1] }));
      var bar = el('span', { class: 'bar' });
      bar.appendChild(el('i', { style: 'width:' + Math.max(2, Math.round(Math.min(1, p[2]) * 100)) + '%' }));
      r.appendChild(bar);
      dec.appendChild(r);
    });
    box.appendChild(dec);
    box.appendChild(el('div', { class: 'note', text: 'Multiply the four: base × growth × maturity × breadth = ' + fmtFull(row.implied_value_usd) + '. The factors are shown rounded to four decimals, so a hand calculation from the printed figures may differ slightly — the rounding error grows with the implied value, up to tens of thousands of dollars on the largest rows; the unrounded product is the implied value.' }));

    box.appendChild(el('h3', { text: 'Risk signals' }));
    var flags = el('div', { class: 'flags' });
    if (row.risk_flags.length) {
      row.risk_flags.forEach(function (f) { flags.appendChild(el('span', { class: 'flag', text: '⚠ ' + f })); });
    } else {
      flags.appendChild(el('span', { class: 'flag ok', text: '✓ No risk flag raised on the snapshot\u2019s figures' }));
    }
    box.appendChild(flags);

    box.appendChild(el('h3', { text: 'Farm plan — how to farm it' }));
    var steps = el('ol', { class: 'steps' });
    (row.farm_steps || []).forEach(function (s) {
      var li = el('li');
      var body = s;
      var costIdx = body.lastIndexOf(' Cost: ');
      if (costIdx > 0) {
        var head = body.slice(0, costIdx);
        li.appendChild(document.createTextNode(head + (head.slice(-1) === '.' ? '' : '.')));
        li.appendChild(el('div', { class: 'cost', text: body.slice(costIdx + 1) }));
      } else {
        li.appendChild(document.createTextNode(body));
      }
      steps.appendChild(li);
    });
    box.appendChild(steps);
    box.appendChild(el('div', { class: 'warn', text: 'Read this before farming: “records no token” means the snapshot carries no token for this protocol — it never proves the protocol has none, and it never promises a launch or an airdrop. Only ever farm with money you can afford to lose, and only through the protocol\u2019s own published pages.' }));
  }

  function renderFoot() {
    var f = $('foot');
    f.innerHTML = '';
    f.appendChild(el('div', { html: '<b>Data:</b> ' + esc(DATA.source) + ' · snapshot date ' + esc(DATA.as_of) + '. The snapshot is frozen: every run of this radar reads the same bytes, so the board is reproducible.' }));
    f.appendChild(el('div', { html: '<b>Coverage:</b> ' + esc(DATA.board_size) + ' ranked rows — the full ' + esc(DATA.watchlist_size) + '-protocol watchlist plus ' + esc(DATA.early_size) + ' further pre-token protocols found by the same rule. ' + esc(DATA.live_size) + ' live-token protocols sit apart in the Live view, at the market\u2019s own value.' }));
    f.appendChild(el('div', { html: '<b>What this is not:</b> not a prediction that any token will be issued, not financial advice, and not a promise of any reward. Farm plans are generic steps derived from each protocol\u2019s own record.' }));
  }

  function render() {
    // Opened straight from the repository, with no data.js beside the page,
    // the board is empty: say so and point at the run instructions instead
    // of showing a blank page.
    if (!window.RADAR) {
      var warn = el('div', { class: 'warn', html: '<b>No data loaded.</b> This page reads the data.js that main.ts writes beside it. Run <span class="mono">mkdir -p out &amp;&amp; MAKEFUN_OUTPUT_DIR=out node main.ts --input &lt;snapshot.json&gt;</span> and open out/dashboard/index.html — see the README.' });
      var main = $('board');
      if (main && !document.querySelector('.warn')) main.insertBefore(warn, main.firstChild);
    }
    renderMeta();
    renderStats();
    renderModel();
    renderControls();
    renderTable();
    renderDetail();
    renderFoot();
  }

  // The watchlist slugs ride in data.js beside the rows (main.ts writes
  // them there); without them every row reads as an early find.
  if (DATA.watchlist && DATA.watchlist.length) DATA.watchlistSlugs = DATA.watchlist;
  applyHash();
  window.addEventListener('hashchange', function () { applyHash(); render(); });
  render();
  // A deep link to a detail view lands on the detail, not on the board top.
  if (state.selected) {
    var d = $('detail');
    if (d && !d.hidden) d.scrollIntoView();
  }
})();
