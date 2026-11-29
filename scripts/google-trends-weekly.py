"""Convert one Japanese daily Google Trends export to normalized Monday–Sunday observations."""
import argparse
import csv
import sys
from datetime import date, timedelta
from statistics import mean
from urllib.parse import urlencode

ap = argparse.ArgumentParser()
ap.add_argument("file")
ap.add_argument("--keyword", required=True)
ap.add_argument("--product", default="")
ap.add_argument("--category", required=True)
args = ap.parse_args()
days = {}
with open(args.file, encoding="utf-8-sig") as f:
    rows = csv.reader(f)
    for row in rows:
        if len(row) != 2:
            continue
        try:
            day = date.fromisoformat(row[0])
        except ValueError:
            continue
        if row[1].isdigit() and 0 <= int(row[1]) <= 100:
            days[day] = int(row[1])
if not days:
    sys.exit("Expected one keyword, Japan, daily Google Trends CSV (date,index).")
source = "https://trends.google.com/trends/explore?" + urlencode(dict(geo="JP",q=args.keyword,date=f"{min(days)} {max(days)}"))
writer = csv.writer(sys.stdout)
writer.writerow("series metric end market keyword product category value available source".split())
for end in sorted(days):
    week = [days.get(end-timedelta(days=i)) for i in range(7)]
    if end.weekday() == 6 and None not in week:
        writer.writerow([args.keyword,"search",end,"JP",args.keyword,args.product,args.category,round(mean(week),3),end,source])
