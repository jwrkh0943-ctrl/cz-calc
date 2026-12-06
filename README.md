# Paušál Lab — cz-calc

Czech calculator: **paušální daň vs. výdajové paušály** (2026 and 2027).

Live: https://jwrkh0943-ctrl.github.io/cz-calc/

- `index.html` — page with the calculator (cs-CZ, browser-only, no data sent)
- `calc.js` — calculation engine, exposes `window.CZCalc` (`compute`, `bandFor`, `YEARS`)
- `privacy.html`, `robots.txt`, `sitemap.xml`, `ads.txt`
- `qa/model.py` — independent Decimal reference model, `qa/compare.py` — cross-check (1 428 cases)

Figures checked 2026-12-06 against Finanční správa (paušální daň 2025–2027), ČSSZ
(minimum contributions), and acts 586/1992 Sb. and 589/1992 Sb.
