# Tidewire

A personal macro dashboard with two pages: this week's **economic calendar** and a **macro news wire**, each explaining what a release or headline means and how markets usually react. No account, no sign-in, nothing to pay. For personal and educational use; not investment advice.

**Live site:** https://stavpap96s-code.github.io/Macro-Calendar/

## Turning on the free hosting (one time)

1. In this repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Open the **Actions** tab, choose **Refresh calendar and publish**, and press **Run workflow**.

After a minute or two the site appears at the address above.

## What happens on its own

- Every **Sunday at 22:00 UTC** (and again **Monday at 05:00 UTC** as a backup) GitHub rebuilds the site, downloading the new week's economic calendar, and publishes it.
- Every time you upload a change, the site is rebuilt and published too.
- Headlines are fetched live in your browser every few minutes (GDELT, with backup feeds from CNBC, the Federal Reserve, the ECB, the Bank of England, US labour statistics and FXStreet).

GitHub disables scheduled jobs in repositories with no activity for 60 days; it emails a warning first, and one click in the Actions tab turns it back on.

## Building it yourself

With Python 3 installed: `python build.py` writes the site into `dist/`.
