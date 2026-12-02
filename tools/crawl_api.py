"""Crawl the public Rick and Morty API (rickandmortyapi.com) into data/*.json.
Idempotent: re-running overwrites the snapshot with the same content."""
import json, time, urllib.request, urllib.error, pathlib
BASE = "https://rickandmortyapi.com/api"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data"

def get(url, tries=8):
    req = urllib.request.Request(url, headers={"User-Agent": "portal-run-prototype"})
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == tries - 1: raise
            time.sleep(2 ** i)  # back off on rate limit

def crawl(resource):
    url, items = f"{BASE}/{resource}", []
    while url:
        page = get(url); items += page["results"]; url = page["info"]["next"]
        time.sleep(0.6)
    return items

OUT.mkdir(exist_ok=True)
for res in ("episode", "character", "location"):
    data = crawl(res)
    (OUT / f"{res}s.json").write_text(json.dumps(data, indent=1, ensure_ascii=False))
    print(res, len(data))
