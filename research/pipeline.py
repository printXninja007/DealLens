
"""Build a local SQLite disclosure history and export research tables."""
import argparse
import re
import warnings
import sqlite3
from pathlib import Path
from datetime import datetime
from decimal import Decimal
import pandas as pd

ROOT = Path(__file__).resolve().parent
COLUMNS = {
    "trade_date": "date dealdate tradedate transactiondate",
    "exchange": "exchange market",
    "kind": "type dealtype category",
    "symbol": "symbol scripcode securitycode securityid scripid ticker stockcode",
    "security": "security securityname scripname company companyname nameofsecurity nameofthesecurity",
    "client": "client clientname nameofclient investor investorname",
    "side": "side buysell buyorsell transactiontype bs buysellbs buyorsellbs buysellindicator",
    "qty": "quantity qty quantitytraded tradedquantity qtytraded noofshares shares quantityofshares",
    "price": "price tradeprice tradedprice pricepershare rate priceweightedavgprice tradepricewghtavgprice "
             "tradepriceweightedavgprice tradepriceweightedaverageprice weightedaverageprice dealprice "
             "priceweightedaverageprice pricewghtavgprice wavgprice",
}
KEY = ["trade_date", "exchange", "kind", "symbol", "client", "side", "qty", "price"]
HEADERS = {v: k for k, names in COLUMNS.items() for v in names.split()}


def date(raw):
    text = re.sub(r"[/.\s]+", "-", raw)
    for pattern in ("%Y-%m-%d", "%d-%m-%Y", "%d-%b-%Y", "%d-%B-%Y"):
        try:
            return datetime.strptime(text, pattern).date().isoformat()
        except ValueError:
            pass
    raise ValueError(f"Invalid date {raw!r}")


def number(raw, quantity=False):
    raw = raw.removeprefix("₹").strip()
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d+)?", raw):
        raise ValueError(f"Invalid number {raw!r}")
    n = Decimal(raw.replace(",", ""))
    if n <= 0 or n > 2**53-1 or (quantity and n != n.to_integral_value()):
        raise ValueError(f"Out of range or fractional quantity {raw!r}")
    return int(n) if quantity else float(n)


def normalize(path, exchange="", kind=""):
    with warnings.catch_warnings():
        warnings.simplefilter("error", pd.errors.ParserWarning)
        frame = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig", index_col=False)
    if frame.empty:
        raise ValueError("Empty CSV")
    result = pd.DataFrame(index=frame.index)
    for label in frame.columns:
        clean = re.sub("[^a-z0-9]", "", label.lower())
        col = HEADERS.get(clean) or HEADERS.get(re.sub("(inrs|rs|inr)$", "", clean))
        if col and col not in result:
            result[col] = frame[label].str.strip().str.replace(r"\s+", " ", regex=True)
    if "side" not in result and "kind" in result and result.kind.str.upper().isin(["B","S","BUY","SELL"]).all():
        result["side"] = result.pop("kind")
    for col, fallback in (("exchange", exchange), ("kind", kind)):
        result[col] = result[col].replace("", fallback) if col in result else fallback
    for col, other in (("symbol", "security"), ("security", "symbol")):
        if other in result:
            result[col] = result[col].where(result[col] != "", result[other]) if col in result else result[other]
    missing = set(COLUMNS) - set(result.columns)
    if missing:
        raise ValueError(f"Missing columns {sorted(missing)}")
    result["trade_date"] = result.trade_date.map(date)
    for col in ["symbol", "client", "exchange"]:
        result[col] = result[col].str.upper()
    result["side"] = result.side.str.upper().map({"B": "Buy", "S": "Sell", "BUY": "Buy", "SELL": "Sell"})
    result["kind"] = result.kind.str.lower().str.replace(r"\s*deals?$", "", regex=True).str.title()
    result["qty"] = result.qty.map(lambda v: number(v, True))
    result["price"] = result.price.map(number)
    bad = result.isna().any(axis=1) | result.eq("").any(axis=1)
    bad |= ~result.exchange.isin(["NSE", "BSE"]) | ~result.kind.isin(["Bulk", "Block"])
    if bad.any():
        raise ValueError(f"Invalid or missing field in record {bad[bad].index[0]+1}")
    result["occurrence"] = result.groupby(KEY).cumcount()
    result["source_file"] = Path(path).name
    return result[[*COLUMNS, "occurrence", "source_file"]]


def ingest(db, paths, exchange="", kind=""):
    db.executescript((ROOT / "schema.sql").read_text())
    before = db.total_changes
    with db:
        for path in paths:
            data = normalize(path, exchange, kind)
            db.executemany(
                "INSERT INTO disclosures VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
                data.itertuples(index=False, name=None),
            )
    return db.total_changes - before


def export(db, out, threshold):
    out.mkdir(parents=True, exist_ok=True)
    query = """SELECT trade_date AS Date, exchange AS Exchange, kind AS Type, symbol AS Symbol,
        security AS Security, client AS Client, side AS Side, qty AS Quantity, price AS Price
        FROM disclosures ORDER BY trade_date DESC, qty*price DESC"""
    reports = {
        "dashboard": pd.read_sql_query(query, db),
        "daily": pd.read_sql_query("SELECT * FROM daily ORDER BY trade_date DESC", db),
        "repeat_buyers": pd.read_sql_query("SELECT * FROM repeated_buyers ORDER BY net_buy_days DESC", db),
        "large_rows": pd.read_sql_query(
            "SELECT *,qty*price/1e7 AS value_cr FROM disclosures WHERE qty*price/1e7>=? ORDER BY value_cr DESC",
            db, params=(threshold,)),
    }
    for name, frame in reports.items():
        for col in frame.select_dtypes(include=["object", "string"]):
            frame[col] = frame[col].str.replace(r"^([=+@-])", r"'\1", regex=True)
        frame.to_csv(out / f"{name}.csv", index=False, encoding="utf-8-sig")
        print(f"{name}: {len(frame)} rows")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--exchange", choices=["NSE", "BSE"], default="")
    parser.add_argument("--kind", choices=["Bulk", "Block"], default="")
    parser.add_argument("--out", type=Path, default=Path("reports"))
    parser.add_argument("--threshold", type=float, default=150, help="Minimum disclosed value in crore")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(args.out / "deals.sqlite")
    try:
        added = ingest(db, args.files, args.exchange, args.kind)
        print(f"New disclosures: {added}")
        export(db, args.out, args.threshold)
    finally:
        db.close()


if __name__ == "__main__":
    main()

