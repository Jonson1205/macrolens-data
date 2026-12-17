# macrolens-data

Copies of the FRED series used by MacroLens, refreshed every 30 minutes by GitHub Actions.
The MacroLens Worker reads these files only when FRED refuses its own requests.

- `s/<SERIES>_<units>_<freq>.json`: `[[date, value], ...]`, oldest first, from 2014. freq `d` = FRED's native frequency.
- `releases.json`: upcoming release dates for CPI, NFP, GDP and PCE.
- `meta.json`: time of the last data change (UTC).

Data: Federal Reserve Bank of St. Louis, FRED®.
