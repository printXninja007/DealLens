import sqlite3
import tempfile
import unittest
from pathlib import Path
from pipeline import ROOT, ingest, normalize, export


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.csv"

    def test_demo_replay(self):
        self.assertEqual(ingest(self.db, [ROOT/"demo.csv"]), 191)
        self.assertEqual(ingest(self.db, [ROOT/"demo.csv"]), 0)
        count, buy, sell = self.db.execute(
            "SELECT COUNT(*), SUM(buy_cr), SUM(sell_cr) FROM daily").fetchone()
        self.assertEqual(count, 187)
        self.assertAlmostEqual(buy, 7678.9820446)
        self.assertAlmostEqual(sell, 4551.0335064)
        self.assertEqual(self.db.execute("SELECT count(*) FROM repeated_buyers").fetchone()[0], 11)
        export(self.db, self.path.parent, 150)
        self.assertEqual(len(normalize(self.path.parent/"dashboard.csv")), 191)

    def test_overlap(self):
        header = "Date,Symbol,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price\n"
        row = '01-Dec-2026,EX,"Company, Ltd",BUY,"1,00,000",100\n'
        self.path.write_text(header + row * 2)
        self.assertEqual(ingest(self.db,[self.path],"NSE","Bulk"),2)
        self.path.write_text(header + row)
        self.assertEqual(ingest(self.db,[self.path],"NSE","Bulk"),0)

    def test_security_code_and_direction(self):
        self.path.write_text("Deal Date,Security Code,Client Name,Deal Type,Quantity,Price\n"
                             "18/12/2026,000001,Fund,S,200,100.5\n")
        record = normalize(self.path, "BSE", "Block").iloc[0]
        self.assertEqual((record.symbol,record.side),("000001","Sell"))

    def test_rollback(self):
        self.path.write_text("Date,Exchange,Type,Symbol,Client,Side,Quantity,Price\n"
                             "31-02-2026,NSE,Bulk,EX,ABC,Buy,1,10\n")
        with self.assertRaises(ValueError):
            ingest(self.db, [ROOT/"demo.csv", self.path])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM disclosures").fetchone()[0], 0)
