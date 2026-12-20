# DealLens | Indian equity disclosures

A bulk and block deal tracker for comparing disclosed buying and selling by security, client, exchange and date. The dashboard runs in the browser. The optional pandas and SQLite pipeline builds a local research history from downloaded reports.

## Run the dashboard

Open **dist/index.html** in a browser. For consistent local storage, serve the folder from this project directory.

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8080 and try the built-in simulation.

1. Search BEL to see 17 simulated rows. Toggle a star and open Watchlist.
2. Click a disclosure for its rupee calculation and client history. Choose Count to see how often each side appears.
3. Open Alerts and set the minimum value, side, search term or watchlist scope. The default ₹150 Cr rule matches 12 demo rows. Alerts run inside the dashboard when data or rules change.
4. Return to Overview, clear any filters and export all rows for Excel. Export follows the current filter and sort across all pages.

All 191 demo rows are fictional, including client names and transactions. Security identifiers are illustrative. Use a clean database for real files.

## Load reports

Use [NSE bulk and block archives](https://www.nseindia.com/report-detail/display-bulk-and-block-deals) or the equity reports section of [BSE](https://www.bseindia.com/). Use data you have permission to process. There is no scraping, live feed, brokerage connection or automatic exchange login.

Choose Import CSV, then choose the exchange and deal type if the file omits them. Exchange and type in the report take precedence. Use one report at a time or import a combined file with both fields. Remove title lines and footers, convert spreadsheets to UTF-8 CSV, and rename unfamiliar columns to the following schema if needed. Exchange layouts vary. The tests use representative headers and synthetic records, not certified exchange feeds.

| Column | Accepted data |
|---|---|
| Date | YYYY-MM-DD, DD-MM-YYYY, DD-MMM-YYYY or DD/MM/YYYY |
| Exchange | NSE or BSE |
| Type | Bulk or Block |
| Symbol | Symbol or security code, kept as text |
| Security | Optional security name, can replace a missing symbol |
| Client | Disclosed client name |
| Side | Buy, Sell, B or S |
| Quantity | Positive whole shares |
| Price | Positive price in rupees per share |

Quote commas in fields. For reliable cross-listing analysis, reconcile company identifiers before import. Browser preferences and imported data stay in local storage on that browser and origin. Export backups before clearing browser data. The browser limits files to 5 MB and storage may fill sooner. The source selector switches between demo and imported data.

## Python research pipeline

Requires Python 3.10+ and pandas. Run from the repository root on macOS or Linux.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r research/requirements.txt
python research/pipeline.py research/demo.csv --out reports-demo --threshold 150
```

Example commands for reports downloaded to a local folder follow. Use a separate output folder for each dataset. The database accumulates history within each folder.

```bash
python research/pipeline.py input/nse_bulk.csv --exchange NSE --kind Bulk --out reports
python research/pipeline.py input/bse_block.csv --exchange BSE --kind Block --out reports
```

| Generated file | Purpose |
|---|---|
| deals.sqlite | Disclosures with source filenames and indexed SQL views |
| dashboard.csv | Combined file for Import CSV in the dashboard |
| daily.csv | Net disclosed shares and separate buy and sell values by day, client, venue and security |
| repeat_buyers.csv | Clients with positive net disclosed shares on two or more dates and positive net shares over the whole period, per venue and security |
| large_rows.csv | Rows at or above the chosen threshold in ₹ crore |

The CLI and dashboard use separate storage. Import dashboard.csv to update the browser. The SQL pipeline uppercases client names and preserves the reported exchange. Security codes and symbols remain separate unless you map them. The same-name rule cannot identify beneficial owners or unify aliases.

## Calculations and checks

Each record is one reported side. Value in ₹ crore equals shares × reported price / 10,000,000. Gross adds disclosed buys and sells, which can count both sides of a trade. Net subtracts disclosed sells from disclosed buys. These figures cannot establish market-wide flows, current ownership or investment intent. Totals use unrounded values, with display rounding. The chart spaces observed dates equally.

Re-imports match date, exchange, type, symbol, client, side, quantity and price. Repeated equal rows within a single report retain their occurrence count. Overlaps across reports keep the largest count for each key. A changed price creates a new key. For revisions, rebuild from corrected files in a fresh directory and replace browser data after backing up. The SQL batch rolls back if a file fails validation.

## Tests

```bash
node --test test_data.js
(cd research && python -m unittest -v)
```

The JS tests require Node 18+. The demo contains 97 buy and 94 sell rows. Both implementations should return ₹7,678.98 Cr of buys and ₹4,551.03 Cr of sells. Running the demo CLI twice adds zero rows on replay.

## GitHub portfolio

Keep the supplied demo and tests in version control. Keep private downloads and databases out of the repository. To publish a static dashboard from this project, serve the contents of dist at the site root. No build or API key is required. Review the source and validate a recent exchange report before presenting the project.
