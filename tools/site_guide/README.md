# Site guide

A "how to use this site" tour (30, 60 or 90 seconds) and an always-current site map, behind a small **Site guide** button on every page and a **Learn how to use our platform** line inside the site's AI assistant. If a visitor seems lost (clicks that do nothing, going back and forth between pages, opening menus without choosing), a small offer to play the tour appears once per visit.

- The site map and the tour pictures are drawn in the browser from the menu on the page, so they change when the menu changes.
- Tour steps whose place is gone from the menu are skipped in the browser, never shown wrong.
- No dependencies, cookies or network calls. No inline code or styles (works with `script-src 'self'; style-src 'self'`).

## Files

| File | What it is |
|---|---|
| `engine.js` | The shared engine. Do not edit per site. |
| `site-guide.css` | Styles. Colours come from each site's settings. |
| `<site>.json` | One site's settings: name, who it is for, colours, which menu to read, and the tour steps. |
| `<site>-menu.json` | The menu outline the tour text was last reviewed against. |
| `gen.py` | Builds the site's `site-guide*.js` from `engine.js` and `<site>.json`. |
| `check_site_guide.py` | The drift check: fails when a tour step points at a menu entry that is gone, when the menu changed since the last review, or when a page lacks the guide. |
| `add_site_guide.py` | Adds the script tag to every built page (idempotent). |

## Tour steps

Each step is `{"k": place, "at": 30|60|90, "t": title, "d": one line}`. `at` is the shortest tour the step is in. Places:
`intro`, `menu`, `group:<menu heading>`, `item:<menu label>`, `href:<link in the menu>`, `search`, `lang`, `trail`, `footer`, `assistant`, `guide`.

## When the menu changes

1. The check fails and lists what was added and removed.
2. Read the tour text in `<site>.json` against the new menu and fix any step that no longer fits.
3. Rebuild the script with `gen.py`, then run the check again with `--accept` to save the reviewed outline.
