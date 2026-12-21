"""Build dated Qoo10 selections. Uses only the Python standard library."""
import argparse
import csv
import json
import statistics
import math
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data/market"
VERSION = "2026-11-30.v1"
CORE = ("립", "아이", "치크")


def shift(day, days):
    return (date.fromisoformat(day) + timedelta(days=days)).isoformat()


def index_observations(path):
    result = {}
    if path:
        with open(path, encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                if row["metric"] not in ("search", "sales", "rank", "views"):
                    raise ValueError("Unknown weekly metric")
                if date.fromisoformat(row["end"]).weekday() != 6 or not row["source"].startswith("https://"):
                    raise ValueError("Every weekly observation needs a Sunday end and source URL")
                key = (row["series"], row["metric"], row["end"])
                if key in result:
                    raise ValueError(f"Duplicate observation: {key}")
                row["value"] = float(row["value"])
                if not math.isfinite(row["value"]) or row["value"] < 0 or (row["metric"] == "search" and row["value"] > 100):
                    raise ValueError("Invalid weekly value")
                date.fromisoformat(row["available"])
                result[key] = row
    return result


def run(reports, obs, end, target, frozen=None):
    known = [r for r in reports if r["published"] <= end]
    prior = str(int(target[:4])-1) + target[4:]
    seasonal = next((r for r in known if r["month"] == prior), None)
    latest = max(known, key=lambda r: r["month"])
    strategies = {}
    for label, report in [("전년 시즌", seasonal), ("최근 상위", latest)]:
        if not report:
            strategies[label] = []
            continue
        strategies[label] = [dict(next(r for r in report["rows"] if r["category"] == c and r["rank"] == 1),
                                  source=report["source"], reason=report["month"] + " 공식샵 판매수량 1위",
                                  published=report["published"]) for c in CORE]
    spikes = []
    emerging = []
    leading = []
    category_interest = []
    for (series, metric, day), row in obs.items():
        if metric != "search" or day != end or row["available"] > end :
            continue
        past = [obs.get((series, "search", shift(end, -7*i))) for i in range(1,5)]
        if not all(v and v["available"] <= end and v["market"] == row["market"] for v in past):
            if row["value"] > 0:
                emerging.append(dict(name=row["keyword"],market=row["market"],reason="직전 4주 자료 부족",source=row["source"]))
            continue
        base = statistics.median(v["value"] for v in past)
        gain = row["value"] - base
        if not row["product"]:
            category_interest.append(dict(name=row["keyword"],category=row["category"],market=row["market"],gain=gain,source=row["source"]))
        if base == 0 and row["value"] > 0:
            emerging.append(dict(name=row["keyword"],market=row["market"],reason="직전 중앙값 0",source=row["source"]))
        if row["market"] == "KR":
            if base > 0 and gain >= 10 and gain >= base * .5:
                japan=[v for (sid,met,d),v in obs.items() if met=="search" and d==shift(end,7) and v["market"]=="JP" and row["product"] and v["product"]==row["product"]]
                leading.append(dict(name=row["keyword"],source=row["source"],gain=gain,japan=[v["value"] for v in japan]))
            continue
        if row["market"] != "JP":
            continue
        if base > 0 and gain >= 10 and gain >= base * .5:
            spikes.append(dict(id=row["product"], name=row["keyword"], category=row["category"], series=series,
                               source=row["source"], published=row["available"], baseline=base, gain=gain,
                               reason=f"직전 4주 중앙값 {base:g} → {row['value']:g} · 사후 복원 가능 자료"))
    strategies["검색 급증"] = sorted(spikes, key=lambda v: (-v["gain"],v["series"]))[:3]
    if frozen:
        strategies = frozen
    scores = {}
    for label, picks in strategies.items():
        scores[label] = []
        for p in picks:
            result = {}
            for metric in ("sales", "rank", "search","views"):
                series = p.get("series") if metric == "search" else p["id"]
                a = obs.get((series,metric,end))
                b = obs.get((series,metric,shift(end,7)))
                if not a or not b or a["market"] != "JP" or b["market"] != "JP":
                    continue
                hit = b["value"] > a["value"]
                if metric == "rank":
                    hit = b["value"] < a["value"] or max(b["value"],a["value"]) <= 5
                if metric == "search":
                    hit = b["value"] > p["baseline"]
                result[metric] = dict(before=a["value"], after=b["value"],hit=hit,source=b["source"])
            scores[label].append(result)
    return dict(end=end,nextStart=shift(end,1),nextEnd=shift(end,7),version=VERSION,emerging=emerging,leading=leading,interest=category_interest,strategies=strategies,scores=scores)


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--observations",default=ROOT/"weekly.csv",help="Normalized weekly source CSV")
    ap.add_argument("--freeze",help="Save a completed weekly selection by Sunday date")
    args=ap.parse_args()
    reports=json.loads((ROOT/"rankings.json").read_text())
    obs=index_observations(args.observations)
    dates=["2026-10-04","2026-10-11","2026-10-18","2026-10-25"]
    replay=[run(reports,obs,d,"2026-10") for d in dates]
    live=[]
    cutoffs = {p.stem[len("selection-"):] for p in ROOT.glob("selection-????-??-??.json")}
    if args.freeze:
        if date.fromisoformat(args.freeze).weekday() != 6:
            raise ValueError("Selection cutoff must be Sunday")
        cutoffs.add(args.freeze)
    for d in sorted(cutoffs):
        path=ROOT/("selection-"+d+".json")
        picks=json.loads(path.read_text()) if path.exists() else None
        week=run(reports,obs,d,shift(d,1)[:7],picks)
        if args.freeze==d and picks is None:
            from datetime import datetime
            from zoneinfo import ZoneInfo
            if datetime.now(ZoneInfo("Asia/Tokyo")).date().isoformat() != shift(d,1):
                raise ValueError("Freeze on the Monday after the selection cutoff")
            with path.open("x") as f:
                json.dump(week["strategies"],f,ensure_ascii=False,indent=2)
                f.write("\n")
        if path.exists(): live.append(week)
    captures = sorted((ROOT/"observations").glob("*.json"))
    data=dict(version=VERSION,replay=replay,live=live,latestCapture=json.loads(captures[-1].read_text()) if captures else None)
    (ROOT/"results.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")

if __name__ == "__main__":
    main()
