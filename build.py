"""Builds the static site into dist/ from src/ (needs only Python 3, no packages)."""
import os, re, shutil, html, time
from icons import icon

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
DIST = os.path.join(ROOT, 'dist')
BRAND = 'Tidewire'
VERSION = str(int(time.time()))
# Where the site lives: "/" on its own domain, "/<repository>/" on GitHub Pages (set by the publish workflow).
BASE = '/' + os.environ.get('TIDEWIRE_BASE', '').strip('/') + '/'
BASE = BASE.replace('//', '/')

HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="Tidewire: a personal macro news wire and economic calendar, with the context behind every headline.">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#F5F2EA">
<script>window.BASE = "__BASE__";</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,500;6..72,700&display=swap">
<link rel="stylesheet" href="/assets/app.css">
</head>'''

HEADER = '''<header class="mast">
  <div class="mast-in">
    <div class="brand-box">
      <a class="brand" href="/">Tidewire</a>
      <span class="tagline">Macro calendar &amp; news</span>
    </div>
    <nav class="mast-nav" aria-label="Sections">
      <a href="/" class="nav-l" data-nav="calendar">Calendar</a>
      <a href="/wire/" class="nav-l" data-nav="wire">News wire</a>
    </nav>
  </div>
  <div class="nextbar" role="region" aria-label="Next high-impact release">
    <span class="nb-k">Next high-impact release</span>
    <span class="nb-ccy" data-next-ccy>—</span>
    <span class="nb-t" data-next-event>Loading the calendar…</span>
    <span class="nb-c" data-countdown></span>
  </div>
</header>'''

FOOTER = '''<footer class="foot">
  <p><b>Tidewire</b> · personal macro calendar and news wire, for personal and educational use. No account needed.</p>
  <p>Explanations describe typical market mechanisms. Information only, not investment advice.</p>
</footer>'''


def render(text):
    text = re.sub(r'\{\{HEAD:([^}]*)\}\}', lambda m: HEAD.format(title=html.escape(m.group(1))), text)
    text = text.replace('{{HEADER}}', HEADER.format(refresh=icon('refresh', 14)))
    text = text.replace('{{FOOTER}}', FOOTER)
    text = text.replace('{{TOASTER}}', '<div class="toaster" data-toaster></div>')
    text = re.sub(r'\{\{icon:([^}]+)\}\}', lambda m: icon(m.group(1).split(':')[0], int((m.group(1).split(':') + ['16'])[1] or 16)), text)
    text = re.sub(r'(/assets/[\w.-]+\.(?:js|css))"', r'\1?v=' + VERSION + '"', text)
    # site-relative links and files follow the site's base folder
    text = re.sub(r'(href|src)="/(?!/)', lambda m: m.group(1) + '="' + BASE, text)
    return text.replace('__BASE__', BASE)


def refresh_calendar():
    """Fetch this week's economic calendar (free public feed) into the saved copy; keep the old copy if offline."""
    import json, urllib.request
    dst = os.path.join(SRC, 'assets', 'calendar-week.json')
    try:
        req = urllib.request.Request('https://nfs.faireconomy.media/ff_calendar_thisweek.json', headers={'User-Agent': 'Mozilla/5.0'})
        data = urllib.request.urlopen(req, timeout=15).read()
        events = json.loads(data.decode('utf-8'))
        # only save a feed that really is a list of releases; otherwise keep the saved copy
        valid = isinstance(events, list) and len(events) > 0 and all(
            isinstance(e, dict) and all(k in e for k in ('date', 'title', 'country', 'impact')) for e in events)
        if valid:
            open(dst, 'wb').write(data)
            print('Calendar refreshed')
        else:
            print('Calendar not refreshed (unexpected format); using saved copy')
    except Exception as e:
        print('Calendar not refreshed (using saved copy):', e)


def main():
    refresh_calendar()
    for base, dirs, files in os.walk(DIST, topdown=False):  # empty dist/ file by file
        for f in files:
            os.remove(os.path.join(base, f))
        for d in dirs:
            try:
                os.rmdir(os.path.join(base, d))
            except OSError:
                pass
    os.makedirs(DIST, exist_ok=True)
    shutil.copytree(os.path.join(SRC, 'assets'), os.path.join(DIST, 'assets'), dirs_exist_ok=True)
    for name in os.listdir(os.path.join(SRC, 'root')):  # files served from the site root (offline support, app manifest)
        text = open(os.path.join(SRC, 'root', name), encoding='utf-8').read().replace('__VERSION__', VERSION).replace('__BASE__', BASE)
        open(os.path.join(DIST, name), 'w', encoding='utf-8').write(text)
    pages = [('index.html', 'index.html'), ('wire.html', 'wire/index.html'), ('404.html', '404.html')]
    for src, dst in pages:
        tpl = open(os.path.join(SRC, 'pages', src), encoding='utf-8').read()
        out = os.path.join(DIST, dst)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'w', encoding='utf-8').write(render(tpl))
    print('Built', len(pages), 'pages into dist/')


if __name__ == '__main__':
    main()
