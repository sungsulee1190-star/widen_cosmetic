"""Capture a dated public ranking response; incomplete or blocked pages become missing observations."""
import argparse
import json
import re
from datetime import datetime
from html import unescape
from pathlib import Path
from urllib.request import urlopen
from zoneinfo import ZoneInfo

ap=argparse.ArgumentParser()
ap.add_argument("--file",help="Saved rendered ranking HTML for the same official URL")
args=ap.parse_args()
url="https://www.qoo10.jp/gmkt.inc/Bestsellers/?g=2"
now=datetime.now(ZoneInfo("Asia/Tokyo"))
record=dict(source=url,observedAt=now.isoformat(timespec="seconds"),products=[],keywords=[])
try:
    html=Path(args.file).read_text() if args.file else urlopen(url,timeout=20).read().decode()
    for href in re.findall(r'<a\s+class="thmb"\s+href=["\']([^"\']+)',html,re.I):
        match=re.search(r'/(?:g/(\d+)|item/[^?#]*?/(\d+))(?:[?#]|$)',unescape(href),re.I)
        if match:
            ident=match[1] or match[2]
            if ident not in record["products"]: record["products"].append(ident)
    area=re.search(r'トレンドキーワード(.{0,6000}?)</ul>',html,re.S)
    if area:
        record["keywords"]=[unescape(t.strip()) for t in re.findall(r'<a\b[^>]*>\s*([^<>]{1,80})\s*</a>',area[1]) if t.strip()]
    record["status"]="observed" if record["products"] else "missing"
    if not record["products"]: record["error"]="NoRankingLinks"
except (OSError,UnicodeError) as err:
    record.update(status="missing",error=type(err).__name__)
out=Path(__file__).resolve().parents[1]/"data/market/observations"
out.mkdir(exist_ok=True)
path=out/(now.strftime("%Y%m%d-%H%M%S")+".json")
with path.open("x") as f: json.dump(record,f,ensure_ascii=False,indent=2);f.write("\n")
print(path.name,record["status"])
if record["status"]=="missing": raise SystemExit(record["error"])
