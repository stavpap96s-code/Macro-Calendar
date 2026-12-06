/* Tidewire: macro wire (free GDELT headlines) + economic calendar, each with a detailed context panel.
   Everything runs in the browser; nothing is sent anywhere except the public data requests. */
(function () {
  var root = $('#term');
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('ls-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('ls-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; var h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago'; }
  function has(t, list) { for (var i = 0; i < list.length; i++) if (t.indexOf(list[i]) >= 0) return true; return false; }

  // ===================== CLASSIFICATION RULES =====================
  var TOPICS = [
    { id: 'cb', name: 'Central banks', kw: ['federal reserve', 'the fed', 'fed ', "fed's", 'fomc', 'powell', 'ecb', 'lagarde', 'bank of england', 'boe', 'bank of japan', 'boj', 'ueda', 'pboc', 'rba', 'snb', 'bank of canada', 'rate cut', 'rate hike', 'interest rate', 'monetary policy', 'central bank', 'basis point', 'policymaker'],
      ctx: 'Central banks set short-term rates; markets price the expected path through rate futures and 2-year yields. What moves prices is the gap between what is said and what is already priced — guidance on the next two or three meetings usually matters more than today\'s decision.' },
    { id: 'infl', name: 'Inflation', kw: ['inflation', 'cpi', 'consumer price', 'pce', 'ppi', 'producer price', 'price pressure', 'deflation', 'core prices', 'cost of living'],
      ctx: 'Inflation drives the rate path. Core measures (excluding food and energy) and month-on-month changes matter most; services inflation is the stickiest and the one policymakers watch closely. A 0.1-point miss on core is often enough to reprice the next decisions.' },
    { id: 'jobs', name: 'Jobs', kw: ['payroll', 'nfp', 'jobless', 'unemployment', 'jobs report', 'labor market', 'labour market', 'hiring', 'layoff', 'wages', 'employment', 'job cuts', 'job growth'],
      ctx: 'Labour data feeds both growth and inflation (through wages). A tight labour market keeps wage pressure and rates higher; rising unemployment is the classic trigger for faster rate cuts. Revisions to prior months can matter as much as the headline.' },
    { id: 'growth', name: 'Growth', kw: ['gdp', 'recession', 'pmi', 'retail sales', 'manufacturing', 'economic growth', 'slowdown', 'consumer confidence', 'industrial production', 'housing', 'economy'],
      ctx: 'Activity data shapes recession odds and earnings expectations. Business surveys (PMIs) lead, GDP lags and is revised; a reading crossing 50 on a PMI or a negative GDP quarter changes the narrative more than small beats or misses.' },
    { id: 'energy', name: 'Energy', kw: ['opec', 'oil', 'crude', 'brent', 'wti', 'natural gas', 'lng', 'gasoline', 'energy price', 'refiner'],
      ctx: 'Energy prices pass into headline inflation within one to three months and shift the terms of trade: producers (CAD, NOK, Gulf states) gain, importers (Europe, Japan, India) lose. Physical disruptions matter more than statements of intent.' },
    { id: 'geo', name: 'Trade & geopolitics', kw: ['tariff', 'trade war', 'sanction', ' war', 'missile', 'attack', 'conflict', 'ceasefire', 'election', 'geopolitic', 'strait', 'military', 'invasion', 'trade deal', 'export control', 'shutdown'],
      ctx: 'Geopolitical and trade shocks work through three channels: risk appetite (flows into gold, the yen, the Swiss franc and government bonds), supply chains (costs and margins) and commodity supply. First moves often fade unless supply is actually disrupted or policy changes.' },
    { id: 'crypto', name: 'Crypto', kw: ['bitcoin', 'crypto', 'ethereum', 'stablecoin', 'btc'],
      ctx: 'Crypto trades as a high-beta risk asset: sensitive to global liquidity, fund flows (ETFs) and regulation. It tends to move with tech stocks when rates expectations shift.' },
    { id: 'mkts', name: 'Markets', kw: ['stocks', 'wall street', 's&p', 'nasdaq', 'dow ', 'treasury', 'bond yield', 'yields', 'dollar', 'gold', 'yen', 'euro', 'sterling', 'equities'],
      ctx: 'This headline describes price action rather than a new driver. Look for the underlying cause (data, central bank, geopolitics) in related coverage before reading anything into the move.' }
  ];
  var TOPIC = {}; TOPICS.forEach(function (t) { TOPIC[t.id] = t; });
  var REGIONS = [
    { id: 'US', name: 'United States', ccy: 'USD', kw: ['fed', 'powell', 'u.s.', ' us ', 'american', 'wall street', 'treasury', 'dollar', 'washington', 'white house', 'trump', 'fomc', 'nfp', 'payroll', 'america'],
      ctx: 'The Federal Reserve sets US policy. The dollar is the world\'s funding currency, so US surprises move every USD pair, gold and global equities.' },
    { id: 'EU', name: 'Eurozone', ccy: 'EUR', kw: ['ecb', 'eurozone', 'euro zone', 'euro area', 'germany', 'german', 'france', 'french', 'italy', 'lagarde', 'european', 'brussels', ' eu '],
      ctx: 'The ECB sets policy for the euro area; news here moves EUR/USD and German Bund yields first, and Italian spreads when stress rises.' },
    { id: 'UK', name: 'United Kingdom', ccy: 'GBP', kw: ['bank of england', 'boe', 'britain', 'british', ' uk ', 'u.k.', 'sterling', 'pound', 'london', 'reeves'],
      ctx: 'The Bank of England sets UK rates; sterling and gilts react, and fiscal news can move gilts sharply.' },
    { id: 'JP', name: 'Japan', ccy: 'JPY', kw: ['japan', 'boj', 'bank of japan', 'yen', 'tokyo', 'ueda', 'nikkei'],
      ctx: 'The Bank of Japan keeps rates near the lowest in the world; the yen is a funding and safe-haven currency, so BoJ tightening can trigger wider unwinds of carry trades.' },
    { id: 'CN', name: 'China', ccy: 'CNY', kw: ['china', 'chinese', 'beijing', 'yuan', 'pboc', 'xi '],
      ctx: 'China\'s demand drives commodities (oil, copper, iron ore) and the Australian dollar; stimulus announcements usually matter more than individual data prints.' },
    { id: 'CA', name: 'Canada', ccy: 'CAD', kw: ['canada', 'canadian', 'bank of canada', 'loonie', 'ottawa'],
      ctx: 'The Bank of Canada sets rates; the Canadian dollar also tracks oil prices and US trade policy.' },
    { id: 'AU', name: 'Australia', ccy: 'AUD', kw: ['australia', 'australian', 'rba', 'aussie'],
      ctx: 'The RBA sets rates; the Australian dollar is a proxy for China demand and global risk appetite.' },
    { id: 'ME', name: 'Middle East', ccy: '', kw: ['opec', 'saudi', 'iran', 'israel', 'gulf', 'hormuz', 'gaza', 'yemen', 'houthi', 'qatar', 'uae'],
      ctx: 'Key oil-producing region and shipping routes (Strait of Hormuz, Red Sea): watch Brent, shipping costs and safe-haven flows.' },
    { id: 'RU', name: 'Russia / Ukraine', ccy: '', kw: ['russia', 'ukrain', 'kremlin', 'moscow', 'kyiv', 'putin'],
      ctx: 'Matters mostly through energy (gas to Europe), grains and sanctions; European assets are the most exposed.' }
  ];
  var REGION = {}; REGIONS.forEach(function (r) { REGION[r.id] = r; });
  var ANAME = { SP500: 'US stocks', NASDAQ: 'Nasdaq', GOLD: 'Gold', OIL: 'Oil', NATGAS: 'Nat gas', EURUSD: 'EUR/USD', USDJPY: 'USD/JPY', USDCAD: 'USD/CAD', BTC: 'Bitcoin', YIELDS: 'Bond yields' };
  // when a region's currency strengthens, these pairs move this way
  var CCY_UP = { US: { EURUSD: -1, USDJPY: 1, USDCAD: 1 }, EU: { EURUSD: 1 }, JP: { USDJPY: -1 }, CA: { USDCAD: -1 } };

  var SIGNALS = [
    { id: 'hawk', label: 'Hawkish', kw: ['rate hike', 'raises rates', 'raise rates', 'hike rates', 'hawkish', 'higher for longer', 'tightening', 'fewer cuts', 'no rush to cut', 'pushes back', 'sticky inflation', 'hotter-than-expected', 'hotter than expected', 'inflation rises', 'inflation rose', 'inflation accelerat', 'inflation jumps', 'inflation climbs', 'prices rise', 'prices rose', 'above expectations', 'rate rise'],
      ccy: 1, fx: { YIELDS: 0.8, SP500: -0.6, NASDAQ: -0.9, GOLD: -0.7, BTC: -0.5 },
      what: 'The headline points to interest rates staying higher, or rising, compared with what markets expected.',
      why: { YIELDS: 'Rate expectations reprice higher; 2-year yields lead.', CCY: 'Higher expected rates attract capital into the currency.', GOLD: 'Higher real yields raise the cost of holding an asset that pays no interest.', SP500: 'A higher discount rate weighs on valuations.', NASDAQ: 'Long-duration growth stocks are the most rate-sensitive.', BTC: 'Tighter liquidity hits speculative assets first.' } },
    { id: 'dove', label: 'Dovish', kw: ['rate cut', 'cuts rates', 'cut rates', 'dovish', 'easing', 'lower rates', 'inflation cools', 'inflation cooled', 'cooler-than-expected', 'cooler than expected', 'softer inflation', 'inflation eases', 'inflation eased', 'inflation slows', 'inflation falls', 'inflation fell', 'disinflation', 'below expectations', 'rate reduction', 'more cuts'],
      ccy: -1, fx: { YIELDS: -0.8, SP500: 0.6, NASDAQ: 0.9, GOLD: 0.7, BTC: 0.5 },
      what: 'The headline points to lower interest rates ahead, or cooling inflation that makes cuts more likely.',
      why: { YIELDS: 'Rate-cut expectations pull short-term yields lower.', CCY: 'Lower expected rates reduce the currency\'s yield appeal.', GOLD: 'Lower real yields make gold cheaper to hold.', SP500: 'A lower discount rate supports valuations.', NASDAQ: 'Rate-sensitive growth stocks benefit most.', BTC: 'Easier liquidity supports speculative assets.' } },
    { id: 'strong', label: 'Strong data', kw: ['beats', 'beat expectations', 'better-than-expected', 'better than expected', 'stronger-than-expected', 'stronger than expected', 'surges', 'surged', 'jumps', 'robust', 'strong jobs', 'solid growth', 'expands', 'expanded', 'rebound', 'accelerates', 'upbeat', 'resilient', 'tops'],
      needTopic: ['jobs', 'growth', 'infl'], ccy: 0.7, fx: { YIELDS: 0.4, SP500: 0.4, NASDAQ: 0.3, GOLD: -0.3, OIL: 0.3 },
      what: 'The economy is doing better than forecast.',
      why: { YIELDS: 'Growth and rate expectations move up.', CCY: 'Stronger growth supports the currency and pushes rate cuts further out.', SP500: 'Better growth supports earnings.', NASDAQ: 'Earnings support, partly offset by higher yields.', GOLD: 'Fewer cuts expected keeps real yields firm.', OIL: 'Stronger activity implies firmer demand.' } },
    { id: 'weak', label: 'Weak data', kw: ['misses', 'missed expectations', 'worse-than-expected', 'worse than expected', 'weaker-than-expected', 'weaker than expected', 'contraction', 'contracts', 'shrinks', 'shrank', 'slumps', 'slump', 'recession', 'layoff', 'job cuts', 'slowdown', 'weak demand', 'downturn', 'stalls', 'plunge'],
      ccy: -0.7, fx: { YIELDS: -0.5, SP500: -0.6, NASDAQ: -0.6, GOLD: 0.6, OIL: -0.4, BTC: -0.3 },
      what: 'The economy is doing worse than forecast, or a slowdown is spreading.',
      why: { YIELDS: 'Rate-cut expectations pull yields lower.', CCY: 'Cuts get priced in sooner, so the currency loses yield appeal.', SP500: 'Earnings and growth outlook get downgraded.', NASDAQ: 'Risk appetite fades.', GOLD: 'Lower yields plus safe-haven demand.', OIL: 'Weaker demand outlook.', BTC: 'Risk appetite fades.' } },
    { id: 'supcut', label: 'Supply squeeze', kw: ['output cut', 'production cut', 'supply cut', 'extends cuts', 'extend cuts', 'supply disruption', 'pipeline attack', 'refinery outage', 'oil sanctions', 'hormuz', 'cuts output', 'inventories fall', 'stockpiles fall', 'draw in'],
      needTopic: ['energy', 'geo'], ccy: 0, fx: { OIL: 1, NATGAS: 0.4, USDCAD: -0.5, SP500: -0.2 },
      what: 'Less oil or gas reaching the market.',
      why: { OIL: 'Fewer barrels available pushes prices up.', NATGAS: 'The energy complex moves together on supply risk.', USDCAD: 'The Canadian dollar tracks oil, so USD/CAD tends to fall.', SP500: 'Higher input costs and renewed inflation risk.' } },
    { id: 'supup', label: 'More supply', kw: ['raise output', 'boost output', 'output hike', 'increase output', 'oversupply', 'glut', 'inventories rise', 'stockpiles rise', 'build in', 'surplus'],
      needTopic: ['energy'], ccy: 0, fx: { OIL: -1, NATGAS: -0.3, USDCAD: 0.4 },
      what: 'More oil or gas reaching the market.',
      why: { OIL: 'Extra supply caps prices.', NATGAS: 'The energy complex softens with it.', USDCAD: 'Weaker oil weighs on the Canadian dollar.' } },
    { id: 'riskoff', label: 'Risk-off', kw: [' war', 'missile', 'attack', 'escalat', 'conflict', 'invasion', 'tension', 'crisis', 'default', 'bank failure', 'sell-off', 'selloff', 'turmoil', 'airstrike', 'strikes on', 'threat'],
      ccy: 0, fx: { GOLD: 0.8, YIELDS: -0.4, SP500: -0.6, NASDAQ: -0.6, USDJPY: -0.5, BTC: -0.4, OIL: 0.3 },
      what: 'Rising tension or financial stress.',
      why: { GOLD: 'The classic safe haven.', YIELDS: 'Flight to safety into government bonds.', SP500: 'Investors cut risk exposure.', NASDAQ: 'High-valuation stocks are sold first.', USDJPY: 'The yen is a safe-haven currency, so USD/JPY tends to fall.', BTC: 'Trades as a high-beta risk asset.', OIL: 'Risk premium if supply routes are involved.' } },
    { id: 'riskon', label: 'Risk-on', kw: ['ceasefire', 'peace deal', 'trade deal', 'truce', 'de-escalat', 'rally', 'record high', 'stimulus', 'all-time high', 'agreement reached'],
      ccy: 0, fx: { SP500: 0.7, NASDAQ: 0.7, GOLD: -0.4, USDJPY: 0.4, BTC: 0.5, YIELDS: 0.3 },
      what: 'Easing tension or supportive policy lifts confidence.',
      why: { SP500: 'Investors add risk.', NASDAQ: 'High-beta stocks lead rallies.', GOLD: 'Safe-haven demand unwinds.', USDJPY: 'Haven yen is sold.', BTC: 'Risk appetite returns.', YIELDS: 'Money leaves safe government bonds.' } },
    { id: 'tariff', label: 'Trade friction', kw: ['tariff', 'trade war', 'export control', 'import dut', 'trade barrier', 'retaliat'],
      ccy: 0, fx: { SP500: -0.5, NASDAQ: -0.6, GOLD: 0.5, USDCAD: 0.3 },
      what: 'New or threatened barriers to trade.',
      why: { SP500: 'Higher import costs squeeze margins and growth.', NASDAQ: 'Tech supply chains and export controls are exposed.', GOLD: 'Hedge against policy uncertainty.', USDCAD: 'Trade-exposed currencies such as the Canadian dollar weaken.' } },
    { id: 'cryptoup', label: 'Crypto inflows', kw: ['etf inflow', 'inflows', 'approval', 'adoption', 'strategic reserve', 'record inflow', 'buys bitcoin'],
      needTopic: ['crypto'], ccy: 0, fx: { BTC: 1 }, what: 'Fresh money or approval flowing into crypto.', why: { BTC: 'Positive flow and adoption signal.' } },
    { id: 'cryptodn', label: 'Crypto stress', kw: ['hack', ' ban', 'crackdown', 'outflow', 'liquidation', 'exploit', 'collapse', 'lawsuit'],
      needTopic: ['crypto'], ccy: 0, fx: { BTC: -1 }, what: 'Bad news for crypto confidence or regulation.', why: { BTC: 'Negative flow or regulatory signal.' } }
  ];
  var SURPRISE = ['unexpected', 'surprise', 'unexpectedly', 'shock', 'beats', 'beat ', 'misses', 'missed', 'miss ', 'tops', 'above expectations', 'below expectations', 'above forecast', 'below forecast', 'than expected', 'than forecast', 'stronger-than', 'weaker-than', 'hotter', 'cooler-than', 'defies'];
  var PRICED = ['as expected', 'in line', 'widely expected', 'as forecast', 'largely expected', 'expected to', 'holds steady', 'keeps rates unchanged', 'leaves rates unchanged'];
  var STOP = 'the,and,for,with,from,that,this,after,over,into,amid,says,said,will,more,than,have,has,its,their,about,what,when,could,would,new,news,how,why,are,was,were,but,not,just,year,week,its'.split(',');

  function analyse(item) {
    var t = ' ' + item.title.toLowerCase().replace(/[’']/g, "'") + ' ';
    var topics = TOPICS.filter(function (x) { return has(t, x.kw); }).map(function (x) { return x.id; });
    var regions = REGIONS.filter(function (x) { return has(t, x.kw); }).map(function (x) { return x.id; });
    var sigs = SIGNALS.filter(function (s) { return has(t, s.kw) && (!s.needTopic || s.needTopic.some(function (n) { return topics.indexOf(n) >= 0; })); });
    var ids = sigs.map(function (s) { return s.id; });
    var mixed = ids.indexOf('hawk') >= 0 && ids.indexOf('dove') >= 0;
    if (mixed) sigs = sigs.filter(function (s) { return s.id !== 'hawk' && s.id !== 'dove'; });
    var lean = {}, parts = [];
    function add(a, v, s, why) { lean[a] = (lean[a] || 0) + v; parts.push({ a: a, v: v, s: s, why: why }); }
    sigs.forEach(function (s) {
      Object.keys(s.fx).forEach(function (a) { add(a, s.fx[a], s, s.why[a]); });
      if (s.ccy) {
        var reg = regions.filter(function (r) { return CCY_UP[r]; });
        if (!reg.length && topics.some(function (x) { return x === 'cb' || x === 'infl' || x === 'jobs'; })) reg = ['US'];
        reg.slice(0, 1).forEach(function (r) {
          var m = CCY_UP[r];
          Object.keys(m).forEach(function (a) { add(a, m[a] * s.ccy, s, (s.why.CCY || '') + ' (' + REGION[r].ccy + (m[a] * s.ccy > 0 === (a.indexOf(REGION[r].ccy) === 0) ? ' stronger' : ' weaker') + ')'); });
          if (r === 'US' && s.ccy) add('GOLD', -0.4 * s.ccy, s, 'Gold is priced in dollars: a stronger dollar usually weighs on it.');
        });
      }
    });
    Object.keys(lean).forEach(function (a) { if (Math.abs(lean[a]) < 0.25) delete lean[a]; });
    var core = topics.some(function (x) { return x === 'cb' || x === 'infl' || x === 'jobs'; });
    var big = has(t, ['surprise', 'unexpected', 'emergency', 'record', 'biggest', 'shock', 'plunge', 'soar', 'crash']);
    item.topics = topics; item.regions = regions; item.sigs = sigs; item.lean = lean; item.parts = parts; item.mixed = mixed;
    item.impact = sigs.length && (core || big) ? 3 : sigs.length || core ? 2 : 1;
    var vsNum = /\d[\d,.]*\s?(k|m|bn|%|bps?)?\s+(vs\.?|versus|against)\s+(an?\s+)?(expected\s+|forecast\s+|estimated?\s+|consensus\s+)?\d/i.test(item.title);
    item.surprise = has(t, SURPRISE) || vsNum ? 'yes' : has(t, PRICED) ? 'priced' : '';
    item.tokens = t.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 3 && STOP.indexOf(w) < 0; });
    return item;
  }

  // figures quoted in a headline: "256K vs 185K expected", "5.50%", "25bp"
  function figures(title) {
    var out = [];
    var vs = /([+-]?\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|%|bps?|basis points)?\s+(?:vs\.?|versus|against|compared with)\s+(?:an?\s+)?(?:expected\s+|forecast\s+|estimated?\s+|consensus\s+)?([+-]?\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|%|bps?)?/i.exec(title);
    if (vs) {
      var a = parseFloat(vs[1].replace(/,/g, '')), e = parseFloat(vs[3].replace(/,/g, '')), u = vs[2] || vs[4] || '';
      var d = a - e;
      out.push('Actual <b>' + vs[1] + u + '</b> vs expected <b>' + vs[3] + (vs[4] || u) + '</b> → ' + (d === 0 ? 'in line' : (d > 0 ? 'above' : 'below') + ' by ' + Math.abs(+d.toFixed(2)) + u + (e ? ' (' + (d > 0 ? '+' : '') + (d / Math.abs(e) * 100).toFixed(0) + '%)' : '')) + '.');
    }
    var nums = title.match(/[+-]?\d+(?:\.\d+)?\s?(?:%|bps?\b|basis points|k\b|bn\b|billion|million|trillion)/gi) || [];
    var rest = nums.filter(function (n) { return !vs || vs[0].indexOf(n.trim()) < 0; });
    if (rest.length) out.push('Figures mentioned: ' + rest.map(function (n) { return '<b>' + esc(n.trim()) + '</b>'; }).join(', ') + '.');
    return out;
  }

  // ===================== NEWS (GDELT, free) =====================
  var Q = '(inflation OR "interest rates" OR "central bank" OR "federal reserve" OR ECB OR "Bank of Japan" OR "Bank of England" OR OPEC OR payrolls OR unemployment OR GDP OR recession OR tariffs OR "oil prices" OR "treasury yields" OR bitcoin) sourcelang:english';
  var NEWS_URL = 'https://api.gdeltproject.org/api/v2/doc/doc?query=' + encodeURIComponent(Q) + '&mode=artlist&maxrecords=150&timespan=24h&sort=datedesc&format=json';
  var news = [], shown = 40;
  var SAMPLE = [
    ['Fed officials signal no rush to cut rates as inflation stays sticky', 'reuters.com', 20], ['Oil climbs as OPEC+ agrees to extend output cuts into next year', 'bloomberg.com', 55],
    ['US payrolls beat expectations at 256K vs 185K expected, unemployment edges lower', 'cnbc.com', 90], ['ECB policymakers open the door to another rate cut as inflation cools', 'ft.com', 140],
    ['China factory activity contracts for a second month, PMI shows', 'reuters.com', 200], ['Gold hits record high as Middle East tensions escalate', 'marketwatch.com', 260],
    ['Bank of Japan weighs rate hike as yen slides', 'nikkei.com', 330], ['New tariffs on imports rattle Wall Street, Nasdaq slumps', 'apnews.com', 480],
    ['UK inflation eases more than expected to 2.1%, sterling dips', 'theguardian.com', 560]
  ];
  function parseSeen(s) { return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15)); }
  function clean(t) { return t.replace(/\s+/g, ' ').replace(/ ([,.:;!?])/g, '$1').replace(/ - [^-]+$/, '').trim(); }
  var retryT = null, retries = 0;
  function retryNews() { if (retryT || retries > 8) return; retries++; retryT = setTimeout(function () { retryT = null; loadNews(true); }, retries === 1 ? 8000 : 60000); }
  function loadNews(force) {
    var cache = store.get('news', null);
    if (!force && cache && Date.now() - cache.t < 4 * 60000) { useNews(cache.items, cache.t, true); return Promise.resolve(); }
    setSt('news', 'wait', 'News: updating');
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(NEWS_URL, ctl ? { signal: ctl.signal } : {}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      var seen = {}, items = [];
      (d.articles || []).forEach(function (a) {
        var title = clean(a.title || ''); if (title.length < 25) return;
        var key = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60); if (seen[key]) return; seen[key] = 1;
        items.push({ title: title, url: a.url, src: a.domain, t: parseSeen(a.seendate) });
      });
      if (!items.length) throw new Error('empty');
      store.set('news', { t: Date.now(), items: items });
      useNews(items, Date.now(), true);
    }).catch(function () {
      if (cache) { useNews(cache.items, cache.t, true); setSt('news', 'warn', 'News: showing copy from ' + ago(cache.t) + ' (GDELT busy, retrying)'); }
      retryNews();
      if (!cache) useNews(SAMPLE.map(function (s) { return { title: s[0], src: s[1], url: '', t: Date.now() - s[2] * 60000, sample: true }; }), Date.now(), false);
    });
  }
  function useNews(items, at, live) {
    if (live) retries = 0;
    var before = {}; news.forEach(function (n) { before[n.title] = 1; });
    news = items.map(function (i) { return analyse(Object.assign({}, i)); });
    setSt('news', live ? 'ok' : 'warn', live ? 'News: ' + news.length + ' headlines · ' + ago(at) : 'News: GDELT unreachable — showing examples, retrying');
    if (Object.keys(before).length) notifyWatch(news.filter(function (n) { return !before[n.title]; }));
    renderWire(); renderBrief(); if (cal.length) renderCal();
  }

  // ===================== CONTEXT PANELS =====================
  var CCY_RE = { infl: /cpi|pce|ppi|inflation|price/i, jobs: /employment|payroll|unemployment|jobless|claims|earnings|wage/i, cb: /rate|speaks|minutes|statement|press|policy|fomc|testif|meeting/i, growth: /gdp|pmi|ism|retail|production|sentiment|confidence|sales|orders/i, energy: /crude|oil|natural gas|opec/i };
  function nextEvents(regions, topics, n) {
    var now = Date.now(), ccys = regions.map(function (r) { return REGION[r] && REGION[r].ccy; }).filter(Boolean);
    if (!ccys.length && topics.some(function (x) { return x === 'cb' || x === 'infl' || x === 'jobs'; })) ccys = ['USD'];
    if (topics.indexOf('energy') >= 0) ccys.push('All', 'USD', 'CAD');
    var res = cal.filter(function (e) {
      if (e.t <= now || e.impact === 'Holiday') return false;
      var ccyOk = ccys.indexOf(e.country) >= 0, topOk = topics.some(function (x) { return CCY_RE[x] && CCY_RE[x].test(e.title); });
      return (ccyOk && topOk) || (topOk && topics.indexOf('energy') >= 0);
    });
    if (res.length < 2) res = res.concat(cal.filter(function (e) { return e.t > now && e.impact === 'High' && ccys.indexOf(e.country) >= 0 && res.indexOf(e) < 0; }));
    return res.slice(0, n || 3);
  }
  function related(item, n) {
    return news.filter(function (o) {
      if (o === item) return false;
      var shared = o.tokens.filter(function (w) { return item.tokens.indexOf(w) >= 0; }).length;
      var same = item.topics[0] && o.topics.indexOf(item.topics[0]) >= 0 && item.regions[0] && o.regions.indexOf(item.regions[0]) >= 0;
      return shared >= 3 || (same && shared >= 1);
    }).slice(0, n || 4);
  }
  function evLine(e) {
    return '<li><span class="mono">' + esc(e.country) + '</span> ' + esc(e.title) + ' <em>' + new Date(e.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + ' · ' + fmtIn(e.t - Date.now()) + '</em>' +
      (e.forecast ? ' <small>fcst ' + esc(e.forecast) + (e.previous ? ' / prev ' + esc(e.previous) : '') + '</small>' : '') + '</li>';
  }
  function newsContext(n) {
    var h = '';
    var tags = n.sigs.map(function (s) { return '<span class="cx-tag sig">' + s.label + '</span>'; }).concat(n.topics.map(function (x) { return '<span class="cx-tag">' + TOPIC[x].name + '</span>'; }), n.regions.map(function (r) { return '<span class="cx-tag">' + REGION[r].name + '</span>'; }));
    tags.push('<span class="cx-tag imp' + n.impact + '">' + ['', 'Low', 'Medium', 'High'][n.impact] + ' impact</span>');
    h += '<div class="cx-tags">' + tags.join('') + '</div>';
    // 1. what happened
    h += '<h4>What it means</h4><p>' + (n.sigs.length ? n.sigs.map(function (s) { return s.what; }).join(' ') : 'No clear directional signal in the wording. Treat it as background unless related coverage or the next data release confirms a theme.') +
      (n.mixed ? ' <b>Mixed wording:</b> the headline contains both hawkish and dovish language, so the net read is unclear — check the article.' : '') + '</p>';
    // 2. transmission
    var why = n.topics.slice(0, 2).map(function (x) { return TOPIC[x].ctx; }).concat(n.regions.slice(0, 1).map(function (r) { return REGION[r].ctx; }));
    if (why.length) h += '<h4>Why it matters</h4><p>' + why.join(' ') + '</p>';
    // 3. asset by asset
    var assets = Object.keys(n.lean).sort(function (a, b) { return Math.abs(n.lean[b]) - Math.abs(n.lean[a]); });
    if (assets.length) {
      h += '<h4>Usual market reaction</h4><ul class="cx-rx">' + assets.map(function (a) {
        var v = n.lean[a], reasons = [];
        n.parts.forEach(function (p) { if (p.a === a && p.why && Math.sign(p.v) === Math.sign(v) && reasons.indexOf(p.why) < 0) reasons.push(p.why); });
        var strength = Math.abs(v) >= 1 ? 'strong' : Math.abs(v) >= 0.6 ? 'moderate' : 'mild';
        return '<li><span class="ln ' + (v > 0 ? 'up' : 'dn') + '">' + ANAME[a] + (v > 0 ? ' ↑' : ' ↓') + '</span><span><b>' + strength + '</b> · ' + esc(reasons.join(' ')) + '</span></li>';
      }).join('') + '</ul>';
    }
    // 4. surprise
    h += '<h4>Surprise check</h4><p>' + (n.surprise === 'yes' ? '<b>Looks like a surprise</b> versus expectations. Unexpected outcomes move prices more and for longer than expected ones; the first move often extends if follow-up data agrees.' :
      n.surprise === 'priced' ? '<b>Largely expected.</b> When an outcome is already priced, the reaction comes from the details (guidance, revisions, vote split) rather than the headline itself.' :
      'The headline does not say how it compares with expectations. Check the forecast in the calendar or the article before assuming a surprise.') + '</p>';
    var figs = figures(n.title);
    if (figs.length) h += '<h4>Figures in the headline</h4><p>' + figs.join(' ') + '</p>';
    // 5. next scheduled confirmation
    var nx = nextEvents(n.regions, n.topics, 3);
    h += '<h4>What to watch next</h4>' + (nx.length ? '<ul class="cx-ev">' + nx.map(evLine).join('') + '</ul>' : '<p>No related release scheduled in this week\'s calendar.</p>');
    // 6. corroboration
    var rel = related(n, 4);
    h += '<h4>Related coverage · ' + (rel.length ? rel.length + ' other headline' + (rel.length > 1 ? 's' : '') : 'none yet') + '</h4>' +
      (rel.length ? '<ul class="cx-rel">' + rel.map(function (o) { return '<li>' + (o.url ? '<a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(o.title) + '</a>' : esc(o.title)) + ' <em>' + esc(o.src || '') + ' · ' + ago(o.t) + '</em></li>'; }).join('') + '</ul>' :
        '<p>Only one outlet so far — single-source headlines are more often revised or reversed.</p>');
    h += '<p class="t-fine">Read from the headline only, using standard market mechanisms; actual moves depend on positioning and what was already priced. Not investment advice.' + (n.url ? ' <a href="' + esc(n.url) + '" target="_blank" rel="noopener">Read the full article ↗</a>' : '') + '</p>';
    return h;
  }

  // ===================== WIRE =====================
  var fTopic = '', fRegion = '', fHi = false, fSig = false, fQ = '';
  var watch = store.get('watch', ['tariff', 'Powell']);
  function matchesWatch(n) { var t = n.title.toLowerCase(); return watch.some(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); }
  var visible = [];
  function renderWire() {
    visible = news.filter(function (n) {
      return (!fTopic || n.topics.indexOf(fTopic) >= 0) && (!fRegion || n.regions.indexOf(fRegion) >= 0) && (!fHi || n.impact === 3) && (!fSig || n.sigs.length) && (!fQ || n.title.toLowerCase().indexOf(fQ) >= 0);
    });
    var box = $('[data-wire]');
    if (!visible.length) { box.innerHTML = '<li class="t-empty">No headline matches these filters.</li>'; $('[data-more]').hidden = true; return; }
    box.innerHTML = visible.slice(0, shown).map(function (n, i) {
      var leans = Object.keys(n.lean).sort(function (a, b) { return Math.abs(n.lean[b]) - Math.abs(n.lean[a]); }).slice(0, 4).map(function (a) {
        var v = n.lean[a]; return '<span class="ln ' + (v > 0 ? 'up' : 'dn') + '">' + ANAME[a] + (v > 0 ? ' ↑' : ' ↓') + '</span>';
      }).join('');
      var tp = n.topics.slice(0, 2).map(function (id) { return '<span class="tp">' + TOPIC[id].name + '</span>'; }).join('');
      return '<li class="w-it imp' + n.impact + (matchesWatch(n) ? ' watched' : '') + '" data-i="' + i + '">' +
        '<div class="w-top"><span class="w-imp" title="' + ['', 'Low', 'Medium', 'High'][n.impact] + ' impact"></span>' +
        (n.url ? '<a class="w-t" href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.title) + '</a>' : '<span class="w-t">' + esc(n.title) + '</span>') + '</div>' +
        '<div class="w-meta"><span class="mono">' + ago(n.t) + '</span><span>' + esc(n.src || '') + '</span>' + (n.regions[0] ? '<span class="mono rg">' + n.regions[0] + '</span>' : '') + tp + (n.sample ? '<span class="tp">example</span>' : '') + '</div>' +
        '<div class="w-leans">' + leans + '<button class="w-why" type="button" data-why>Context &amp; why</button></div>' +
        '<div class="w-exp" hidden></div></li>';
    }).join('');
    $('[data-more]').hidden = visible.length <= shown;
  }
  $('[data-wire]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-why]'); if (!b) return;
    var li = b.closest('li'), p = li.querySelector('.w-exp');
    if (p.hidden) p.innerHTML = newsContext(visible[+li.getAttribute('data-i')]);
    p.hidden = !p.hidden; b.classList.toggle('on', !p.hidden);
  });
  $('[data-more]').addEventListener('click', function () { shown += 40; renderWire(); });
  $('[data-topics]').innerHTML = '<button class="chip on" data-tp="">All</button>' + TOPICS.map(function (t) { return '<button class="chip" data-tp="' + t.id + '">' + t.name + '</button>'; }).join('');
  $('[data-topics]').addEventListener('click', function (e) { var b = e.target.closest('[data-tp]'); if (!b) return; fTopic = b.getAttribute('data-tp'); $$('[data-tp]').forEach(function (x) { x.classList.toggle('on', x === b); }); renderWire(); });
  $('[data-region]').innerHTML += REGIONS.map(function (r) { return '<option value="' + r.id + '">' + r.name + '</option>'; }).join('');
  $('[data-region]').addEventListener('change', function (e) { fRegion = e.target.value; renderWire(); });
  $('[data-hionly]').addEventListener('change', function (e) { fHi = e.target.checked; renderWire(); });
  $('[data-sigonly]').addEventListener('change', function (e) { fSig = e.target.checked; renderWire(); });
  $('[data-q]').addEventListener('input', function (e) { fQ = e.target.value.trim().toLowerCase(); renderWire(); });

  // keyword watch
  function renderWatch() {
    $('[data-watch-count]').textContent = watch.length ? '(' + watch.length + ')' : '';
    $('[data-watch-list]').innerHTML = watch.map(function (w, i) { return '<button class="chip on" data-wdel="' + i + '" title="Remove">' + esc(w) + ' ×</button>'; }).join('') || '<span class="t-fine">No words yet.</span>';
  }
  $('[data-watch-open]').addEventListener('click', function () { var w = $('[data-watch]'); w.hidden = !w.hidden; if (!w.hidden) askNotify(); });
  function addWatch() { var v = $('[data-watch-in]').value.trim(); if (!v) return; watch.push(v); store.set('watch', watch); $('[data-watch-in]').value = ''; renderWatch(); renderWire(); }
  $('[data-watch-add]').addEventListener('click', addWatch);
  $('[data-watch-in]').addEventListener('keydown', function (e) { if (e.key === 'Enter') addWatch(); });
  $('[data-watch-list]').addEventListener('click', function (e) { var b = e.target.closest('[data-wdel]'); if (!b) return; watch.splice(+b.getAttribute('data-wdel'), 1); store.set('watch', watch); renderWatch(); renderWire(); });
  function askNotify() { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
  function notify(title, body) {
    toast(title + ' — ' + body);
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body: body, icon: '/assets/favicon.svg' }); } catch (e) {} }
  }
  function notifyWatch(fresh) { fresh.filter(matchesWatch).slice(0, 3).forEach(function (n) { notify('Keyword match', n.title); }); }

  // ===================== CALENDAR =====================
  // [pattern, name, what it measures, beat / miss reaction, desk note, related topic]
  var GUIDE = [
    [/non-farm|nfp|employment change|payroll/i, 'Jobs report', 'Net jobs added in the month, with revisions to the two prior months.', 'Beat: currency up, short-term yields up, gold and rate-sensitive stocks softer. Miss: rate cuts priced in sooner, currency down.', 'Watch revisions and average hourly earnings alongside the headline; a big beat with negative revisions often fades.', 'jobs'],
    [/unemployment|jobless|claimant/i, 'Unemployment', 'The share of the labour force looking for work, or new claims for benefits.', 'Higher than forecast: dovish, currency down, gold up. Lower: hawkish.', 'A rise of several tenths over a few months is a classic recession signal; weekly claims are noisy — use the 4-week average.', 'jobs'],
    [/cpi|consumer price|hicp/i, 'Consumer inflation', 'How fast prices paid by households are rising; core excludes food and energy.', 'Hotter than forecast: currency up, yields up, gold and tech down. Cooler: the reverse.', 'Core month-on-month is what moves rate pricing; services and shelter are the stickiest parts.', 'infl'],
    [/ppi|producer price/i, 'Producer prices', 'Prices charged by producers — an early hint of consumer inflation.', 'Hot: modest hawkish tilt. Cool: modest dovish tilt.', 'Second-tier on its own; matters when components feed directly into the central bank\'s preferred gauge.', 'infl'],
    [/pce/i, 'PCE inflation', 'The inflation measure the US Federal Reserve targets.', 'Above forecast supports the dollar and weighs on gold; below forecast the reverse.', 'Usually anticipated from CPI and PPI; surprises are smaller but feed directly into Fed projections.', 'infl'],
    [/gdp/i, 'GDP', 'The total output of the economy and its growth rate.', 'Strong: currency and stocks supported. Contraction: recession worries, yields down.', 'Lagging and revised; final demand and inventories tell you more than the headline.', 'growth'],
    [/pmi|ism/i, 'Business survey (PMI)', 'Purchasing managers\' survey; above 50 means activity is expanding.', 'A surprise around the 50 line moves the currency and stocks; prices-paid moves inflation expectations.', 'Leading indicator; new orders and prices-paid sub-indices are the ones to read.', 'growth'],
    [/retail sales/i, 'Retail sales', 'Monthly spending in shops and online.', 'Strong: currency up, consumer stocks up. Weak: growth worries.', 'The control group (ex autos, fuel, building materials) feeds GDP estimates.', 'growth'],
    [/rate|monetary policy|minimum bid|cash rate|federal funds/i, 'Rate decision', 'The central bank sets its main policy rate.', 'Hawkish surprise or guidance: currency up, yields up. Dovish: the reverse.', 'Decisions are usually priced; the reaction comes from the statement, vote split, projections and press conference versus market pricing.', 'cb'],
    [/fomc|minutes|statement|press conference|monetary policy report/i, 'Central bank communication', 'Minutes, statements or press conferences explaining policy.', 'Can shift expected rate paths, moving the currency, bonds and gold.', 'Look for changes in the balance of risks and data-dependency language.', 'cb'],
    [/speaks|testifies|speech|remarks/i, 'Speech', 'A policymaker speaks in public.', 'Hawkish remarks lift the currency; dovish remarks weigh on it.', 'Weight by seniority and voting status; the chair or governor moves markets, others rarely do.', 'cb'],
    [/crude|oil|natural gas|opec/i, 'Energy data', 'Weekly oil or gas stock levels, or producer meetings.', 'Bigger stock draws or supply cuts lift prices; builds weigh on them.', 'Compare with consensus; refinery runs and exports explain surprises.', 'energy'],
    [/confidence|sentiment/i, 'Confidence survey', 'How optimistic consumers or businesses feel.', 'Small moves unless the surprise is large.', 'Soft data; inflation-expectations components can move rate pricing.', 'growth'],
    [/trade balance|current account|exports|imports/i, 'Trade balance', 'Exports minus imports.', 'Usually a minor mover, except for export-driven economies.', 'Low impact unless a large surprise; China and Japan prints matter most.', 'growth'],
    [/housing|home sales|building permits|starts/i, 'Housing', 'Activity in the housing market.', 'Minor mover; shows how rates are hitting households.', 'Rate-sensitive sector; second-tier for currencies.', 'growth'],
    [/industrial|manufacturing|factory|durable/i, 'Industry', 'Factory output and orders.', 'Small moves in the currency on large surprises.', 'Core capital-goods orders are the most useful part.', 'growth']
  ];
  var CCY_ASSETS = { USD: 'the dollar, US yields, gold and US stock indices', EUR: 'EUR/USD and German Bund yields', GBP: 'sterling and gilts', JPY: 'the yen (USD/JPY) and Japanese government bonds', CAD: 'the Canadian dollar and oil-linked assets', AUD: 'the Australian dollar and commodities', NZD: 'the New Zealand dollar', CHF: 'the Swiss franc', CNY: 'Chinese assets, commodities and the Australian dollar', All: 'markets broadly' };
  var CCY_REGION = { USD: 'US', EUR: 'EU', GBP: 'UK', JPY: 'JP', CNY: 'CN', CAD: 'CA', AUD: 'AU' };
  function num(s) { if (!s) return null; var m = /([+-]?\d+(?:\.\d+)?)\s*([kmbt%]?)/i.exec(s); if (!m) return null; var v = parseFloat(m[1]), u = m[2].toUpperCase(); return v * (u === 'K' ? 1e3 : u === 'M' ? 1e6 : u === 'B' ? 1e9 : u === 'T' ? 1e12 : 1); }
  function calContext(e) {
    var g = GUIDE.filter(function (x) { return x[0].test(e.title); })[0] || [null, 'Release', 'A scheduled economic release.', 'A result far from the forecast tends to move ' + (CCY_ASSETS[e.country] || 'the related currency') + '.', 'Trade the surprise versus consensus; liquidity thins around the release.', ''];
    var h = '<div class="cx-tags"><span class="cx-tag sig">' + g[1] + '</span><span class="cx-tag">' + esc(e.country) + '</span><span class="cx-tag imp' + (e.impact === 'High' ? 3 : e.impact === 'Medium' ? 2 : 1) + '">' + esc(e.impact) + ' impact</span></div>';
    h += '<h4>What it measures</h4><p>' + g[2] + '</p>';
    h += '<h4>Why it matters</h4><p>' + g[4] + ' Mainly moves ' + (CCY_ASSETS[e.country] || 'its currency') + '.' + (g[5] && TOPIC[g[5]] ? ' ' + TOPIC[g[5]].ctx : '') + '</p>';
    var f = num(e.forecast), p = num(e.previous);
    if (e.forecast || e.previous) {
      var exp = 'Forecast <b>' + esc(e.forecast || '–') + '</b>, previous <b>' + esc(e.previous || '–') + '</b>.';
      if (f != null && p != null) exp += f > p ? ' Consensus expects an <b>increase</b> from last time.' : f < p ? ' Consensus expects a <b>decrease</b> from last time.' : ' Consensus expects <b>no change</b>.';
      h += '<h4>Expectations</h4><p>' + exp + ' The market reacts to the difference between the actual number and this forecast, not to the level itself.</p>';
    }
    h += '<h4>Beat or miss</h4><p>' + g[3] + '</p>';
    var reg = CCY_REGION[e.country], rel = news.filter(function (n) {
      return (reg ? n.regions.indexOf(reg) >= 0 : true) && (g[5] ? n.topics.indexOf(g[5]) >= 0 : false);
    }).slice(0, 3);
    h += '<h4>Headlines on the same theme</h4>' + (rel.length ? '<ul class="cx-rel">' + rel.map(function (o) { return '<li>' + (o.url ? '<a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(o.title) + '</a>' : esc(o.title)) + ' <em>' + ago(o.t) + '</em></li>'; }).join('') + '</ul>' : '<p>None in the last 24 hours.</p>');
    h += '<p class="t-fine">' + (e.t > Date.now() ? 'Due ' + fmtIn(e.t - Date.now()) + '. ' : 'Already released — this calendar copy has no actual figure; check the related headlines. ') + 'Not investment advice.</p>';
    return h;
  }
  var cal = [], fImp = store.get('imp', ['High', 'Medium']), fCcy = store.get('ccy', []);
  function renderCal() {
    var imps = ['High', 'Medium', 'Low', 'Holiday'];
    $('[data-imp]').innerHTML = imps.map(function (i) { return '<button class="chip imp-' + i.toLowerCase() + (fImp.indexOf(i) >= 0 ? ' on' : '') + '" data-impf="' + i + '"><i></i>' + i + '</button>'; }).join('');
    var ccys = []; cal.forEach(function (e) { if (ccys.indexOf(e.country) < 0) ccys.push(e.country); });
    $('[data-ccy]').innerHTML = '<button class="chip' + (fCcy.length ? '' : ' on') + '" data-ccyf="">All</button>' + ccys.map(function (c) { return '<button class="chip' + (fCcy.indexOf(c) >= 0 ? ' on' : '') + '" data-ccyf="' + c + '">' + (c === 'All' ? 'Global' : c) + '</button>'; }).join('');
    var now = Date.now(), open = {};
    $$('.ce-x:not([hidden])').forEach(function (x) { open[x.getAttribute('data-k')] = 1; });
    var list = cal.filter(function (e) { return fImp.indexOf(e.impact) >= 0 && (!fCcy.length || fCcy.indexOf(e.country) >= 0); });
    if (!list.length) { $('[data-cal]').innerHTML = '<p class="t-empty">Nothing matches these filters this week.</p>'; return; }
    var html = '', day = '', firstNext = true;
    list.forEach(function (e) {
      var d = new Date(e.t), dk = d.toDateString(), k = e.t + e.title;
      if (dk !== day) { day = dk; html += '<p class="cal-day">' + d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) + '</p>'; }
      var past = e.t < now - 60000, isNext = !past && firstNext; if (isNext) firstNext = false;
      html += '<div class="ce' + (past ? ' past' : '') + (isNext ? ' next' : '') + '"><button class="ce-row' + (open[k] ? ' on' : '') + '" type="button" data-k="' + esc(k) + '">' +
        '<span class="ce-time mono">' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) + '</span>' +
        '<span class="ce-imp imp-' + e.impact.toLowerCase() + '"></span><span class="ce-c mono">' + esc(e.country) + '</span>' +
        '<span class="ce-t">' + esc(e.title) + (isNext ? '<em>' + fmtIn(e.t - now) + '</em>' : '') + '</span>' +
        '<span class="ce-f mono" title="Forecast / previous">' + (e.forecast ? esc(e.forecast) : '–') + '<small>' + (e.previous ? esc(e.previous) : '') + '</small></span></button>' +
        '<div class="ce-x" data-k="' + esc(k) + '"' + (open[k] ? '>' + calContext(e) : ' hidden>') + '</div></div>';
    });
    $('[data-cal]').innerHTML = '<div class="cal-hd mono"><span>Time</span><span></span><span>Ccy</span><span>Release</span><span>Fcst / prev</span></div>' + html;
  }
  $('[data-cal]').addEventListener('click', function (e) {
    var b = e.target.closest('.ce-row'); if (!b) return;
    var x = b.nextElementSibling, ev = cal.filter(function (c) { return c.t + c.title === b.getAttribute('data-k'); })[0];
    if (x.hidden && ev) x.innerHTML = calContext(ev);
    x.hidden = !x.hidden; b.classList.toggle('on', !x.hidden);
  });
  $('[data-imp]').addEventListener('click', function (e) { var b = e.target.closest('[data-impf]'); if (!b) return; var v = b.getAttribute('data-impf'); var k = fImp.indexOf(v); if (k >= 0) fImp.splice(k, 1); else fImp.push(v); store.set('imp', fImp); renderCal(); });
  $('[data-ccy]').addEventListener('click', function (e) { var b = e.target.closest('[data-ccyf]'); if (!b) return; var v = b.getAttribute('data-ccyf'); if (!v) fCcy = []; else { var k = fCcy.indexOf(v); if (k >= 0) fCcy.splice(k, 1); else fCcy.push(v); } store.set('ccy', fCcy); renderCal(); });
  var alertsOn = store.get('calAlert', false), timers = [];
  $('[data-cal-alert]').checked = alertsOn;
  $('[data-cal-alert]').addEventListener('change', function (e) { alertsOn = e.target.checked; store.set('calAlert', alertsOn); if (alertsOn) askNotify(); scheduleAlerts(); toast(alertsOn ? 'Alerts on while this page is open' : 'Alerts off'); });
  function scheduleAlerts() {
    timers.forEach(clearTimeout); timers = [];
    if (!alertsOn) return;
    cal.filter(function (e) { return e.impact === 'High'; }).forEach(function (e) {
      var wait = e.t - 10 * 60000 - Date.now();
      if (wait > 0 && wait < 2147483000) timers.push(setTimeout(function () { notify('In 10 minutes: ' + e.country, e.title + (e.forecast ? ' (forecast ' + e.forecast + ')' : '')); }, wait));
    });
  }
  function loadCal() {
    return loadCalendar().then(function (res) {
      cal = res.events;
      var first = cal[0] ? new Date(cal[0].t) : null, stale = cal.length && cal[cal.length - 1].t < Date.now();
      $('[data-cal-src]').textContent = 'week of ' + (first ? first.toLocaleDateString([], { day: 'numeric', month: 'short' }) : '?');
      setSt('cal', stale ? 'bad' : 'ok', stale ? 'Calendar: out of date (week of ' + first.toLocaleDateString() + ') — rebuild to refresh' : 'Calendar: ' + cal.length + ' releases this week');
      renderCal(); scheduleAlerts(); renderBrief();
    }).catch(function () { setSt('cal', 'bad', 'Calendar: unavailable'); $('[data-cal]').innerHTML = '<p class="t-empty">The calendar could not be loaded.</p>'; });
  }

  // ===================== BRIEF =====================
  function renderBrief() {
    if (!news.length) return;
    var parts = [], hi = news.filter(function (n) { return n.impact === 3; }).length;
    parts.push('Last 24h: <b>' + news.length + ' headlines</b>, ' + hi + ' high impact' + (news[0] && news[0].sample ? ' (examples while GDELT reconnects)' : '') + '.');
    var tc = {}; news.forEach(function (n) { n.topics.forEach(function (x) { if (x !== 'mkts') tc[x] = (tc[x] || 0) + 1; }); });
    var top = Object.keys(tc).sort(function (a, b) { return tc[b] - tc[a]; }).slice(0, 3);
    if (top.length) parts.push('Main themes: ' + top.map(function (x) { return TOPIC[x].name + ' (' + tc[x] + ')'; }).join(', ') + '.');
    var sc = {}; news.forEach(function (n) { n.sigs.forEach(function (s) { sc[s.label] = (sc[s.label] || 0) + 1; }); });
    var ts = Object.keys(sc).sort(function (a, b) { return sc[b] - sc[a]; }).slice(0, 2);
    if (ts.length) parts.push('Dominant tone: ' + ts.map(function (s) { return s.toLowerCase() + ' (' + sc[s] + ')'; }).join(', ') + '.');
    var nx = cal.filter(function (e) { return e.impact === 'High' && e.t > Date.now(); })[0];
    if (nx) parts.push('Next high-impact release: <b>' + esc(nx.country) + ' ' + esc(nx.title) + '</b> ' + fmtIn(nx.t - Date.now()) + '.');
    $('[data-brief]').innerHTML = parts.join(' ');
  }

  // ===================== UI glue =====================
  function setSt(k, state, txt) { var el = $('[data-st="' + k + '"]'); if (!el) return; el.className = 'st-' + state; el.innerHTML = '<i></i>' + esc(txt); }
  function setView(v) {
    if (['all', 'news', 'calendar'].indexOf(v) < 0) v = 'all';
    root.setAttribute('data-view', v);
    $$('.t-tabs [data-view]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === v); });
    if (history.replaceState) history.replaceState(null, '', v === 'all' ? location.pathname : '#' + v);
  }
  $$('.t-tabs [data-view]').forEach(function (b) { b.addEventListener('click', function () { setView(b.getAttribute('data-view')); }); });
  window.addEventListener('hashchange', function () { setView(location.hash.slice(1)); });
  $$('[data-refresh]').forEach(function (b) { b.addEventListener('click', function () { loadNews(true); toast('Refreshing headlines…'); }); });

  setView(location.hash.slice(1));
  renderWatch();
  loadCal().then(function () { return loadNews(false); });
  setInterval(function () { loadNews(true); }, 5 * 60000);
  setInterval(function () { if (cal.length) renderCal(); renderBrief(); }, 60000);
})();
