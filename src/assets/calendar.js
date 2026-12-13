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
    [/non-farm|nfp|employment change|payroll/i, 'Jobs report', 'Net jobs added in the month (US nonfarm payrolls), with revisions to the two previous months.', 'A broad read on the labour market and wage pressure, which feed into inflation expectations. Markets often react more to what the number implies for rate expectations than to the headline itself. Revisions can matter as much as the headline.', 'Above forecast: often lifts the currency and short-term yields as rate-cut expectations are pushed back. Gold and rate-sensitive stocks may soften. The reaction depends on what was already priced in.', 'Below forecast: often weighs on the currency and yields as markets bring rate cuts forward, and gold may firm. A very weak print can also revive recession fears, which can hurt stocks.'],
    [/unemployment|jobless|claimant|claims/i, 'Unemployment', 'The share of the labour force that is out of work and looking for it, or the weekly count of new claims for unemployment benefits.', 'A rising unemployment rate or a sustained rise in claims is often read as the economy cooling, which can bring rate cuts forward. Weekly claims are noisy, so the four-week average usually tells you more than a single week.', 'Above forecast (a weaker labour market): often read as cooling, so the currency and yields may fall and gold may rise as rate cuts are priced in sooner.', 'Below forecast (a tighter labour market): tends to support the currency and keep rate expectations firmer.'],
    [/average hourly earnings|wage|earnings/i, 'Wages', 'Average hourly earnings: how fast pay is rising, usually month on month and year on year.', 'Wage growth feeds into services inflation, which central banks find slow to bring down. Strong wage growth can keep rates higher for longer even when payrolls are soft.', 'Above forecast: hotter wage growth tends to lift rate expectations, supporting the currency and yields.', 'Below forecast: softer wage growth can ease inflation worries, with yields and the currency often easing.'],
    [/\bcpi|consumer price|hicp/i, 'Consumer inflation', 'Prices paid by households. Core excludes food and energy, and the monthly core change is watched most closely.', 'Inflation sets the path of interest rates. Markets react to core readings relative to expectations, and a small surprise can move rate expectations meaningfully.', 'Above forecast: higher inflation tends to push rate expectations up, supporting the currency and yields and weighing on gold and growth stocks.', 'Below forecast: cooler inflation can bring rate cuts forward, with yields and the currency often falling and gold and growth stocks often rising.'],
    [/\bppi|producer price/i, 'Producer prices', 'Prices received by producers and wholesalers.', 'An early hint of where consumer inflation may go. The effect is usually smaller than for consumer prices, unless the components feed into core measures.', 'Above forecast: a modest hint of firmer consumer inflation ahead; the currency and yields may edge up.', 'Below forecast: a modest hint of easing consumer inflation; the currency and yields may edge down.'],
    [/\bpce/i, 'PCE inflation', 'The US inflation measure the Federal Reserve targets (core PCE, against a 2 percent reference). Much of it is estimated from CPI and PPI data, so surprises are often smaller than for CPI.', 'It feeds directly into the projections the Federal Reserve publishes, so it shapes expectations for policy.', 'Above forecast: reinforces the case for tighter policy; the dollar and yields may rise and gold may fall.', 'Below forecast: supports the case for easier policy; the dollar and yields may fall and gold may rise.'],
    [/gdp/i, 'GDP', 'Total output of the economy and how fast it is growing, usually quarter on quarter. The first estimate is often revised, so components such as consumer spending often carry more information than the headline.', 'Shapes recession odds and earnings expectations. It is published with a lag.', 'Above forecast: stronger growth tends to support the currency and stocks, though it can reduce the chance of rate cuts.', 'Below forecast: weaker growth can raise recession worries, with the currency and yields often falling and safe havens rising.'],
    [/\bpmi|\bism\b/i, 'Business survey (PMI)', 'A survey of purchasing managers. Above 50 means activity is expanding and below 50 means it is contracting. New orders are usually the most closely watched part.', 'A timely read on the economy that often leads official activity data. The prices-paid component can hint at inflation pressure.', 'Above forecast, or moving above 50: tends to support the currency and stocks.', 'Below forecast, or falling below 50: raises slowdown concerns, with the currency often weaker.'],
    [/retail sales/i, 'Retail sales', 'Monthly sales in shops and online. The headline includes cars and fuel. The control group excludes autos, fuel, building materials and food services, and feeds GDP estimates.', 'Consumer spending is the largest part of the economy, so this is a key growth gauge.', 'Above forecast: supports the currency and consumer-related stocks.', 'Below forecast: raises growth concerns; the currency may weaken.'],
    [/rate statement|rate decision|cash rate|bank rate|federal funds|refinancing|minimum bid|policy rate|overnight rate|interest rate/i, 'Rate decision', 'The main policy rate set by the central bank.', 'Markets usually expect the decision in advance, so the surprise is in the statement, the vote split, new projections and the press conference. What is signalled for the next few meetings matters more than the decision itself.', 'Hawkish: signals rates staying higher for longer. The currency and yields may rise, while stocks and gold may come under pressure.', 'Dovish: signals cuts ahead. The currency and yields may fall, while stocks and gold may gain support.'],
    [/fomc|minutes|statement|press conference|monetary policy report|mpc/i, 'Central bank communication', 'Minutes, statements or press conferences that explain policy decisions and show how officials see the outlook.', 'Changes in the balance of risks, or in how data-dependent the bank sounds, can shift rate expectations.', 'Hawkish tone: currency and yields may rise.', 'Dovish tone: currency and yields may fall.'],
    [/speaks|testifies|speech|remarks|hearing/i, 'Speech', 'A policymaker speaks in public.', 'The chair or governor usually carries more weight than other members. Most individual speeches move markets much less than a formal decision.', 'Hawkish remarks may lift the currency and yields.', 'Dovish remarks may weigh on the currency and yields.'],
    [/crude|\boil|natural gas|opec/i, 'Energy', 'Weekly oil or gas inventory reports, or producer-group (OPEC) meetings and decisions.', 'Energy prices feed into headline inflation over the following months and move exporter currencies such as the Canadian dollar.', 'A bigger-than-expected draw or tighter supply: tends to lift energy prices.', 'Builds or extra supply: tends to weigh on energy prices.'],
    [/confidence|sentiment/i, 'Confidence survey', 'How optimistic consumers or businesses feel. Inflation-expectation questions in some surveys can matter more than the headline.', 'Soft data: often moves markets less than hard data, but can hint at spending and hiring plans.', 'Above forecast: a small lift to the currency and risk appetite.', 'Below forecast: a small drag on the currency and sentiment.'],
    [/trade balance|current account|exports|imports/i, 'Trade', 'Exports minus imports, or the wider current-account balance.', 'Effects on currencies are usually small and often read ambiguously. It matters more for export-driven economies such as China, Japan and Germany.', 'A larger surplus or smaller deficit than expected: may modestly support the currency.', 'A larger deficit or smaller surplus than expected: may modestly weigh on the currency.'],
    [/housing|home sales|building permits|starts|house price/i, 'Housing', 'Housing starts, building permits, home sales and prices. It shows how mortgage rates are affecting households.', 'Housing is sensitive to rates and an early signal for construction and related spending, but it rarely moves markets much on its own.', 'Above forecast: a small support for growth expectations.', 'Below forecast: a minor drag that can add to slowdown worries.'],
    [/industrial|manufacturing|factory|durable|production|orders/i, 'Industry', 'Factory output, factory orders and durable goods orders. Core capital-goods orders (excluding defence and aircraft) are usually watched most.', 'A read on the industrial cycle and on business investment plans.', 'Above forecast: a small support for the currency and cyclical stocks.', 'Below forecast: a small drag on cyclical sectors and the currency.'],
    [/bank holiday|holiday/i, 'Market holiday', 'Markets in this country are closed or thin.', 'Lower liquidity can make moves elsewhere exaggerated.', '—', '—']
  ];
  var MOVES = { USD: 'the US dollar, US Treasury yields, gold and US stock indices', EUR: 'the euro (EUR/USD) and German bond yields', GBP: 'the pound and UK gilts', JPY: 'the yen (USD/JPY) and Japanese government bonds', CAD: 'the Canadian dollar and oil-linked assets', AUD: 'the Australian dollar and commodities', NZD: 'the New Zealand dollar', CHF: 'the Swiss franc', CNY: 'Chinese assets, commodities and the Australian dollar', All: 'markets broadly' };
  var NAMES = { USD: 'United States', EUR: 'Eurozone', GBP: 'United Kingdom', JPY: 'Japan', CAD: 'Canada', AUD: 'Australia', NZD: 'New Zealand', CHF: 'Switzerland', CNY: 'China', All: 'Global' };

  function guide(e) { return GUIDE.filter(function (g) { return g[0].test(e.title); })[0] || [null, 'Release', 'A scheduled economic release.', 'A result far from the forecast tends to move ' + (MOVES[e.country] || 'the related currency') + '.', 'Above the forecast: may support the currency.', 'Below the forecast: may weigh on the currency.']; }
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
    if (g[4] !== '—') h += '<h4>' + (tone ? 'If the tone is hawkish' : 'If it comes in above the forecast') + '</h4><p>' + g[4] + '</p><h4>' + (tone ? 'If the tone is dovish' : 'If it comes in below the forecast') + '</h4><p>' + g[5] + '</p>';
    h += newsFor(e, g[1]);
    var same = cal.filter(function (o) { return o !== e && o.country === e.country && o.t > now && o.impact !== 'Holiday'; }).slice(0, 3);
    if (same.length) h += '<h4>Next ' + esc(e.country) + ' releases</h4><ul class="cx-ev">' + same.map(function (o) { return '<li><span class="mono">' + new Date(o.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + '</span> ' + esc(o.title) + ' <em>' + o.impact + '</em></li>'; }).join('') + '</ul>';
    h += '<p class="d-actions"><button class="t-btn" type="button" data-ics="' + cal.indexOf(e) + '">Add to my calendar</button></p>';
    h += '<p class="t-fine">' + (e.t <= now ? 'This saved calendar has no actual figure; check the news wire for the result. ' : '') + 'Typical market mechanisms, not a prediction. Not investment advice.</p>';
    return h;
  }

  // ---------- headlines from the news wire (saved in this browser when the wire page loads)
  var REGION_WORDS = { USD: ['fed', 'federal reserve', 'u.s.', ' us ', 'powell', 'dollar', 'treasury', 'america', 'wall street'], EUR: ['ecb', 'euro', 'lagarde', 'germany', 'german', 'france', 'eurozone'], GBP: ['bank of england', 'boe', ' uk ', 'britain', 'british', 'sterling', 'pound'], JPY: ['japan', 'boj', 'yen', 'tokyo'], CAD: ['canada', 'canadian', 'bank of canada'], AUD: ['australia', 'australian', 'rba'], NZD: ['new zealand', 'rbnz', 'kiwi'], CHF: ['swiss', 'snb', 'franc'], CNY: ['china', 'chinese', 'pboc', 'yuan', 'beijing'], All: ['opec', 'oil', 'global'] };
  var TOPIC_WORDS = { 'Jobs report': ['job', 'payroll', 'employment', 'labor', 'labour', 'hiring'], 'Unemployment': ['unemployment', 'jobless', 'job'], 'Wages': ['wage', 'earnings', 'pay'], 'Consumer inflation': ['inflation', 'cpi', 'prices'], 'Producer prices': ['inflation', 'producer', 'prices'], 'PCE inflation': ['inflation', 'pce', 'prices'], 'GDP': ['gdp', 'growth', 'economy', 'recession'], 'Business survey (PMI)': ['pmi', 'manufacturing', 'factory', 'services', 'activity'], 'Retail sales': ['retail', 'consumer', 'spending', 'sales'], 'Rate decision': ['rate', 'central bank', 'policy', 'cut', 'hike'], 'Central bank communication': ['rate', 'central bank', 'policy', 'minutes'], 'Speech': ['rate', 'central bank', 'policy', 'says', 'said'], 'Energy': ['oil', 'crude', 'opec', 'gas'], 'Trade': ['trade', 'export', 'import', 'tariff'], 'Housing': ['housing', 'home', 'mortgage'], 'Industry': ['industrial', 'factory', 'manufacturing', 'output'] };
  var GENERIC = ['speaks', 'president', 'designate', 'governor', 'member', 'flash', 'final', 'prelim', 'estimate', 'change', 'index', 'rate', 'statement', 'conference', 'press', 'monetary', 'policy'];
  // Whole-word match, as in wire.js: 'euro' must not match 'Europe'.
  function kwHit(t, k) {
    var core = k.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var tail = /\s$/.test(k) ? '(?![a-z])' : '(?:s|es|ed|d|ing|ion|ions|ies|ation)?(?![a-z])';
    return new RegExp('(?:^|[^a-z])' + core + tail).test(t);
  }
  function newsFor(e, kind) {
    var cache = savedNews();
    if (!cache || !cache.items || !cache.items.length) return '<h4>In the news</h4><p>' + (newsState === 'loading' ? 'Loading today\'s headlines…' : 'The news source is busy right now; matching headlines will appear here once it answers (it retries every few minutes).') + '</p>';
    var reg = REGION_WORDS[e.country] || [], top = TOPIC_WORDS[kind] || [];
    var names = e.title.toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length >= 5 && GENERIC.indexOf(w) < 0; });
    var hits = cache.items.map(function (n) {
      var t = ' ' + n.title.toLowerCase() + ' ', s = 0;
      if (reg.some(function (w) { return kwHit(t, w); })) s += 1;
      if (top.some(function (w) { return kwHit(t, w); })) s += 1;
      if (names.some(function (w) { return kwHit(t, w); })) s += 2;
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
