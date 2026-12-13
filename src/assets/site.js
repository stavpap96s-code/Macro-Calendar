/* Shared helpers: element lookup, toasts, the calendar loader and the next-release bar. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  window.$ = $; window.$$ = $$;

  window.toast = function (msg) {
    var box = $('[data-toaster]'); if (!box) return;
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; box.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; }, 2600);
    setTimeout(function () { t.remove(); }, 3000);
  };

  // The weekly calendar feed can't be read by browsers directly, so a copy saved at build time is used.
  window.loadCalendar = function () {
    if (window._calP) return window._calP;
    window._calP = fetch((window.BASE || '/') + 'assets/calendar-week.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
      .then(function (d) {
        d.forEach(function (e) { e.t = new Date(e.date).getTime(); });
        d.sort(function (a, b) { return a.t - b.t; });
        return { events: d };
      });
    return window._calP;
  };
  // Shared headline loader (free GDELT index). Uses the copy saved in this browser when it is fresh enough,
  // so both pages share one request; GDELT allows about one request every five seconds per computer.
  var NEWS_Q = '(inflation OR "interest rates" OR "central bank" OR "federal reserve" OR ECB OR "Bank of Japan" OR "Bank of England" OR OPEC OR payrolls OR unemployment OR GDP OR recession OR tariffs OR "oil prices" OR "treasury yields" OR bitcoin) sourcelang:english';
  window.NEWS_URL = 'https://api.gdeltproject.org/api/v2/doc/doc?query=' + encodeURIComponent(NEWS_Q) + '&mode=artlist&maxrecords=150&timespan=24h&sort=datedesc&format=json';
  window.savedNews = function () { try { return JSON.parse(localStorage.getItem('ls-news')); } catch (e) { return null; } };
  // Backup when GDELT is busy: public RSS feeds read through the free rss2json service (no key needed).
  var FEEDS = [
    ['https://www.cnbc.com/id/20910258/device/rss/rss.html', 'cnbc.com'],
    ['https://www.federalreserve.gov/feeds/press_all.xml', 'federalreserve.gov'],
    ['https://www.ecb.europa.eu/rss/press.html', 'ecb.europa.eu'],
    ['https://www.bankofengland.co.uk/rss/news', 'bankofengland.co.uk'],
    ['https://www.bls.gov/feed/bls_latest.rss', 'bls.gov'],
    ['https://www.fxstreet.com/rss/news', 'fxstreet.com']
  ];
  // Only absolute web links are kept; anything else (javascript:, data:, relative paths) becomes '' and is shown as plain text.
  function safeUrl(u) {
    try { var p = new URL(String(u || '')); return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : ''; } catch (e) { return ''; }
  }
  // Plain text from a feed summary: tags and entities removed, cut at a word boundary.
  function plainText(raw, max) {
    var t = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t;
  }
  function withTimeout(ms) { var c = window.AbortController ? new AbortController() : null; if (c) setTimeout(function () { c.abort(); }, ms); return c ? { signal: c.signal } : {}; }
  function fetchBackup() {
    var cutoff = Date.now() - 5 * 24 * 3600000; // official feeds publish less often, especially at weekends
    return Promise.all(FEEDS.map(function (f) {
      return fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(f[0]), withTimeout(12000))
        .then(function (r) { return r.ok ? r.json() : { items: [] }; })
        .then(function (d) {
          return (d.items || []).map(function (it) {
            var t = Date.parse(String(it.pubDate || '').replace(' ', 'T') + 'Z');
            return { title: String(it.title || '').replace(/\s+/g, ' ').trim(), desc: plainText(it.description, 280), url: safeUrl(it.link), src: f[1], t: isNaN(t) ? Date.now() : t };
          }).filter(function (n) { return n.title.length >= 20 && n.t > cutoff; });
        }).catch(function () { return []; });
    })).then(function (lists) {
      var items = [].concat.apply([], lists).sort(function (a, b) { return b.t - a.t; });
      if (!items.length) throw new Error('backup empty');
      return items;
    });
  }
  window.fetchNews = function (maxAgeMin) {
    var cache = savedNews();
    if (cache && maxAgeMin !== 0 && Date.now() - cache.t < (maxAgeMin || 4) * 60000) return Promise.resolve(cache);
    function save(items, source) {
      var res = { t: Date.now(), items: items, source: source };
      try { localStorage.setItem('ls-news', JSON.stringify(res)); } catch (e) {}
      return res;
    }
    var pausedUntil = +(localStorage.getItem('tw-gdelt-pause') || 0);
    var gdelt = Date.now() < pausedUntil ? Promise.reject(new Error('paused')) :
      fetch(NEWS_URL, withTimeout(12000)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function (e) { try { localStorage.setItem('tw-gdelt-pause', String(Date.now() + 30 * 60000)); } catch (x) {} throw e; });
    return gdelt.then(function (d) {
      var seen = {}, items = [];
      (d.articles || []).forEach(function (a) {
        var title = (a.title || '').replace(/\s+/g, ' ').replace(/ ([,.:;!?])/g, '$1').replace(/ - [^-]+$/, '').trim();
        if (title.length < 25) return;
        var key = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60); if (seen[key]) return; seen[key] = 1;
        var s = a.seendate || '';
        items.push({ title: title, url: safeUrl(a.url), src: a.domain, t: Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15)) });
      });
      if (!items.length) throw new Error('empty');
      return save(items, 'GDELT news index');
    }).catch(function () {
      return fetchBackup().then(function (items) { return save(items, 'backup feeds (CNBC, Fed, ECB, BoE, BLS, FXStreet)'); });
    }).catch(function (err) { if (cache) return cache; throw err; });
  };

  window.fmtIn = function (ms) {
    var m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d >= 1) return 'in ' + d + 'd ' + (h % 24) + 'h';
    return 'in ' + h + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  };

  // offline support and "install as app"
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register((window.BASE || '/') + 'sw.js').catch(function () {}); });
  }
  window.addEventListener('offline', function () { toast('You are offline — showing the saved calendar and headlines'); });

  var dl = $('[data-date]');
  if (dl) dl.textContent = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  var next = null;
  function tick() { if (next) $$('[data-countdown]').forEach(function (el) { el.textContent = fmtIn(next.t - Date.now()); }); }
  if ($('[data-next-event]')) {
    loadCalendar().then(function (res) {
      next = res.events.filter(function (e) { return e.impact === 'High' && e.t > Date.now(); })[0];
      if (next) {
        $('[data-next-event]').textContent = next.title + ' · ' + new Date(next.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
        $('[data-next-ccy]').textContent = next.country;
        tick();
      } else {
        $('[data-next-event]').textContent = 'None left in this week\'s calendar';
      }
    }).catch(function () { $('[data-next-event]').textContent = 'Calendar unavailable'; });
    setInterval(tick, 20000);
  }
})();
