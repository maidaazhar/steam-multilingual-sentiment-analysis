# ============================================================
# Steam Review Collector - English, French & German
# Project: Made in France, Judged by the World
# Source: Steam Web API (official, free, no key needed)
# Endpoint: https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/
# Terms: https://steamcommunity.com/dev/apiterms
# ============================================================

import requests
import json
import time
import pandas as pd
from datetime import date

URL = "https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/"

# ---- Step 1: Games list (appid = number in the Steam store page URL) ----
# Verify every appid by opening: https://store.steampowered.com/app/<appid>/
games = {
    1903340: "Clair Obscur: Expedition 33",
    588650:  "Dead Cells",
    1182900: "A Plague Tale: Requiem",
    2231380: "Tom Clancy's Ghost Recon Breakpoint",
    466560:  "Northgard: Definitive Edition",
    1527950: "Wartales",
}

languages = ["english", "french", "german"]
CAP = 400          # maximum reviews per game per language
WAIT = 1.5         # seconds between requests (be polite)


# ---- Step 2: Function to call the API once ----
def call_api(appid, lang, cursor="*", review_type=0, per_page=100):
    payload = {
        "appid": appid,
        "languages": [lang],      # "english" or "french"
        "filter": 1,              # 1 = recent reviews
        "purchase_type": 1,       # 1 = all purchases
        "review_type": review_type,  # 0 = all, 1 = positive, 2 = negative
        "num_per_page": per_page, # max 100
        "cursor": cursor,
    }
    r = requests.get(URL, params={"input_json": json.dumps(payload)}, timeout=30)
    if r.status_code == 429:      # too many requests -> wait and retry
        print("Rate limited, waiting 60 seconds...")
        time.sleep(60)
        return call_api(appid, lang, cursor, review_type, per_page)
    r.raise_for_status()
    return r.json().get("response", {})


# ---- Step 3: Check how many reviews exist (feasibility log) ----
def check_counts():
    rows = []
    for appid, name in games.items():
        for lang in languages:
            res = call_api(appid, lang, per_page=1)
            total = res.get("total_matching")
            print(name, "|", lang, "|", total)
            rows.append({"appid": appid, "game": name, "language": lang,
                         "total_matching": total})
            time.sleep(WAIT)
    pd.DataFrame(rows).to_csv("review_counts.csv", index=False)


# ---- Step 4: Collect reviews with cursor pagination ----
def collect(appid, name, lang, review_type=0, cap=CAP):
    rows, cursor, seen = [], "*", set()
    while len(rows) < cap and cursor not in seen:
        seen.add(cursor)
        res = call_api(appid, lang, cursor, review_type)
        reviews = res.get("reviews", [])
        if not reviews:
            break
        for v in reviews:
            rows.append({
                "review_id":    v.get("recommendationid"),
                "appid":        appid,
                "game":         name,
                "lang_param":   lang,
                "language":     v.get("language"),
                "text":         v.get("review", ""),
                "voted_up":     v.get("voted_up"),
                "label":        "Positive" if v.get("voted_up") else "Negative",
                "created":      v.get("timestamp_created"),
                "votes_up":     v.get("votes_up"),
                "playtime_min": v.get("author", {}).get("playtime_at_review"),
                "early_access": v.get("written_during_early_access"),
                "source_url":   f"https://store.steampowered.com/app/{appid}/",
                "collected_on": str(date.today()),
            })
        cursor = res.get("cursor") or cursor
        print(f"{name} | {lang} | collected {len(rows)}")
        time.sleep(WAIT)
    return rows[:cap]


# ---- Step 5: Run everything and save raw data ----
if __name__ == "__main__":
    check_counts()                      # saves review_counts.csv

    all_rows = []
    for appid, name in games.items():
        for lang in languages:
            all_rows += collect(appid, name, lang)              # all reviews
            all_rows += collect(appid, name, lang, review_type=2, cap=150)  # extra negatives

    df = pd.DataFrame(all_rows)
    df = df.drop_duplicates(subset="review_id")     # negatives pass may repeat some
    df.to_csv("steam_raw.csv", index=False, encoding="utf-8")
    print("Saved steam_raw.csv with", len(df), "reviews")
    print(df.groupby(["lang_param", "label"]).size())
