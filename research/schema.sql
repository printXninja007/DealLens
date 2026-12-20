CREATE TABLE IF NOT EXISTS disclosures (
    trade_date TEXT NOT NULL,
    exchange TEXT NOT NULL CHECK(exchange IN ('NSE','BSE')),
    kind TEXT NOT NULL CHECK(kind IN ('Bulk','Block')),
    symbol TEXT NOT NULL,
    security TEXT NOT NULL,
    client TEXT NOT NULL,
    side TEXT NOT NULL CHECK(side IN ('Buy','Sell')),
    qty INTEGER NOT NULL CHECK(qty > 0),
    price REAL NOT NULL CHECK(price > 0),
    occurrence INTEGER NOT NULL,
    source_file TEXT NOT NULL,
    PRIMARY KEY(trade_date,exchange,kind,symbol,client,side,qty,price,occurrence)
);
CREATE INDEX IF NOT EXISTS client_symbol ON disclosures(client,symbol,trade_date);
CREATE VIEW IF NOT EXISTS daily AS
SELECT trade_date, symbol, client, exchange,
       SUM(CASE WHEN side='Buy' THEN qty ELSE -qty END) AS net_shares,
       SUM(CASE WHEN side='Buy' THEN qty*price ELSE 0 END)/1e7 AS buy_cr,
       SUM(CASE WHEN side='Sell' THEN qty*price ELSE 0 END)/1e7 AS sell_cr
FROM disclosures GROUP BY trade_date, symbol, client, exchange;
CREATE VIEW IF NOT EXISTS repeated_buyers AS
SELECT symbol, client, exchange, COUNT(*) AS active_days,
       SUM(net_shares>0) AS net_buy_days, MAX(trade_date) AS last_active,
       SUM(net_shares) AS net_shares, ROUND(SUM(buy_cr-sell_cr),4) AS net_value_cr
FROM daily GROUP BY symbol,client,exchange
HAVING SUM(net_shares>0)>=2 AND SUM(net_shares)>0;
