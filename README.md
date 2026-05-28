# Baker Hughes Rig Count — Hybrid RSS

[![Build Baker Hughes RSS](https://github.com/ctab9/bakerhughes-rigcount-rss/actions/workflows/build.yml/badge.svg)](https://github.com/ctab9/bakerhughes-rigcount-rss/actions/workflows/build.yml)

A generated RSS feed for the [Baker Hughes Rig Count](https://rigcount.bakerhughes.com/). Each item is a release: the **title carries the topline numbers** (from the official feed) and the **latest North America and International items link directly to the downloadable data files** (`.xlsx`/`.xlsb`) as both `<link>` and `<enclosure>`.

## Feed URL

```
https://ctab9.github.io/bakerhughes-rigcount-rss/bakerhughes-rigcount.rss.xml
```

Paste that into any RSS reader (Feedly, Inoreader, Thunderbird, etc.).

## How it works

- `bakerhughes-rss-generate.js` — Node script (no dependencies). Reads the official feed `https://rigcount.bakerhughes.com/rss.xml` for the topline titles + release timing, scrapes `/na-rig-count` and `/intl-rig-count` for the current data-file links, and writes `bakerhughes-rigcount.rss.xml`.
- `.github/workflows/build.yml` — runs the script every 6 hours (and on push / manual dispatch), then publishes the feed via GitHub Pages.

Run locally with `node bakerhughes-rss-generate.js`.

## Notes

- Only the **current** NA and International files are separately downloadable on the source site, so only those two items get a file enclosure; older items keep their news-release link.
- GitHub disables scheduled workflows after 60 days of repo inactivity — push any commit (or run the workflow manually) to re-arm.
- Not affiliated with Baker Hughes. All data © Baker Hughes.
