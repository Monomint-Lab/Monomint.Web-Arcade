import json, urllib.parse
from datetime import date, timedelta
from pathlib import Path
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

SITE = "https://monomint-lab.github.io/"

def fetch_report(days: int = 7) -> dict:
    cred = Path.home() / ".config" / "monomint" / "ga4.json"
    if not cred.exists() or cred.stat().st_size == 0:
        return {"ok": False, "reason": "ga4.json 미설정"}
    creds = service_account.Credentials.from_service_account_file(str(cred), scopes=["https://www.googleapis.com/auth/webmasters.readonly"])
    sess = AuthorizedSession(creds)
    url = f"https://www.googleapis.com/webmasters/v3/sites/{urllib.parse.quote(SITE, safe='')}/searchAnalytics/query"
    body = {"startDate": (date.today() - timedelta(days=days)).isoformat(), "endDate": date.today().isoformat(), "dimensions": ["query"], "rowLimit": 10}
    resp = sess.post(url, json=body, timeout=20)
    if resp.status_code != 200:
        return {"ok": False, "code": resp.status_code, "reason": resp.text[:200]}
    rows = [{"query": r["keys"][0], "clicks": int(r["clicks"]), "impr": int(r["impressions"]), "pos": round(r["position"], 1)} for r in resp.json().get("rows", [])]
    return {"ok": True, "site": SITE, "days": days, "top_queries": rows}

if __name__ == "__main__":
    print(json.dumps(fetch_report(), ensure_ascii=False, indent=2))
