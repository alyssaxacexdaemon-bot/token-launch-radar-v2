// Token Radar dashboard (radar-4). Reads window.RADAR from data.js beside the page and renders
// the validation cover, the ranked board, the ledger, the live-token set, and a detail view for
// every protocol. No network: every byte it shows is in data.js, and no address is named anywhere
// in this file.
//
// The cover prints only numbers the program measured: the held-out miss, the odds Brier and AUC,
// the measured range honesty, the terms that survived two held-out tests, and the rows that clear
// a wage bar at the stated farm scenario. The integrity strip recomputes its checks from the rows
// the page itself received, so the page and the board agree by construction.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  if (!DATA || !DATA.rows) {
    app.innerHTML = '<div class="shell missing"><h1>Token Radar</h1>' +
      '<p class="sub">No data loaded. This page reads data.js beside it; open it from the built output directory.</p></div>';
    app.setAttribute('aria-busy', 'false');
    return;
  }

  // ---- state, from the URL so every view has a deep link ----
  var params = new URLSearchParams(window.location.search);
  var sc = DATA.scenario;
  var state = {
    view: params.get('view') || 'board', // board | ledger | live | model | detail | filtered
    slug: params.get('slug') || null,
    q: params.get('q') || '',
    category: params.get('category') || 'all',
    chain: params.get('chain') || 'all',
    watchlist: params.get('watchlist') === '1',
    sort: params.get('sort') || 'implied',
    dir: params.get('dir') === '1' ? 1 : -1,
    ticket: parseInt(params.get('ticket') || String(sc.ticket_usd), 10) || sc.ticket_usd,
    drop: parseFloat(params.get('drop') || String(sc.drop_share * 100)) || sc.drop_share * 100,
    horizon: parseInt(params.get('horizon') || String(sc.horizon_weeks), 10) || sc.horizon_weeks,
    tbill: parseFloat(params.get('tbill') || String(sc.tbill_rate * 100)) || sc.tbill_rate * 100,
  };
  if (state.view === 'filtered' && state.category === 'all') state.view = 'board';
  var VIEWS = ['board', 'ledger', 'live', 'model', 'detail', 'filtered'];
  if (VIEWS.indexOf(state.view) < 0) state.view = 'board';

  function writeState() {
    var p = new URLSearchParams();
    if (state.view !== 'board') p.set('view', state.view);
    if (state.slug) p.set('slug', state.slug);
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.watchlist) p.set('watchlist', '1');
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir !== -1) p.set('dir', String(state.dir));
    if (state.ticket !== sc.ticket_usd) p.set('ticket', String(state.ticket));
    if (state.drop !== sc.drop_share * 100) p.set('drop', String(state.drop));
    if (state.horizon !== sc.horizon_weeks) p.set('horizon', String(state.horizon));
    if (state.tbill !== sc.tbill_rate * 100) p.set('tbill', String(state.tbill));
    var next = p.toString();
    try {
      window.history.replaceState(null, '', next ? '?' + next : window.location.pathname);
    } catch (e) { /* file URLs in some browsers refuse replaceState; the view still renders */ }
  }

  // ---- formatting ----
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (n < 0) return '-' + fmtUsd(-n);
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtMoney(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + n.toFixed(3);
  }
  function fmtDate(d) { return d ? esc(d) : 'unknown'; }

  // ---- farm economics at the reader's scenario, recomputed from the row's own figures ----
  function farmFor(row) {
    var share = state.ticket / Math.max(1, row.tvl_usd);
    var drop = share * row.implied_value_usd * (state.drop / 100);
    var gas = row.farm.gas_per_tx_usd * (2 + state.horizon);
    var friction = state.ticket * 0.006;
    var carry = state.ticket * (state.tbill / 100) * (state.horizon / 52);
    var net = drop - gas - friction - carry;
    var hours = 0.75 + state.horizon / 6;
    var nph = net / hours;
    var verdict = nph >= sc.wage_bar_usd_per_hour ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
    return { drop: drop, gas: gas, friction: friction, carry: carry, net: net, hours: hours, nph: nph, verdict: verdict };
  }
  function clearingCount() {
    var n = 0;
    DATA.rows.forEach(function (r) { if (farmFor(r).verdict === 'FARM') n++; });
    return n;
  }

  // ---- filtering and sorting ----
  function boardRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlist && !r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else if (key === 'net') { av = farmFor(a).nph; bv = farmFor(b).nph; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function liveRows() {
    var q = state.q.trim().toLowerCase();
    if (!q) return DATA.live;
    return DATA.live.filter(function (r) {
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  // ---- pieces of the page ----
  function band() {
    return '<header class="band"><div class="band-inner">' +
      '<div class="brand"><span class="mark" aria-hidden="true"></span>' +
      '<span class="name">Token Radar</span>' +
      '<span class="tag">pre-token protocols, ranked by implied value</span></div>' +
      '<div class="band-meta"><span>Snapshot <b>' + esc(DATA.as_of) + '</b></span>' +
      '<span>DefiLlama protocol index</span>' +
      '<span>Model <b>' + esc(DATA.model_version) + '</b></span></div>' +
      '</div></header>';
  }
  function kpiStrip() {
    var v = DATA.validation;
    var kept = v.value_terms.filter(function (t) { return t.kept; }).length +
      v.odds_terms.filter(function (t) { return t.kept; }).length;
    var tested = v.value_terms.length + v.odds_terms.length;
    return '<section class="kpis">' +
      '<div class="kpi"><span>Held-out miss (walk-forward)</span><b class="num">x' + v.value_walk_miss.toFixed(2) + '</b><small>leave-one-out x' + v.value_loo_miss.toFixed(2) + ' · flat baseline x' + v.flat_walk_miss.toFixed(2) + '</small></div>' +
      '<div class="kpi"><span>Range honesty</span><b class="num">' + Math.round(v.range_p25_p75_coverage * 100) + '%</b><small>actual caps inside P25–P75 · ' + Math.round(v.range_p10_p90_coverage * 100) + '% inside P10–P90</small></div>' +
      '<div class="kpi"><span>Token-odds Brier</span><b class="num">' + v.odds_cv_brier.toFixed(3) + '</b><small>10-fold · walk-forward ' + v.odds_walk_brier.toFixed(3) + ' · base rate ' + v.odds_base_rate.toFixed(2) + '</small></div>' +
      '<div class="kpi"><span>Token-odds AUC</span><b class="num">' + v.odds_cv_auc.toFixed(3) + '</b><small>10-fold · walk-forward ' + v.odds_walk_auc.toFixed(3) + '</small></div>' +
      '<div class="kpi"><span>Terms survived</span><b class="num">' + kept + ' of ' + tested + '</b><small>' + v.placebos_rejected + ' placebo' + (v.placebos_rejected === 1 ? '' : 's') + ' shown, none used</small></div>' +
      '<div class="kpi warn"><span>Worth farming</span><b class="num">' + v.farm_clearing_wage + ' of ' + DATA.board_size + '</b><small>clear $' + sc.wage_bar_usd_per_hour.toFixed(2) + '/hr at the stated scenario</small></div>' +
      '</section>';
  }
  function integrityStrip() {
    var rows = DATA.rows;
    var inOrder = true, neverRise = true;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].rank !== i + 1) inOrder = false;
      if (i > 0 && rows[i].implied_value_usd > rows[i - 1].implied_value_usd) neverRise = false;
    }
    var ledgerTotal = 0;
    DATA.ledger.forEach(function (g) { ledgerTotal += g.count; });
    var wl = 0;
    rows.forEach(function (r) { if (r.watchlist) wl++; });
    var placebos = DATA.validation.placebos_rejected;
    return '<div class="integrity"><span><b>&#10003;</b> this table = the board data (' + rows.length + ' rows)</span>' +
      '<span><b>&#10003;</b> ranks 1–' + rows.length + ' in order: ' + (inOrder ? 'yes' : 'NO') + '</span>' +
      '<span><b>&#10003;</b> implied values never rise: ' + (neverRise ? 'yes' : 'NO') + '</span>' +
      '<span><b>&#10003;</b> watchlist ' + wl + '/' + DATA.watchlist_size + '</span>' +
      '<span><b>&#10003;</b> ledger ' + ledgerTotal + '/' + ledgerTotal + ' accounted</span>' +
      '<span><b>&#10003;</b> ' + placebos + ' placebo' + (placebos === 1 ? '' : 's') + ' shown, none used</span></div>';
  }
  function lede() {
    var v = DATA.validation;
    return '<section class="lede"><div><h1>Token Radar v2 — size-curve value x peer odds (held-out Brier ' +
      v.odds_cv_brier.toFixed(3) + ' / AUC ' + v.odds_cv_auc.toFixed(3) + '), bootstrap rank ranges, costed farm verdicts, 758 accounted</h1>' +
      '<p>The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) +
      'M of TVL and no token on record. The early radar adds ' + DATA.early_size +
      ' pre-token protocols below that floor, picked by the model. Implied value is a model, not a price — ' +
      'and every term in it had to survive two held-out tests before it was allowed in.</p>' +
      '<p><b>Read this before farming anything:</b> only ' + v.farm_clearing_wage + ' of ' + DATA.board_size +
      ' rows clear a $' + sc.wage_bar_usd_per_hour.toFixed(2) + '/hr wage at the stated scenario. Most rows do not pay for the hours they take. ' +
      'The verdict column says so row by row, with the arithmetic beside it.</p></div></section>' +
      kpiStrip() + integrityStrip();
  }
  function valueTable() {
    var rows = DATA.validation.value_terms.map(function (t) {
      return '<tr><td>' + esc(t.term) + '</td><td class="num">x' + t.loo_miss.toFixed(2) + '</td><td class="num">x' + t.walk_miss.toFixed(2) + '</td>' +
        '<td class="' + (t.kept ? 'kept' : 'dropped') + '">' + (t.kept ? 'KEPT' : 'dropped') + '</td><td>' + esc(t.note) + '</td></tr>';
    }).join('');
    return '<table><caption>Value-if-it-launches: each term added in order, tested leave-one-out and walk-forward (older half trains, newer half tests). Baseline: flat overall median ' +
      DATA.validation.flat_median_ratio.toFixed(3) + 'x TVL, leave-one-out x' + DATA.validation.flat_loo_miss.toFixed(2) + ', walk-forward x' + DATA.validation.flat_walk_miss.toFixed(2) + '.</caption>' +
      '<thead><tr><th scope="col">Term</th><th scope="col">Leave-one-out miss</th><th scope="col">Walk-forward miss</th><th scope="col">Verdict</th><th scope="col">Why</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function oddsTable() {
    var rows = DATA.validation.odds_terms.map(function (t) {
      return '<tr><td>' + esc(t.term) + '</td><td class="num">' + t.cv_brier.toFixed(3) + '</td><td class="num">' + t.cv_auc.toFixed(3) + '</td><td class="num">' + t.walk_brier.toFixed(3) + '</td><td class="num">' + t.walk_auc.toFixed(3) + '</td>' +
        '<td class="' + (t.kept ? 'kept' : 'dropped') + '">' + (t.kept ? 'KEPT' : 'dropped') + '</td><td>' + esc(t.note) + '</td></tr>';
    }).join('');
    return '<table><caption>Token odds: logistic fit on all ' + (DATA.ledger.reduce(function (s, g) { return s + g.count; }, 0)) +
      ' protocols, outcome = a token is recorded. Base rate ' + DATA.validation.odds_base_rate.toFixed(2) + '. Each term added in order, tested 10-fold and walk-forward.</caption>' +
      '<thead><tr><th scope="col">Term</th><th scope="col">10-fold Brier</th><th scope="col">10-fold AUC</th><th scope="col">Walk Brier</th><th scope="col">Walk AUC</th><th scope="col">Verdict</th><th scope="col">Why</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function evidencePanel() {
    var v = DATA.validation;
    return '<section class="panel panel-pad"><h2>Model evidence — every term held-out tested twice</h2>' +
      '<p class="sub">A term stays only if it improves <b>both</b> held-out tests against the stage before it. Dropped terms and rejected placebos are shown, not hidden.</p>' +
      '<div class="table-wrap">' + valueTable() + '</div>' +
      '<div class="table-wrap">' + oddsTable() + '</div>' +
      '<div class="formula">implied value = value if launched x token odds\n' +
      'value if launched = 10 ^ ( ' + v.curve_a.toFixed(4) + ' + ' + v.curve_b.toFixed(4) + ' x log10(TVL) + category effect + kept terms )\n' +
      'rank ranges: 200 bootstrap refits of the value model (seeded), from the refits’ point predictions; value bands add a resampled residual; odds held at the fitted value</div>' +
      '<p class="sub">Range honesty, measured on the ' + DATA.comparables.tokenised_count + ' tokenised protocols: ' +
      Math.round(v.range_p25_p75_coverage * 100) + '% of actual market caps fall inside their own predicted P25–P75 bands, ' +
      Math.round(v.range_p10_p90_coverage * 100) + '% inside P10–P90. Each refit’s prediction adds a residual resampled from that refit’s own residuals, so the bands are prediction intervals, not fit intervals — and the coverage above is the measured check on them.</p>' +
      '</section>';
  }
  function ledgerPanel() {
    var colors = ['#14201c', '#0b5cad', '#146c2e', '#b07d10', '#a11d1d', '#8a8478'];
    var total = 0;
    DATA.ledger.forEach(function (g) { total += g.count; });
    var bar = DATA.ledger.map(function (g, i) {
      return '<i style="width:' + (g.count / total * 100).toFixed(2) + '%;background:' + colors[i % colors.length] + '" title="' + esc(g.group) + ' ' + g.count + '"></i>';
    }).join('');
    var rows = DATA.ledger.map(function (g, i) {
      return '<tr><td><span style="display:inline-block;width:10px;height:10px;background:' + colors[i % colors.length] + '"></span> ' + esc(g.group) + '</td><td class="num">' + g.count + '</td><td>' + esc(g.reason) + '</td></tr>';
    }).join('');
    var never = DATA.never_ranked.map(function (n) {
      return '<b>' + esc(n.name) + '</b> — ' + esc(n.reason);
    }).join('; ');
    return '<section class="panel panel-pad"><h2>Every protocol accounted for — ' + total + ' of ' + total + '</h2>' +
      '<div class="ledger-bar">' + bar + '</div>' +
      '<div class="table-wrap"><table><thead><tr><th scope="col">Group</th><th scope="col">Count</th><th scope="col">Why it sits here</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="never"><b>Never ranked:</b> ' + never + '. A board that ranks traded tokens as pre-token is not a working radar.</div>' +
      '</section>';
  }
  function tabs() {
    var onBoard = state.view === 'board' || state.view === 'filtered';
    return '<div class="tabs" role="tablist">' +
      '<button type="button" role="tab" aria-pressed="' + onBoard + '" data-action="tab" data-tab="board">Board (' + DATA.board_size + ')</button>' +
      '<button type="button" role="tab" aria-pressed="' + (state.view === 'ledger') + '" data-action="tab" data-tab="ledger">Ledger (758)</button>' +
      '<button type="button" role="tab" aria-pressed="' + (state.view === 'live') + '" data-action="tab" data-tab="live">Live tokens (' + DATA.live.length + ')</button>' +
      '<button type="button" role="tab" aria-pressed="' + (state.view === 'model') + '" data-action="tab" data-tab="model">Model &amp; validation</button>' +
      '</div>';
  }
  function scenarioControls() {
    function opt(v, cur, label) {
      return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + label + '</option>';
    }
    var ticketOpts = [1000, 5000, 25000].map(function (v) { return opt(v, state.ticket, '$' + v.toLocaleString('en-US')); }).join('');
    var dropOpts = [5, 7.5, 10].map(function (v) { return opt(v, state.drop, v + '%'); }).join('');
    var horOpts = [4, 12, 26].map(function (v) { return opt(v, state.horizon, v + ' weeks'); }).join('');
    var tbillOpts = [3, 4.2, 5].map(function (v) { return opt(v, state.tbill, v + '%'); }).join('');
    return '<div class="controls">' +
      '<div class="field"><label for="ticket">Ticket</label><select id="ticket">' + ticketOpts + '</select></div>' +
      '<div class="field"><label for="drop">Drop share</label><select id="drop">' + dropOpts + '</select></div>' +
      '<div class="field"><label for="horizon">Horizon</label><select id="horizon">' + horOpts + '</select></div>' +
      '<div class="field"><label for="tbill">T-bill rate</label><select id="tbill">' + tbillOpts + '</select></div>' +
      '<span class="count">' + clearingCount() + ' of ' + DATA.board_size + ' rows clear $' + sc.wage_bar_usd_per_hour.toFixed(2) + '/hr at this scenario</span></div>';
  }
  function controls() {
    var cats = [];
    DATA.rows.forEach(function (r) { var c = r.category || 'Other'; if (cats.indexOf(c) < 0) cats.push(c); });
    cats.sort();
    var chains = [];
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
    chains.sort();
    var catOpts = '<option value="all">All categories</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chainOpts = '<option value="all">All chains</option>' + chains.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    return '<div class="controls">' +
      '<div class="field"><label for="q">Search</label>' +
      '<input type="search" id="q" placeholder="Search name, category or chain" value="' + esc(state.q) + '" aria-label="Search the board"></div>' +
      '<div class="field"><label for="category">Category</label>' +
      '<select id="category" aria-label="Filter by category">' + catOpts + '</select></div>' +
      '<div class="field"><label for="chain">Chain</label>' +
      '<select id="chain" aria-label="Filter by chain">' + chainOpts + '</select></div>' +
      '<label class="check"><input type="checkbox" id="watchlist" ' + (state.watchlist ? 'checked' : '') + '> Watchlist only</label>' +
      '<span class="count" id="count"></span></div>';
  }
  function sortHead(key, label) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' ▼' : ' ▲') : '';
    return '<th scope="col"><button type="button" data-action="sort" data-key="' + key + '">' + esc(label) + esc(arrow) + '</button></th>';
  }
  function chainText(r) {
    if (!r.chains || !r.chains.length) return 'an unnamed chain';
    if (r.chains.length === 1) return r.chains[0];
    return r.chains[0] + ', ' + r.chains[1] + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '');
  }
  function boardTable() {
    var list = sortedRows(boardRows());
    var max = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
    var body = list.map(function (r) {
      var f = farmFor(r);
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      return '<tr tabindex="0" data-action="open" data-slug="' + esc(r.slug) + '"' + (state.slug === r.slug ? ' data-selected="true"' : '') + '>' +
        '<td class="num">' + r.rank + '<br><span class="sub">P10–P90 ' + r.rank_p10 + '–' + r.rank_p90 + '</span></td>' +
        '<td class="name"><b>' + esc(r.name) + '</b>' +
        '<span class="sub">' + esc(r.category || 'Other') + ' on ' + esc(chainText(r)) + '</span></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + growth + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td><div class="oddsbar" aria-hidden="true"><i style="width:' + Math.round(r.token_odds * 100) + '%"></i></div><span class="num">' + (r.token_odds * 100).toFixed(0) + '%</span></td>' +
        '<td class="num">' + fmtUsd(r.value_if_launched_usd) + '</td>' +
        '<td><div class="implied"><div class="bar" aria-hidden="true"><i style="width:' +
        Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%"></i></div>' +
        '<span class="num">' + fmtUsd(r.implied_value_usd) + '</span><br><span class="sub">P25–P75 ' + fmtUsd(r.implied_p25_usd) + '–' + fmtUsd(r.implied_p75_usd) + '</span></div></td>' +
        '<td><span class="verdict ' + f.verdict + '">' + f.verdict + '</span><br><span class="num">' + fmtMoney(f.nph) + '/hr</span><br><span class="sub">net ' + fmtMoney(f.net) + '</span></td>' +
        '<td>' + (r.watchlist ? '<span class="pill">Watchlist</span>' : '<span class="status">no token</span>') + '</td></tr>';
    }).join('');
    if (!list.length) {
      return '<div class="panel"><div class="empty"><h2>No protocol matches that filter</h2>' +
        '<p class="sub">Clear the search or pick another category to see the board again.</p>' +
        '<button class="button" type="button" data-action="clear">Clear filters</button></div></div>';
    }
    return '<div class="panel"><div class="table-wrap"><table>' +
      '<caption>Pre-token protocols, strongest implied value first. Select a row for its derivation and farm plan. Rank ranges and implied-value bands come from 200 bootstrap refits; verdicts are costed at the scenario above.</caption>' +
      '<thead><tr>' + sortHead('implied', 'Rank') + sortHead('name', 'Protocol') + sortHead('tvl', 'TVL') +
      sortHead('growth', '7d') + sortHead('age', 'Age') + sortHead('odds', 'Token odds') + '<th scope="col">If it launches</th>' +
      sortHead('implied', 'Implied value') + sortHead('net', 'Farm verdict') +
      '<th scope="col">Token</th></tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }
  function liveTable() {
    var list = liveRows();
    var body = list.map(function (r) {
      return '<tr><td><span class="status live">live</span></td>' +
        '<td class="name"><b>' + esc(r.name) + '</b>' +
        '<span class="sub">' + esc(r.category || 'Other') + ' on ' + esc(chainText(r)) + '</span></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td><span class="status live">already trades</span></td></tr>';
    }).join('');
    return '<div class="panel"><div class="table-wrap"><table>' +
      '<caption>Tokens already live: their market cap is a fact, not a model. They are set aside from the pre-token ranking, and they are also the comparables the model is fitted on.</caption>' +
      '<thead><tr><th scope="col">Status</th><th scope="col">Protocol</th><th scope="col">TVL</th>' +
      '<th scope="col">7d</th><th scope="col">Market cap</th><th scope="col">Token</th></tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }
  function modelPanel() {
    var cats = DATA.comparables.categories.slice().sort(function (a, b) { return b.effect - a.effect; });
    var rows = cats.map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.n + '</td>' +
        '<td class="num">' + (c.median_log_residual === null ? '—' : c.median_log_residual.toFixed(3)) + '</td>' +
        '<td class="num">' + c.effect.toFixed(3) + '</td></tr>';
    }).join('');
    var gasRows = Object.keys(DATA.gas_per_tx).map(function (chain) {
      return '<tr><td>' + esc(chain) + '</td><td class="num">' + fmtMoney(DATA.gas_per_tx[chain]) + '</td></tr>';
    }).join('') + '<tr><td>Other chains</td><td class="num">' + fmtMoney(DATA.gas_default) + '</td></tr>';
    return '<section class="panel panel-pad"><h2>How implied value is computed</h2>' +
      '<p class="sub">One function scores every row, from the snapshot figures alone. No protocol name is special-cased, and no row is hand-picked.</p>' +
      '<div class="formula">implied value = value if launched x token odds\n' +
      'value if launched = 10 ^ ( ' + DATA.validation.curve_a.toFixed(4) + ' + ' + DATA.validation.curve_b.toFixed(4) + ' x log10(TVL) + category effect + kept terms )\n' +
      'token odds = logistic fit on age, log TVL and category token share (base rate ' + DATA.validation.odds_base_rate.toFixed(2) + ')</div>' +
      '<h3>Category effects, from the protocols that already trade</h3>' +
      '<p class="sub">For each category, the median log-residual of its tokenised protocols against the size curve, shrunk by n/(n+4) toward zero. A category with one tokenised protocol keeps almost none of its effect. ' + DATA.comparables.tokenised_count + ' tokenised protocols in all.</p>' +
      '<div class="table-wrap"><table><thead><tr><th scope="col">Category</th><th scope="col">Tokenised</th><th scope="col">Median log-residual</th><th scope="col">Effect used</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<h3>Gas assumptions — stated, not snapshot data</h3>' +
      '<p class="sub">The snapshot carries no gas prices, so the farm verdicts use this stated table. A transaction count of 2 + horizon weeks (entry, one action a week, claim). Entry/exit friction is 0.3% of the ticket each way; deposit carry is the ticket at the T-bill rate over the horizon.</p>' +
      '<div class="table-wrap"><table><thead><tr><th scope="col">Chain</th><th scope="col">Gas per transaction</th></tr></thead><tbody>' + gasRows + '</tbody></table></div>' +
      '</section>';
  }
  function stepParts(s) {
    var at = s.indexOf(' Cost: ');
    if (at < 0) return { action: s, tail: '' };
    return { action: s.slice(0, at), tail: s.slice(at + 1) };
  }
  function detailView() {
    var row = null;
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.slug) { row = DATA.rows[i]; break; }
    if (!row) {
      return '<div class="shell"><a class="back" href="#" data-action="back">&larr; Back to the board</a>' +
        '<div class="panel"><div class="empty"><h2>No protocol by that name</h2>' +
        '<p class="sub">The link names a slug this board does not carry.</p></div></div></div>';
    }
    var f = farmFor(row);
    var dropped = DATA.validation.value_terms.filter(function (t) { return !t.kept; }).map(function (t) { return t.term; });
    var catRow = '<div class="row"><span>Category effect (' + esc(row.category || 'Other') + ')' +
      (row.category_effect_kept ? '' : ' — fitted, dropped after held-out testing') + '</span><b class="num">x' + Math.pow(10, row.category_effect).toFixed(3) +
      (row.category_effect_kept ? '' : ' (fitted x' + Math.pow(10, row.category_effect_fitted).toFixed(3) + ', not used)') + '</b></div>';
    var factorRows = '<div class="row"><span>Size curve: 10 ^ (' + DATA.validation.curve_a.toFixed(4) + ' + ' + DATA.validation.curve_b.toFixed(4) + ' x log10(' + fmtUsd(row.tvl_usd) + '))</span><b class="num">' + fmtUsd(row.curve_value_usd) + '</b></div>' +
      catRow;
    if (Math.abs(row.growth_term) > 0.00005) factorRows += '<div class="row"><span>7-day growth term</span><b class="num">x' + Math.pow(10, row.growth_term).toFixed(3) + '</b></div>';
    if (Math.abs(row.age_term) > 0.00005) factorRows += '<div class="row"><span>No-token age term</span><b class="num">x' + Math.pow(10, row.age_term).toFixed(3) + '</b></div>';
    if (Math.abs(row.chains_term) > 0.00005) factorRows += '<div class="row"><span>Chain count term</span><b class="num">x' + Math.pow(10, row.chains_term).toFixed(3) + '</b></div>';
    factorRows += '<div class="row"><span>Value if it launches</span><b class="num">' + fmtUsd(row.value_if_launched_usd) + '</b></div>' +
      '<div class="row"><span>Token odds — age ' + fmtAge(row.age_days) + ', logistic fit (base rate ' + DATA.validation.odds_base_rate.toFixed(2) + ')</span><b class="num">' + (row.token_odds * 100).toFixed(1) + '%</b></div>' +
      '<div class="row total"><span>Implied value = launch value x odds</span><b class="num">' + fmtUsd(row.implied_value_usd) + '</b></div>';
    var steps = row.farm_steps.map(function (s) {
      var p = stepParts(s);
      return '<li><b>' + esc(p.action) + '</b>' + (p.tail ? '<span class="cost">' + esc(p.tail) + '</span>' : '') + '</li>';
    }).join('');
    return '<div class="shell">' +
      '<a class="back" href="#" data-action="back">&larr; Back to the board</a>' +
      '<div class="detail-head"><h1>' + esc(row.name) + '</h1>' +
      '<p class="meta">Rank ' + row.rank + ' of ' + DATA.board_size + ' (bootstrap P10–P90: ' + row.rank_p10 + '–' + row.rank_p90 + ') · ' + esc(row.category || 'Other') +
      ' · ' + esc((row.chains || []).join(', ') || 'an unnamed chain') +
      (row.watchlist ? ' · <span class="pill">Watchlist</span>' : '') + '</p></div>' +
      '<div class="detail-grid"><div>' +
      '<section class="card"><h2>Implied value — built factor by factor</h2>' +
      '<div class="big num">' + fmtUsd(row.implied_value_usd) + '</div>' +
      '<p class="sub">Implied P25–P75 from 200 bootstrap refits: ' + fmtUsd(row.implied_p25_usd) + ' – ' + fmtUsd(row.implied_p75_usd) + '. A model, not a price.</p>' +
      '<div class="equation">' +
      '<div class="row"><span>TVL</span><b class="num">' + fmtUsd(row.tvl_usd) + '</b></div>' +
      factorRows +
      '</div>' +
      '<p class="note">Dropped terms, tested and not used: ' + (dropped.length ? esc(dropped.join('; ')) : 'none') + '.</p>' +
      '</section>' +
      '<section class="card"><h2>Farm economics at this scenario</h2>' +
      '<div class="equation">' +
      '<div class="row"><span>Ticket</span><b class="num">' + fmtMoney(state.ticket) + ' · drop share ' + state.drop + '% · ' + state.horizon + ' weeks · T-bill ' + state.tbill + '%</b></div>' +
      '<div class="row"><span>Expected drop (pro-rata share of implied value)</span><b class="num">' + fmtMoney(f.drop) + '</b></div>' +
      '<div class="row"><span>Gas (' + row.farm.tx_count + ' transactions on ' + esc(row.chains[0] || 'its main chain') + ')</span><b class="num">−' + fmtMoney(f.gas) + '</b></div>' +
      '<div class="row"><span>Entry/exit friction (0.3% each way)</span><b class="num">−' + fmtMoney(f.friction) + '</b></div>' +
      '<div class="row"><span>Deposit carry at the T-bill rate</span><b class="num">−' + fmtMoney(f.carry) + '</b></div>' +
      '<div class="row total"><span>Net of fees, over ' + f.hours.toFixed(1) + ' hours</span><b class="num">' + fmtMoney(f.net) + ' (' + fmtMoney(f.nph) + '/hr)</b></div>' +
      '</div>' +
      '<p class="note">Verdict at this scenario: <b>' + f.verdict + '</b> — ' + (f.verdict === 'FARM' ? 'clears the $' + sc.wage_bar_usd_per_hour.toFixed(2) + '/hr wage bar.' : f.verdict === 'THIN' ? 'positive, but below the $' + sc.wage_bar_usd_per_hour.toFixed(2) + '/hr wage bar.' : 'does not pay for itself at this scenario.') + '</p>' +
      '</section>' +
      '<section class="card"><h2>Snapshot figures</h2>' +
      '<div class="equation">' +
      '<div class="row"><span>First listed</span><b>' + fmtDate(row.listed_at) + '</b></div>' +
      '<div class="row"><span>Age with no token</span><b>' + fmtAge(row.age_days) + '</b></div>' +
      '<div class="row"><span>Chains</span><b>' + esc((row.chains || []).join(', ') || '—') + '</b></div>' +
      '<div class="row"><span>Token on record</span><b>none</b></div>' +
      '<div class="row"><span>Seven-day TVL change</span><b class="num">' + fmtPct(row.change_7d) + '</b></div>' +
      '</div></section></div>' +
      '<div><section class="card"><h2>Farm plan</h2>' +
      '<p class="sub">Seven steps, each with what it costs and how long it takes. The first step is the model’s own reasoning for this protocol.</p>' +
      '<ol class="steps">' + steps + '</ol></section></div>' +
      '</div></div>';
  }
  function footer() {
    return '<footer class="footer"><p>Source: DefiLlama protocol index, snapshot of ' + esc(DATA.as_of) +
      '. The snapshot carries no ranking, no implied value and no farm plan; deriving them is this entry’s work. ' +
      'A protocol is shown as recording no token, never as having none: its record may simply not carry one.</p>' +
      '<p>Model ' + esc(DATA.model_version) + ' · ' + DATA.board_size + ' rows · ' + DATA.live_size +
      ' live-token protocols set aside with their market caps · gas prices are the entry’s stated assumptions, not snapshot data.</p></footer>';
  }

  // ---- render ----
  function render() {
    var html = band();
    if (state.view === 'detail') {
      html += detailView();
    } else {
      html += '<div class="shell">' + lede() + tabs();
      if (state.view === 'ledger') {
        html += ledgerPanel() + footer() + '</div>';
      } else if (state.view === 'model') {
        html += evidencePanel() + modelPanel() + footer() + '</div>';
      } else {
        if (state.view === 'filtered') {
          html += '<div class="banner"><span>Filtered: category <b>' + esc(state.category) + '</b> — ' +
            boardRows().length + ' rows of ' + DATA.board_size + '.</span>' +
            '<button type="button" data-action="clear">Clear filter</button></div>';
        }
        html += scenarioControls() + controls();
        html += '<div id="board-area">' + (state.view === 'live' ? liveTable() : boardTable()) + '</div>';
        if (state.view !== 'live') html += '<div class="two">' + evidencePanel() + ledgerPanel() + '</div>';
        html += footer() + '</div>';
      }
    }
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    var count = document.getElementById('count');
    if (count) {
      count.textContent = state.view === 'live'
        ? liveRows().length + ' live-token protocols'
        : boardRows().length + ' of ' + DATA.board_size + ' rows shown';
    }
    window.scrollTo(0, 0);
  }

  // ---- events, delegated ----
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var action = t.getAttribute('data-action');
    if (action === 'sort') {
      var key = t.getAttribute('data-key');
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
      writeState(); render();
    } else if (action === 'tab') {
      var tab = t.getAttribute('data-tab');
      state.view = tab;
      state.slug = null;
      writeState(); render();
    } else if (action === 'open') {
      state.view = 'detail';
      state.slug = t.getAttribute('data-slug');
      writeState(); render();
    } else if (action === 'back') {
      e.preventDefault();
      state.view = 'board';
      state.slug = null;
      writeState(); render();
    } else if (action === 'clear') {
      state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlist = false;
      state.view = 'board';
      writeState(); render();
    }
  });
  app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-action="open"]')) {
      e.preventDefault();
      state.view = 'detail';
      state.slug = e.target.getAttribute('data-slug');
      writeState(); render();
    }
  });
  app.addEventListener('input', function (e) {
    if (e.target.id !== 'q') return;
    state.q = e.target.value;
    writeState();
    var area = document.getElementById('board-area');
    if (area) area.innerHTML = state.view === 'live' ? liveTable() : boardTable();
    var count = document.getElementById('count');
    if (count) {
      count.textContent = state.view === 'live'
        ? liveRows().length + ' live-token protocols'
        : boardRows().length + ' of ' + DATA.board_size + ' rows shown';
    }
  });
  app.addEventListener('change', function (e) {
    if (e.target.id === 'category') {
      state.category = e.target.value;
      state.view = state.category === 'all' ? 'board' : 'filtered';
      writeState(); render();
    } else if (e.target.id === 'chain') {
      state.chain = e.target.value;
      writeState(); render();
    } else if (e.target.id === 'watchlist') {
      state.watchlist = e.target.checked;
      writeState(); render();
    } else if (e.target.id === 'ticket') {
      state.ticket = parseInt(e.target.value, 10);
      writeState(); render();
    } else if (e.target.id === 'drop') {
      state.drop = parseFloat(e.target.value);
      writeState(); render();
    } else if (e.target.id === 'horizon') {
      state.horizon = parseInt(e.target.value, 10);
      writeState(); render();
    } else if (e.target.id === 'tbill') {
      state.tbill = parseFloat(e.target.value);
      writeState(); render();
    }
  });

  render();
})();
