/* Tidewire news wire: free GDELT headlines, each with a detailed context panel (calendar data feeds 'what to watch next').
   Everything runs in the browser; nothing is sent anywhere except the public data requests. */
(function () {
  var root = $('#term');
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('ls-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('ls-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; var h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago'; }
  // Whole-word keyword match: 'oil' must not match 'soil', 'tops' must not match 'stops', 'euro' must not match 'Europe'.
  // Plural and common verb endings are allowed (jobs, tariffs, escalation). A keyword with a trailing space ends a word.
  function kwMatch(t, k) {
    var core = k.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var tail = /\s$/.test(k) ? '(?![a-z])' : '(?:s|es|ed|d|ing|ion|ions|ies|ation)?(?![a-z])';
    return new RegExp('(?:^|[^a-z])' + core + tail).test(t);
  }
  function has(t, list) { for (var i = 0; i < list.length; i++) if (kwMatch(t, list[i])) return true; return false; }

  // ===================== CLASSIFICATION RULES =====================
  var TOPICS = [
    { id: 'cb', name: 'Central banks', kw: ['federal reserve', 'the fed', 'fed ', "fed's", 'fomc', 'powell', 'ecb', 'lagarde', 'bank of england', 'boe', 'bank of japan', 'boj', 'ueda', 'pboc', 'rba', 'snb', 'bank of canada', 'rate cut', 'rate hike', 'interest rate', 'monetary policy', 'central bank', 'basis point', 'policymaker'],
      ctx: 'Central banks set short-term policy rates. Markets price the expected path through futures and two-year yields, so the surprise is usually the change in expected future policy rather than the decision itself. Guidance on the next few meetings often matters more.' },
    { id: 'infl', name: 'Inflation', kw: ['inflation', 'cpi', 'consumer price', 'pce', 'ppi', 'producer price', 'price pressure', 'deflation', 'core prices', 'cost of living'],
      ctx: 'Inflation shapes the expected rate path. Core measures (excluding food and energy) and monthly changes tend to move expectations most, and services inflation is often the stickiest part. Small core surprises can shift rate expectations, but the size of the reaction depends on what was already priced in.' },
    { id: 'jobs', name: 'Jobs', kw: ['payroll', 'nfp', 'jobless', 'unemployment', 'jobs report', 'labor market', 'labour market', 'hiring', 'layoff', 'wages', 'employment', 'job cuts', 'job growth'],
      ctx: 'Labour data feeds growth and inflation expectations. A tight labour market can keep wage pressure and rates higher, while rising unemployment is often read as a reason rate cuts could come sooner. Revisions to earlier months can matter as much as the headline.' },
    { id: 'growth', name: 'Growth', kw: ['gdp', 'recession', 'pmi', 'retail sales', 'manufacturing', 'economic growth', 'slowdown', 'consumer confidence', 'industrial production', 'housing', 'economy'],
      ctx: 'Activity data shapes expectations for growth and earnings. PMIs are timely, and a reading above or below 50 signals expansion or contraction. GDP comes with a lag and is often revised, so a sustained trend usually matters more than a single quarter.' },
    { id: 'energy', name: 'Energy', kw: ['opec', 'oil', 'crude', 'brent', 'wti', 'natural gas', 'lng', 'gasoline', 'energy price', 'refiner'],
      ctx: 'Energy prices feed into headline inflation over the following months and shift income between exporters and importers. Exporters such as Canada, Norway and the Gulf states tend to benefit from higher prices, while importers such as much of Europe, Japan and India tend to lose. Physical supply changes usually matter more than statements of intent.' },
    { id: 'geo', name: 'Trade & geopolitics', kw: ['tariff', 'trade war', 'sanction', ' war', 'missile', 'attack', 'conflict', 'ceasefire', 'election', 'geopolitic', 'strait', 'military', 'invasion', 'trade deal', 'export control', 'shutdown'],
      ctx: 'Geopolitical and trade shocks often work through risk appetite (safe-haven flows into gold, the yen, the Swiss franc and government bonds), supply chains (costs and margins) and commodity supply. Moves on headlines often fade unless supply is actually disrupted or policy changes.' },
    { id: 'crypto', name: 'Crypto', kw: ['bitcoin', 'crypto', 'ethereum', 'stablecoin', 'btc'],
      ctx: 'Crypto is often treated as a high-beta risk asset, sensitive to global liquidity, fund flows (such as ETFs) and regulation. Its link to technology stocks has varied over time.' },
    { id: 'mkts', name: 'Markets', kw: ['stocks', 'wall street', 's&p', 'nasdaq', 'dow ', 'treasury', 'bond yield', 'yields', 'dollar', 'gold', 'yen', 'euro', 'sterling', 'equities'],
      ctx: 'This headline mostly describes price action rather than a new driver. Look for the underlying cause (data, central bank, geopolitics) in related coverage before drawing conclusions from the move.' }
  ];
  var TOPIC = {}; TOPICS.forEach(function (t) { TOPIC[t.id] = t; });
  var REGIONS = [
    { id: 'US', name: 'United States', ccy: 'USD', kw: ['fed', 'federal reserve', 'powell', 'u.s.', ' us ', 'american', 'wall street', 'treasury', 'dollar', 'washington', 'white house', 'trump', 'fomc', 'nfp', 'payroll', 'america'],
      ctx: 'The Federal Reserve sets US policy. The dollar is widely used for global funding and trade, so US developments often move dollar pairs, gold and global equities.' },
    { id: 'EU', name: 'Eurozone', ccy: 'EUR', kw: ['ecb', 'eurozone', 'euro zone', 'euro area', 'germany', 'german', 'france', 'french', 'italy', 'lagarde', 'european', 'brussels', ' eu '],
      ctx: 'The ECB sets policy for the euro area. Euro-area news tends to move EUR/USD and German government bond yields first, and Italian spreads when financial stress rises.' },
    { id: 'UK', name: 'United Kingdom', ccy: 'GBP', kw: ['bank of england', 'boe', 'britain', 'british', ' uk ', 'u.k.', 'sterling', 'pound', 'london', 'reeves'],
      ctx: 'The Bank of England sets UK rates. Sterling and gilts react to policy and fiscal news, and gilts can move sharply on fiscal surprises.' },
    { id: 'JP', name: 'Japan', ccy: 'JPY', kw: ['japan', 'boj', 'bank of japan', 'yen', 'tokyo', 'ueda', 'nikkei'],
      ctx: 'The Bank of Japan has kept policy rates low relative to other major central banks. The yen is often used as a funding and safe-haven currency, so BoJ policy changes can trigger unwinds of carry trades.' },
    { id: 'CN', name: 'China', ccy: 'CNY', kw: ['china', 'chinese', 'beijing', 'yuan', 'pboc', 'xi '],
      ctx: 'Demand in China is a major driver of commodities such as oil, copper and iron ore, and of the Australian dollar. Stimulus announcements often matter more to markets than any single data release.' },
    { id: 'CA', name: 'Canada', ccy: 'CAD', kw: ['canada', 'canadian', 'bank of canada', 'loonie', 'ottawa'],
      ctx: 'The Bank of Canada sets rates. The Canadian dollar also tends to track oil prices and is sensitive to US trade policy.' },
    { id: 'AU', name: 'Australia', ccy: 'AUD', kw: ['australia', 'australian', 'rba', 'aussie'],
      ctx: 'The RBA sets rates. The Australian dollar is often used as a proxy for China demand and global risk appetite.' },
    { id: 'ME', name: 'Middle East', ccy: '', kw: ['opec', 'saudi', 'iran', 'iranian', 'israel', 'israeli', 'gulf', 'hormuz', 'gaza', 'yemen', 'houthi', 'qatar', 'uae'],
      ctx: 'A key oil-producing region and shipping hub (Strait of Hormuz, Red Sea routes). Developments here often move Brent crude, shipping costs and safe-haven flows.' },
    { id: 'RU', name: 'Russia / Ukraine', ccy: '', kw: ['russia', 'russian', 'ukrain', 'ukraine', 'ukrainian', 'kremlin', 'moscow', 'kyiv', 'putin'],
      ctx: 'Mainly relevant through energy (gas supplies to Europe), grain markets and sanctions. European assets are typically the most exposed.' }
  ];
  var REGION = {}; REGIONS.forEach(function (r) { REGION[r.id] = r; });
  var ANAME = { SP500: 'US stocks', NASDAQ: 'Nasdaq', GOLD: 'Gold', OIL: 'Oil', NATGAS: 'Nat gas', EURUSD: 'EUR/USD', USDJPY: 'USD/JPY', USDCAD: 'USD/CAD', BTC: 'Bitcoin', YIELDS: 'Bond yields' };
  // when a region's currency strengthens, these pairs move this way
  var CCY_UP = { US: { EURUSD: -1, USDJPY: 1, USDCAD: 1 }, EU: { EURUSD: 1 }, JP: { USDJPY: -1 }, CA: { USDCAD: -1 } };

  // Weights are rough directional guides for learning how markets are usually read; they are not estimates or forecasts.
  var SIGNALS = [
    { id: 'hawk', label: 'Hawkish', kw: ['rate hike', 'raises rates', 'raise rates', 'hike rates', 'hawkish', 'higher for longer', 'tightening', 'fewer cuts', 'no rush to cut', 'pushes back', 'sticky inflation', 'hotter-than-expected', 'hotter than expected', 'inflation rises', 'inflation rose', 'inflation accelerat', 'inflation jumps', 'inflation climbs', 'above expectations', 'rate rise'],
      ccy: 1, fx: { YIELDS: 0.8, SP500: -0.6, NASDAQ: -0.9, GOLD: -0.7, BTC: -0.5 },
      what: 'The headline suggests interest rates may stay higher for longer, or rise, compared with what markets expected.',
      why: { YIELDS: 'Expected policy rates may move up, which tends to lift short-term yields, two-year yields most directly.', CCY: 'Higher expected rates can attract capital into the currency.', GOLD: 'Higher real yields raise the opportunity cost of holding gold, which pays no interest.', SP500: 'A higher discount rate can lower the present value of future earnings.', NASDAQ: 'Long-duration growth stocks are usually the most sensitive to discount rates.', BTC: 'Tighter liquidity can weigh on speculative assets.' } },
    { id: 'dove', label: 'Dovish', kw: ['rate cut', 'cuts rates', 'cut rates', 'dovish', 'policy easing', 'monetary easing', 'lower rates', 'inflation cools', 'inflation cooled', 'cooler-than-expected', 'cooler than expected', 'softer inflation', 'inflation eases', 'inflation eased', 'inflation slows', 'inflation falls', 'inflation fell', 'disinflation', 'below expectations', 'rate reduction', 'more cuts'],
      ccy: -1, fx: { YIELDS: -0.8, SP500: 0.6, NASDAQ: 0.9, GOLD: 0.7, BTC: 0.5 },
      what: 'The headline suggests lower interest rates ahead, or cooling inflation that makes cuts more likely.',
      why: { YIELDS: 'Expected policy rates may move down, which tends to pull short-term yields lower.', CCY: 'Lower expected rates can reduce the yield appeal of the currency.', GOLD: 'Lower real yields make gold cheaper to hold.', SP500: 'A lower discount rate can support valuations.', NASDAQ: 'Rate-sensitive growth stocks often benefit most.', BTC: 'Easier liquidity can support speculative assets.' } },
    { id: 'strong', label: 'Strong data', kw: ['beats', 'beat expectations', 'better-than-expected', 'better than expected', 'stronger-than-expected', 'stronger than expected', 'surges', 'surged', 'jumps', 'robust', 'strong jobs', 'solid growth', 'expands', 'expanded', 'rebound', 'accelerates', 'upbeat', 'resilient', 'tops'],
      needTopic: ['jobs', 'growth', 'infl'], ccy: 0.7, fx: { YIELDS: 0.4, SP500: 0.4, NASDAQ: 0.3, GOLD: -0.3, OIL: 0.3 },
      what: 'The economy may be doing better than forecast.',
      why: { YIELDS: 'Growth and rate expectations may move up.', CCY: 'Stronger growth can support the currency and push rate cuts further out.', SP500: 'Better growth can support earnings.', NASDAQ: 'Earnings support, partly offset by higher yields.', GOLD: 'Fewer expected cuts can keep real yields firm.', OIL: 'Stronger activity can imply firmer demand.' } },
    { id: 'weak', label: 'Weak data', kw: ['misses', 'missed expectations', 'worse-than-expected', 'worse than expected', 'weaker-than-expected', 'weaker than expected', 'contraction', 'contracts', 'shrinks', 'shrank', 'slumps', 'slump', 'recession', 'layoff', 'job cuts', 'slowdown', 'weak demand', 'downturn', 'stalls', 'plunge'],
      ccy: -0.7, fx: { YIELDS: -0.5, SP500: -0.6, NASDAQ: -0.6, GOLD: 0.6, OIL: -0.4, BTC: -0.3 },
      what: 'The economy may be doing worse than forecast, or a slowdown may be spreading.',
      why: { YIELDS: 'Rate-cut expectations may pull yields lower.', CCY: 'Cuts may get priced in sooner, reducing the yield appeal of the currency.', SP500: 'Earnings and growth outlooks may be downgraded.', NASDAQ: 'Risk appetite may fade.', GOLD: 'Lower yields and safe-haven demand can support gold.', OIL: 'Weaker demand outlook.', BTC: 'Risk appetite may fade.' } },
    { id: 'supcut', label: 'Supply squeeze', kw: ['output cut', 'production cut', 'supply cut', 'extends cuts', 'extend cuts', 'supply disruption', 'pipeline attack', 'refinery outage', 'oil sanctions', 'hormuz', 'cuts output', 'inventories fall', 'stockpiles fall', 'draw in'],
      needTopic: ['energy', 'geo'], ccy: 0, fx: { OIL: 1, NATGAS: 0.4, USDCAD: -0.5, SP500: -0.2 },
      what: 'Less oil or gas may reach the market.',
      why: { OIL: 'Fewer barrels available can push prices up.', NATGAS: 'The energy complex often moves together on supply risk.', USDCAD: 'The Canadian dollar often tracks oil, so USD/CAD tends to fall as oil rises.', SP500: 'Higher input costs can revive inflation worries.' } },
    { id: 'supup', label: 'More supply', kw: ['raise output', 'boost output', 'output hike', 'increase output', 'oversupply', 'glut', 'inventories rise', 'stockpiles rise', 'build in', 'surplus'],
      needTopic: ['energy'], ccy: 0, fx: { OIL: -1, NATGAS: -0.3, USDCAD: 0.4 },
      what: 'More oil or gas may reach the market.',
      why: { OIL: 'Extra supply can cap prices.', NATGAS: 'Gas prices may soften in sympathy.', USDCAD: 'Weaker oil can weigh on the Canadian dollar.' } },
    { id: 'riskoff', label: 'Risk-off', kw: [' war', 'missile', 'attack', 'escalat', 'conflict', 'invasion', 'tension', 'crisis', 'default', 'bank failure', 'sell-off', 'selloff', 'turmoil', 'airstrike', 'strikes on', 'threat'],
      ccy: 0, fx: { GOLD: 0.8, YIELDS: -0.4, SP500: -0.6, NASDAQ: -0.6, USDJPY: -0.5, BTC: -0.4, OIL: 0.3 },
      what: 'Rising geopolitical tension or financial stress.',
      why: { GOLD: 'Gold is often bought as a safe haven.', YIELDS: 'Money often flows into government bonds in a flight to safety.', SP500: 'Investors often cut risk exposure.', NASDAQ: 'High-valuation stocks are often sold first.', USDJPY: 'The yen is a safe-haven currency, so USD/JPY tends to fall in stress.', BTC: 'Trades as a high-beta risk asset.', OIL: 'A risk premium can appear if supply routes are involved.' } },
    { id: 'riskon', label: 'Risk-on', kw: ['ceasefire', 'peace deal', 'trade deal', 'truce', 'de-escalat', 'rally', 'record high', 'stimulus', 'all-time high', 'agreement reached'],
      ccy: 0, fx: { SP500: 0.7, NASDAQ: 0.7, GOLD: -0.4, USDJPY: 0.4, BTC: 0.5, YIELDS: 0.3 },
      what: 'Easing tension or supportive policy may lift risk appetite.',
      why: { SP500: 'Investors may add risk.', NASDAQ: 'High-beta stocks often lead rallies.', GOLD: 'Safe-haven demand may unwind.', USDJPY: 'Haven demand for the yen may ease.', BTC: 'Risk appetite may return.', YIELDS: 'Money may leave safe government bonds.' } },
    { id: 'tariff', label: 'Trade friction', kw: ['tariff', 'trade war', 'export control', 'import dut', 'trade barrier', 'retaliat'],
      ccy: 0, fx: { SP500: -0.5, NASDAQ: -0.6, GOLD: 0.5, USDCAD: 0.3 },
      what: 'New or threatened barriers to trade.',
      why: { SP500: 'Higher import costs can squeeze margins and growth.', NASDAQ: 'Tech supply chains and export controls are exposed.', GOLD: 'Gold is sometimes bought as a hedge against policy uncertainty.', USDCAD: 'Trade-exposed currencies such as the Canadian dollar may weaken.' } },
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
  var lastSource = '';
  function loadNews(force) {
    setSt('news', 'wait', 'News: updating');
    return fetchNews(force ? 0 : 4).then(function (res) {
      lastSource = res.source || 'GDELT news index';
      var fresh = Date.now() - res.t < 6 * 60000;
      useNews(res.items, res.t, true);
      if (!fresh) { setSt('news', 'warn', 'News: showing copy from ' + ago(res.t) + ' (sources busy, retrying)'); retryNews(); }
    }).catch(function () {
      retryNews();
      useNews(SAMPLE.map(function (s) { return { title: s[0], src: s[1], url: '', t: Date.now() - s[2] * 60000, sample: true }; }), Date.now(), false);
    });
  }  function useNews(items, at, live) {
    if (live) retries = 0;
    var before = {}; news.forEach(function (n) { before[n.title] = 1; });
    news = items.map(function (i) { return analyse(Object.assign({}, i)); });
    setSt('news', live ? 'ok' : 'warn', live ? 'News: ' + news.length + ' headlines from ' + (lastSource || 'GDELT') + ' · ' + ago(at) : 'News: sources unreachable — showing examples, retrying');
    if (Object.keys(before).length) notifyWatch(news.filter(function (n) { return !before[n.title]; }));
    renderWire(); renderBrief();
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
    // 0. one-line takeaway for a reader who wants the outcome first
    h += '<p class="d-take"><b>Takeaway:</b> ' + (n.sigs.length
      ? n.sigs.map(function (s) { return s.label.toLowerCase(); }).join(' and ') + ' signal' + (n.sigs.length > 1 ? 's' : '') +
        (n.topics.length ? ' on ' + n.topics.map(function (x) { return TOPIC[x].name.toLowerCase(); }).join(', ') : '') +
        '. One headline is weak evidence: confirm it against related coverage and the next release before acting on it.'
      : 'no clear directional signal, so treat it as background news until related coverage or a release confirms a theme.') + '</p>';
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
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body: body, icon: (window.BASE || '/') + 'assets/favicon.svg' }); } catch (e) {} }
  }
  function notifyWatch(fresh) { fresh.filter(matchesWatch).slice(0, 3).forEach(function (n) { notify('Keyword match', n.title); }); }

  // ===================== CALENDAR DATA (used for "what to watch next") =====================
  var cal = [];
  function loadCal() {
    return loadCalendar().then(function (res) {
      cal = res.events;
      var stale = cal.length && cal[cal.length - 1].t < Date.now();
      setSt('cal', stale ? 'warn' : 'ok', stale ? 'Calendar: saved copy is out of date' : 'Calendar: ' + cal.length + ' releases this week (for "what to watch next")');
      renderBrief();
    }).catch(function () { setSt('cal', 'bad', 'Calendar: unavailable'); });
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
  setInterval(renderBrief, 60000);
})();
