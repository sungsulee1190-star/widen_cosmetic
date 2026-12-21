import importlib.util
import json
from pathlib import Path
import unittest
import shutil
import subprocess
import sys
import tempfile

spec=importlib.util.spec_from_file_location("replay",Path(__file__).resolve().parents[1]/"scripts/market-replay.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
reports=json.loads((m.ROOT/"rankings.json").read_text())


class MarketTests(unittest.TestCase):
    def test_calendar_and_sources(self):
        plan=json.loads((m.ROOT/"results.json").read_text())
        self.assertEqual([w["end"] for w in plan["replay"]],["2026-10-04","2026-10-11","2026-10-18","2026-10-25"])
        for w,month in zip(plan["replay"],["2026-08"]*3+["2026-09"]):
            for row in w["strategies"]["최근 상위"]:
                self.assertIn(month,row["reason"])
                self.assertLessEqual(row["published"],w["end"])
        self.assertEqual(plan["replay"][-1]["nextEnd"],"2026-11-01")

    def test_new_year_without_seasonal_report(self):
        week=m.run(reports,{},"2027-01-03","2027-01")
        self.assertEqual(week["strategies"]["전년 시즌"],[])
        self.assertTrue(week["strategies"]["최근 상위"])

    def test_ranking_capture(self):
        for html, expected in [('<a class="thmb" href="/item/test/123">',["123"]), ('<a href="/g/123">',[])]:
            with tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                (root/"data/market").mkdir(parents=True)
                (root/"scripts").mkdir()
                script=shutil.copy(Path(m.__file__).with_name("qoo10-observe.py"),root/"scripts")
                page=root/"ranking.html"
                page.write_text(html)
                result=subprocess.run([sys.executable,script,"--file",page],capture_output=True)
                record=json.loads(next((root/"data/market/observations").glob("*.json")).read_text())
                self.assertEqual(record["products"],expected)
                self.assertEqual(result.returncode,0 if expected else 1)
                if not expected:
                    self.assertEqual(record["error"],"NoRankingLinks")

    def test_market_reentry(self):
        a,b=[next(r for r in reports if r["month"]==month) for month in ("2025-10","2026-10")]
        def ids(report,c):return {x["id"] for x in report["rows"] if x["category"]==c}
        self.assertEqual([len(ids(a,c)&ids(b,c)) for c in m.CORE],[0,3,2])

    def test_spike_and_missing_outcome(self):
        end="2026-10-04"
        obs={}
        for i,value in enumerate([20,10,10,10,10]):
            d=m.shift(end,-7*i)
            obs["term","search",d]=dict(value=value,available=d,market="JP",product="42",keyword="term",category="립",source="https://example.org")
        first=m.run(reports,obs,end,"2026-10")
        self.assertEqual(len(first["strategies"]["검색 급증"]),1)
        self.assertEqual(first["scores"]["검색 급증"],[{}])
        obs["term","search",end]["available"]="2026-10-05"
        self.assertEqual(m.run(reports,obs,end,"2026-10")["strategies"]["검색 급증"],[])
        obs["term","search","2026-10-11"]=dict(value=15,market="JP",source="https://example.org")
        scored=m.run(reports,obs,end,"2026-10",first["strategies"])
        self.assertTrue(scored["scores"]["검색 급증"][0]["search"]["hit"])

if __name__=="__main__":unittest.main()
