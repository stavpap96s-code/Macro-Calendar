/* Tidewire calendar view: this week's releases by day, with filters, alerts and a detail panel. */
(function () {
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('tw-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('tw-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var timeFmt = { hour: '2-digit', minute: '2-digit', hour12: false };

  // ---------- what each release means: [pattern, name, what it measures, why it matters, beat, miss]
  var GUIDE = [
    [/non-farm|nfp|employment change|payroll/i, 'Jobs report', 'Net jobs added during the month, with revisions to the two previous months.', 'The broadest monthly read on the labour market. It feeds both growth and inflation (through wages), so it shifts expectations for the central bank\'s next moves. Revisions and wage growth can matter as much as the headline.', 'Currency up, short-term yields up; gold and rate-sensitive stocks softer as rate cuts get pushed back.', 'Rate cuts priced in sooner: currency down, yields down, gold supported.'],
    [/unemployment|jobless|claimant|claims/i, 'Unemployment', 'The share of the labour force looking for work, or new claims for unemployment benefits.', 'A rising unemployment rate is the classic signal that the economy is cooling and that rate cuts are coming. Weekly claims are noisy — the 4-week trend matters more than one print.', 'Higher than forecast (a "miss" for the economy): currency down, gold up, bond yields down.', 'Lower than forecast: labour market still tight, currency supported, cuts pushed back.'],
    [/average hourly earnings|wage|earnings/i, 'Wages', 'How fast pay is rising.', 'Wage growth feeds services inflation, the part central banks find hardest to bring down.', 'Hotter wages: hawkish, currency and yields up.', 'Softer wages: dovish, currency and yields down.'],
    [/\bcpi|consumer price|hicp/i, 'Consumer inflation', 'How fast prices paid by households are rising; "core" excludes volatile food and energy.', 'Inflation drives the interest-rate path. Core month-on-month is what moves rate expectations most; services and housing are the stickiest parts. A 0.1-point surprise on core is often enough to reprice the next decisions.', 'Hotter than forecast: currency up, bond yields up, gold and tech stocks down.', 'Cooler than forecast: currency down, yields down, gold and growth stocks up.'],
    [/\bppi|producer price/i, 'Producer prices', 'Prices charged by producers and wholesalers.', 'An early hint of where consumer inflation may go; matters most when its components feed the central bank\'s preferred inflation gauge.', 'Modest hawkish tilt: currency and yields slightly up.', 'Modest dovish tilt.'],
    [/\bpce/i, 'PCE inflation', 'The inflation measure the US Federal Reserve targets.', 'Usually anticipated from CPI and PPI, so surprises are smaller, but it feeds directly into the Fed\'s projections.', 'Dollar and yields up, gold down.', 'Dollar and yields down, gold up.'],
    [/gdp/i, 'GDP', 'Total output of the economy and how fast it is growing.', 'Shapes recession odds and earnings expectations. It lags other data and gets revised, so the components (consumer spending, investment) tell you more than the headline.', 'Currency and stocks supported; rate cuts less likely.', 'Recession worries: currency down, bond yields down, safe havens up.'],
    [/\bpmi|\bism\b/i, 'Business survey (PMI)', 'A survey of purchasing managers; above 50 means activity is growing, below 50 shrinking.', 'One of the earliest signals of the economy each month. New orders lead future activity; "prices paid" hints at inflation.', 'Currency and stocks up, especially if it crosses back above 50.', 'Currency down; a drop below 50 raises slowdown concerns.'],
    [/retail sales/i, 'Retail sales', 'Monthly spending in shops and online.', 'Consumers drive most of the economy; the "control group" (excluding cars, fuel and building materials) feeds GDP estimates.', 'Currency up, consumer stocks up.', 'Growth worries, currency down.'],
    [/rate statement|rate decision|cash rate|bank rate|federal funds|refinancing|minimum bid|policy rate|overnight rate|interest rate/i, 'Rate decision', 'The central bank sets its main interest rate.', 'The decision is usually expected in advance. Markets move on the surprise in the statement, the vote split, new projections and the press conference — what is signalled for the next two or three meetings.', 'Hawkish (higher for longer): currency up, yields up, stocks and gold under pressure.', 'Dovish (cuts ahead): currency down, yields down, stocks and gold supported.'],
    [/fomc|minutes|statement|press conference|monetary policy report|mpc/i, 'Central bank communication', 'Minutes, statements or press conferences explaining policy decisions.', 'Can change what markets expect for future rates — look for changes in the balance of risks and in how "data-dependent" they sound.', 'Hawkish tone: currency and yields up.', 'Dovish tone: currency and yields down.'],
    [/speaks|testifies|speech|remarks|hearing/i, 'Speech', 'A policymaker speaks in public.', 'Weight it by seniority: the chair or governor can move markets on a single sentence; most other members rarely do.', 'Hawkish remarks lift the currency.', 'Dovish remarks weigh on the currency.'],
    [/crude|\boil|natural gas|opec/i, 'Energy', 'Weekly oil or gas inventories, or producer-group meetings.', 'Energy prices feed headline inflation within months and move producer currencies such as the Canadian dollar.', 'Bigger stock draws or supply cuts lift energy prices.', 'Stock builds or more supply weigh on prices.'],
    [/confidence|sentiment/i, 'Confidence survey', 'How optimistic consumers or businesses feel.', 'Soft data: it rarely moves markets on its own, but inflation-expectations questions inside it can.', 'Small lift to the currency.', 'Small drag on the currency.'],
    [/trade balance|current account|exports|imports/i, 'Trade', 'Exports minus imports, or wider external balance.', 'Usually minor, except for export-driven economies such as China, Japan and Germany.', 'Small support for the currency.', 'Small drag on the currency.'],
    [/housing|home sales|building permits|starts|house price/i, 'Housing', 'Activity and prices in the housing market.', 'Shows how interest rates are hitting households; rarely a big market mover.', 'Minor support.', 'Minor drag; can add to slowdown worries.'],
    [/industrial|manufacturing|factory|durable|production|orders/i, 'Industry', 'Factory output and orders.', 'A read on the industrial cycle; core capital-goods orders are the most useful part.', 'Small currency support.', 'Small currency drag.'],
    [/bank holiday|holiday/i, 'Market holiday', 'Markets in this country are closed or thin.', 'Lower liquidity can make moves elsewhere exaggerated.', '—', '—']
  ];
  var MOVES = { USD: 'the US dollar, US Treasury yields, gold and US stock indices', EUR: 'the euro (EUR/USD) and German bond yields', GBP: 'the pound and UK gilts', JPY: 'the yen (USD/JPY) and Japanese government bonds', CAD: 'the Canadian dollar and oil-linked assets', AUD: 'the Australian dollar and commodities', NZD: 'the New Zealand dollar', CHF: 'the Swiss franc', CNY: 'Chinese assets, commodities and the Australian dollar', All: 'markets broadly' };
  var NAMES = { USD: 'United States', EUR: 'Eurozone', GBP: 'United Kingdom', JPY: 'Japan', CAD: 'Canada', AUD: 'Australia', NZD: 'New Zealand', CHF: 'Switzerland', CNY: 'China', All: 'Global' };

  function guide(e) { return GUIDE.filter(function (g) { return g[0].test(e.title); })[0] || [null, 'Release', 'A scheduled economic release.', 'A result far from the forecast tends to move ' + (MOVES[e.country] || 'the related currency') + '.', 'Currency tends to strengthen on a positive surprise.', 'Currency tends to weaken on a negative surprise.']; }
  function unitOf(s) { var m = /[kmbt%]/i.exec(s || ''); return m ? m[0].toUpperCase() : ''; }
  function num(s) { if (!s) return null; var m = /([+-]?\d+(?:\.\d+)?)\s*([kmbt%]?)/i.exec(s); if (!m) return null; var v = parseFloat(m[1]), u = m[2].toUpperCase(); return v * (u === 'K' ? 1e3 : u === 'M' ? 1e6 : u === 'B' ? 1e9 : u === 'T' ? 1e12 : 1); }
  function details(e) {
    var g = guide(e), now = Date.now();
    var h = '<div class="d-top"><span class="d-ccy">' + esc(e.country) + '</span><span class="cx-tag imp' + (e.impact === 'High' ? 3 : e.impact === 'Medium' ? 2 : 1) + '">' + esc(e.impact) + ' impact</span><span class="cx-tag">' + g[1] + '</span></div>';
    h += '<h3 class="d-title">' + esc(e.title) + '</h3>';
    h += '<p class="d-when">' + new Date(e.t).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false }) + ' · ' + (e.t > now ? fmtIn(e.t - now) : 'already released') + ' · ' + (NAMES[e.country] || esc(e.country)) + '</p>';
    if (e.forecast || e.previous) {
      var f = num(e.forecast), p = num(e.previous);
      h += '<div class="d-nums"><div><span>Forecast</span><b>' + esc(e.forecast || '–') + '</b></div><div><span>Previous</span><b>' + esc(e.previous || '–') + '</b></div><div><span>Expected change</span><b>' + (f != null && p != null && unitOf(e.forecast) === unitOf(e.previous) ? (f > p ? '▲ higher' : f < p ? '▼ lower' : '= same') : '–') + '</b></div></div>';
    }
    h += '<h4>What it measures</h4><p>' + g[2] + '</p>';
    h += '<h4>Why it matters</h4><p>' + g[3] + '</p>';
    h += '<h4>Mainly moves</h4><p>' + (MOVES[e.country] || 'the related currency') + '.</p>';
    var tone = /Speech|communication|Rate decision/.test(g[1]);
    if (g[4] !== '—') h += '<h4>' + (tone ? 'If the tone is hawkish' : 'If it beats the forecast') + '</h4><p>' + g[4] + '</p><h4>' + (tone ? 'If the tone is dovish' : 'If it misses the forecast') + '</h4><p>' + g[5] + '</p>';
    h += newsFor(e, g[1]);
    var same = cal.filter(function (o) { return o !== e && o.country === e.country && o.t > now && o.impact !== 'Holiday'; }).slice(0, 3);
    if (same.length) h += '<h4>Next ' + esc(e.country) + ' releases</h4><ul class="cx-ev">' + same.map(function (o) { return '<li><span class="mono">' + new Date(o.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + '</span> ' + esc(o.title) + ' <em>' + o.impact + '</em></li>'; }).join('') + '</ul>';
    h += '<p class="d-actions"><button class="t-btn" type="button" data-ics="' + cal.indexOf(e) + '">Add to my calendar</button></p>';
    h += '<p class="t-fine">' + (e.t <= now ? 'This saved calendar has no actual figure; check the news wire for the result. ' : '') + 'Typical market mechanisms, not a prediction. Not investment advice.</p>';
    return h;
  }

  // ---------- headlines from the news wire (saved in this browser when the wire page loads)
  var REGION_WORDS = { USD: ['fed', 'u.s.', ' us ', 'powell', 'dollar', 'treasury', 'america', 'wall street'], EUR: ['ecb', 'euro', 'lagarde', 'germany', 'german', 'france', 'eurozone'], GBP: ['bank of england', 'boe', ' uk ', 'britain', 'british', 'sterling', 'pound'], JPY: ['japan', 'boj', 'yen', 'tokyo'], CAD: ['canada', 'canadian', 'bank of canada'], AUD: ['australia', 'australian', 'rba'], NZD: ['new zealand', 'rbnz', 'kiwi'], CHF: ['swiss', 'snb', 'franc'], CNY: ['china', 'chinese', 'pboc', 'yuan', 'beijing'], All: ['opec', 'oil', 'global'] };
  var TOPIC_WORDS = { 'Jobs report': ['job', 'payroll', 'employment', 'labor', 'labour', 'hiring'], 'Unemployment': ['unemployment', 'jobless', 'job'], 'Wages': ['wage', 'earnings', 'pay'], 'Consumer inflation': ['inflation', 'cpi', 'prices'], 'Producer prices': ['inflation', 'producer', 'prices'], 'PCE inflation': ['inflation', 'pce', 'prices'], 'GDP': ['gdp', 'growth', 'economy', 'recession'], 'Business survey (PMI)': ['pmi', 'manufacturing', 'factory', 'services', 'activity'], 'Retail sales': ['retail', 'consumer', 'spending', 'sales'], 'Rate decision': ['rate', 'central bank', 'policy', 'cut', 'hike'], 'Central bank communication': ['rate', 'central bank', 'policy', 'minutes'], 'Speech': ['rate', 'central bank', 'policy', 'says', 'said'], 'Energy': ['oil', 'crude', 'opec', 'gas'], 'Trade': ['trade', 'export', 'import', 'tariff'], 'Housing': ['housing', 'home', 'mortgage'], 'Industry': ['industrial', 'factory', 'manufacturing', 'output'] };
  var GENERIC = ['speaks', 'president', 'designate', 'governor', 'member', 'flash', 'final', 'prelim', 'estimate', 'change', 'index', 'rate', 'statement', 'conference', 'press', 'monetary', 'policy'];
  function newsFor(e, kind) {
    var cache = savedNews();
    if (!cache || !cache.items || !cache.items.length) return '<h4>In the news</h4><p>' + (newsState === 'loading' ? 'Loading today\'s headlines…' : 'The news source is busy right now; matching headlines will appear here once it answers (it retries every few minutes).') + '</p>';
    var reg = REGION_WORDS[e.country] || [], top = TOPIC_WORDS[kind] || [];
    var names = e.title.toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length >= 5 && GENERIC.indexOf(w) < 0; });
    var hits = cache.items.map(function (n) {
      var t = ' ' + n.title.toLowerCase() + ' ', s = 0;
      if (reg.some(function (w) { return t.indexOf(w) >= 0; })) s += 1;
      if (top.some(function (w) { return t.indexOf(w) >= 0; })) s += 1;
      if (names.some(function (w) { return t.indexOf(w) >= 0; })) s += 2;
      return { n: n, s: s };
    }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s || b.n.t - a.n.t; }).slice(0, 4);
    var age = Math.round((Date.now() - cache.t) / 60000);
    return '<h4>In the news</h4>' + (hits.length ? '<ul class="cx-rel">' + hits.map(function (x) { return '<li>' + (x.n.url ? '<a href="' + esc(x.n.url) + '" target="_blank" rel="noopener">' + esc(x.n.title) + '</a>' : esc(x.n.title)) + ' <em>' + esc(x.n.src || '') + '</em></li>'; }).join('') + '</ul>' : '<p>No matching headline in the latest wire update.</p>') +
      '<p class="t-fine">From the news wire, updated ' + (age < 60 ? age + ' min' : Math.round(age / 60) + ' h') + ' ago · <a href="' + (window.BASE || '/') + 'wire/">open the wire</a>.</p>';
  }

  // ---------- add releases to your own calendar app (.ics file, works with Google, Apple and Outlook)
  function icsTime(t) { return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'); }
  function icsText(s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); }
  function downloadIcs(list, name) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tidewire//Economic calendar//EN', 'CALSCALE:GREGORIAN'];
    list.forEach(function (e) {
      lines.push('BEGIN:VEVENT', 'UID:' + e.t + '-' + e.country + '-' + e.title.replace(/[^A-Za-z0-9]/g, '') + '@tidewire', 'DTSTAMP:' + icsTime(Date.now()), 'DTSTART:' + icsTime(e.t), 'DURATION:PT15M',
        'SUMMARY:' + icsText('[' + e.country + '] ' + e.title + ' (' + e.impact + ' impact)'),
        'DESCRIPTION:' + icsText('Forecast: ' + (e.forecast || '–') + '\nPrevious: ' + (e.previous || '–') + '\n' + guide(e)[2]),
        'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(e.country + ' ' + e.title + ' in 10 minutes'), 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(list.length + ' release' + (list.length === 1 ? '' : 's') + ' saved — open the file to add ' + (list.length === 1 ? 'it' : 'them') + ' to your calendar');
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-ics]'); if (b) { var e = cal[+b.getAttribute('data-ics')]; if (e) downloadIcs([e], 'tidewire-' + e.country + '-' + e.title.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() + '.ics'); return; }
    if (ev.target.closest('[data-ics-all]')) {
      var list = cal.filter(function (e) { return passes(e) && e.t > Date.now() && e.impact !== 'Holiday'; });
      if (!list.length) { toast('No upcoming release matches the current filters'); return; }
      downloadIcs(list, 'tidewire-week.ics');
    }
  });

  // ---------- state & rendering
  var newsState = 'loading';
  var cal = [], fImp = store.get('imp', ['High', 'Medium']), fCcy = store.get('ccy', []), fDay = 'all', fQ = '', hidePast = store.get('hidePast', false), selected = null;
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function passes(e) {
    return fImp.indexOf(e.impact) >= 0 && (!fCcy.length || fCcy.indexOf(e.country) >= 0) &&
      (!fQ || e.title.toLowerCase().indexOf(fQ) >= 0 || e.country.toLowerCase() === fQ) && (!hidePast || e.t > Date.now() - 60000);
  }
  function renderDays() {
    var days = [], seen = {};
    cal.forEach(function (e) { var k = dayKey(e.t); if (!seen[k]) { seen[k] = { k: k, t: e.t, n: 0, hi: 0 }; days.push(seen[k]); } if (passes(e)) { seen[k].n++; if (e.impact === 'High') seen[k].hi++; } });
    var today = dayKey(Date.now());
    $('[data-days]').innerHTML = '<button class="day' + (fDay === 'all' ? ' on' : '') + '" role="tab" aria-selected="' + (fDay === 'all') + '" data-day="all"><span class="d-w">Week</span><span class="d-n">All days</span></button>' +
      days.map(function (d) {
        var dt = new Date(d.t);
        return '<button class="day' + (fDay === d.k ? ' on' : '') + (d.k === today ? ' today' : '') + '" role="tab" aria-selected="' + (fDay === d.k) + '" data-day="' + d.k + '"><span class="d-w">' + dt.toLocaleDateString([], { weekday: 'short' }) + (d.k === today ? ' · today' : '') + '</span><span class="d-n">' + dt.toLocaleDateString([], { day: 'numeric', month: 'short' }) + '</span><span class="d-c">' + d.n + ' release' + (d.n === 1 ? '' : 's') + (d.hi ? ' · <b>' + d.hi + ' high</b>' : '') + '</span></button>';
      }).join('');
  }
  function renderFilters() {
    $('[data-imp]').innerHTML = ['High', 'Medium', 'Low', 'Holiday'].map(function (i) { return '<button class="chip imp-' + i.toLowerCase() + (fImp.indexOf(i) >= 0 ? ' on' : '') + '" data-impf="' + i + '"><i></i>' + i + '</button>'; }).join('');
    var ccys = []; cal.forEach(function (e) { if (ccys.indexOf(e.country) < 0) ccys.push(e.country); });
    ccys.sort();
    $('[data-ccy]').innerHTML = '<button class="chip' + (fCcy.length ? '' : ' on') + '" data-ccyf="">All</button>' + ccys.map(function (c) { return '<button class="chip' + (fCcy.indexOf(c) >= 0 ? ' on' : '') + '" data-ccyf="' + c + '" title="' + (NAMES[c] || c) + '">' + (c === 'All' ? 'Global' : c) + '</button>'; }).join('');
  }
  function renderList() {
    var now = Date.now();
    var list = cal.filter(function (e) { return passes(e) && (fDay === 'all' || dayKey(e.t) === fDay); });
    $('[data-list-title]').textContent = fDay === 'all' ? 'All week' : new Date(list[0] ? list[0].t : now).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    if (!list.length) { $('[data-cal]').innerHTML = '<p class="t-empty">No release matches these filters.</p>'; return; }
    var nextT = (cal.filter(function (e) { return passes(e) && e.t > now; })[0] || {}).t;
    var html = '', day = '';
    list.forEach(function (e) {
      var d = new Date(e.t), dk = dayKey(e.t), idx = cal.indexOf(e);
      if (dk !== day && fDay === 'all') { day = dk; html += '<p class="cal-day">' + d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) + '</p>'; }
      var past = e.t < now - 60000, isNext = e.t === nextT;
      html += '<div class="ce' + (past ? ' past' : '') + (isNext ? ' next' : '') + '"><button class="ce-row' + (selected === idx ? ' on' : '') + '" type="button" data-ev="' + idx + '">' +
        '<span class="ce-time mono">' + (e.impact === 'Holiday' ? 'All day' : d.toLocaleTimeString([], timeFmt)) + '</span>' +
        '<span class="ce-imp imp-' + e.impact.toLowerCase() + '" title="' + e.impact + ' impact"></span><span class="ce-c mono">' + esc(e.country) + '</span>' +
        '<span class="ce-t">' + esc(e.title) + (isNext ? '<em>next · ' + fmtIn(e.t - now) + '</em>' : '') + '</span>' +
        '<span class="ce-f mono" title="Forecast / previous">' + (e.forecast ? esc(e.forecast) : '–') + '<small>' + (e.previous ? esc(e.previous) : '') + '</small></span></button>' +
        '<div class="ce-x" hidden></div></div>';
    });
    $('[data-cal]').innerHTML = '<div class="cal-hd mono"><span>Time</span><span></span><span>Ccy</span><span>Release</span><span>Fcst / prev</span></div>' + html;
  }
  function renderBrief() {
    var now = Date.now(), up = cal.filter(function (e) { return e.t > now && e.impact !== 'Holiday'; });
    var hi = up.filter(function (e) { return e.impact === 'High'; });
    var busiest = {}; up.forEach(function (e) { busiest[e.country] = (busiest[e.country] || 0) + (e.impact === 'High' ? 3 : e.impact === 'Medium' ? 1 : 0); });
    var top = Object.keys(busiest).sort(function (a, b) { return busiest[b] - busiest[a]; }).slice(0, 3);
    var parts = ['<b>' + up.length + ' releases</b> still to come this week, <b>' + hi.length + ' high impact</b>.'];
    if (top.length) parts.push('Busiest: ' + top.map(function (c) { return NAMES[c] || c; }).join(', ') + '.');
    if (hi[0]) parts.push('Next high-impact: <b>' + esc(hi[0].country) + ' ' + esc(hi[0].title) + '</b> ' + fmtIn(hi[0].t - now) + '.');
    $('[data-brief]').innerHTML = parts.join(' ');
  }
  function renderAll() { renderDays(); renderFilters(); renderList(); renderBrief(); }

  // ---------- selecting a release: side panel on wide screens, inline on narrow ones
  var wide = window.matchMedia('(min-width:960px)');
  function select(idx, row) {
    selected = idx;
    $$('.ce-row').forEach(function (r) { r.classList.toggle('on', r === row); });
    $$('.ce-x').forEach(function (x) { if (x !== row.nextElementSibling) { x.hidden = true; x.innerHTML = ''; } });
    var html = details(cal[idx]);
    if (wide.matches) { $('[data-detail-body]').innerHTML = html; }
    else { var x = row.nextElementSibling; var open = !x.hidden; x.innerHTML = open ? '' : html; x.hidden = open; if (open) { row.classList.remove('on'); selected = null; } }
  }
  $('[data-cal]').addEventListener('click', function (e) { var b = e.target.closest('[data-ev]'); if (b) select(+b.getAttribute('data-ev'), b); });
  $('[data-days]').addEventListener('click', function (e) { var b = e.target.closest('[data-day]'); if (!b) return; fDay = b.getAttribute('data-day'); renderDays(); renderList(); });
  $('[data-imp]').addEventListener('click', function (e) { var b = e.target.closest('[data-impf]'); if (!b) return; var v = b.getAttribute('data-impf'), k = fImp.indexOf(v); if (k >= 0) fImp.splice(k, 1); else fImp.push(v); store.set('imp', fImp); renderAll(); });
  $('[data-ccy]').addEventListener('click', function (e) { var b = e.target.closest('[data-ccyf]'); if (!b) return; var v = b.getAttribute('data-ccyf'); if (!v) fCcy = []; else { var k = fCcy.indexOf(v); if (k >= 0) fCcy.splice(k, 1); else fCcy.push(v); } store.set('ccy', fCcy); renderAll(); });
  $('[data-q]').addEventListener('input', function (e) { fQ = e.target.value.trim().toLowerCase(); renderDays(); renderList(); });
  $('[data-hidepast]').checked = hidePast;
  $('[data-hidepast]').addEventListener('change', function (e) { hidePast = e.target.checked; store.set('hidePast', hidePast); renderAll(); });

  // ---------- alerts
  var alertsOn = store.get('calAlert', false), timers = [];
  $('[data-cal-alert]').checked = alertsOn;
  $('[data-cal-alert]').addEventListener('change', function (e) {
    alertsOn = e.target.checked; store.set('calAlert', alertsOn);
    if (alertsOn && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    schedule(); toast(alertsOn ? 'Alerts on while this page is open' : 'Alerts off');
  });
  function schedule() {
    timers.forEach(clearTimeout); timers = [];
    if (!alertsOn) return;
    cal.filter(function (e) { return e.impact === 'High'; }).forEach(function (e) {
      var wait = e.t - 10 * 60000 - Date.now();
      if (wait > 0 && wait < 2147483000) timers.push(setTimeout(function () {
        var body = e.title + (e.forecast ? ' · forecast ' + e.forecast : '');
        toast('In 10 minutes: ' + e.country + ' ' + body);
        if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('In 10 minutes: ' + e.country, { body: body, icon: (window.BASE || '/') + 'assets/favicon.svg' }); } catch (x) {} }
      }, wait));
    });
  }

  // ---------- load
  loadCalendar().then(function (res) {
    cal = res.events;
    var first = cal[0] ? new Date(cal[0].t) : null, stale = cal.length && cal[cal.length - 1].t < Date.now();
    $('[data-cal-src]').textContent = cal.length + ' releases · week of ' + (first ? first.toLocaleDateString([], { day: 'numeric', month: 'short' }) : '?') + (stale ? ' · out of date' : '');
    var today = dayKey(Date.now());
    if (cal.some(function (e) { return dayKey(e.t) === today; })) fDay = today;
    renderAll(); schedule();
    var nx = $('.ce.next .ce-row'); if (nx && wide.matches) select(+nx.getAttribute('data-ev'), nx);
  }).catch(function () { $('[data-cal]').innerHTML = '<p class="t-empty">The calendar could not be loaded.</p>'; $('[data-brief]').textContent = 'The calendar could not be loaded.'; });
  setInterval(function () { if (cal.length && !$('.ce-x:not([hidden])')) { renderDays(); renderList(); renderBrief(); } }, 60000);

  // ---------- today's headlines for the "In the news" section (shared with the news wire page)
  function refreshDetail() {
    if (selected == null || !cal[selected]) return;
    var html = details(cal[selected]);
    if (wide.matches) $('[data-detail-body]').innerHTML = html;
    else { var open = $('.ce-x:not([hidden])'); if (open) open.innerHTML = html; }
  }
  // One retry timer at a time: a new request (from the 15-minute interval) replaces any pending retry,
  // so failures never stack up into several retry loops.
  var newsRetry = null;
  function getNews() {
    clearTimeout(newsRetry); newsRetry = null;
    fetchNews(10).then(function () { newsState = 'ok'; refreshDetail(); })
      .catch(function () { newsState = 'busy'; refreshDetail(); newsRetry = setTimeout(getNews, 3 * 60000); });
  }
  setTimeout(getNews, 1500);
  setInterval(getNews, 15 * 60000);
})();
