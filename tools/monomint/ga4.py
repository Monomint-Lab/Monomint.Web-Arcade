import json
import os
from pathlib import Path
from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import DateRange, Dimension, Metric, RunReportRequest
from tools.monomint import router


def fetch_report(days: int = 7) -> dict:
    env = router.load_env()
    prop_id = env.get("GA4_PROPERTY_ID") or os.environ.get("GA4_PROPERTY_ID", "")
    cred = Path.home() / ".config" / "monomint" / "ga4.json"
    if not prop_id or not cred.exists() or cred.stat().st_size == 0:
        return {"ok": False, "reason": "GA4_PROPERTY_ID 또는 ga4.json 미설정"}

    client = BetaAnalyticsDataClient.from_service_account_json(str(cred))
    req = RunReportRequest(
        property=f"properties/{prop_id}",
        dimensions=[Dimension(name="pagePath")],
        metrics=[Metric(name="activeUsers"), Metric(name="screenPageViews")],
        date_ranges=[DateRange(start_date=f"{days}daysAgo", end_date="today")],
        limit=10,
    )
    resp = client.run_report(req)
    rows = []
    for r in resp.rows:
        rows.append({
            "path": r.dimension_values[0].value,
            "users": int(r.metric_values[0].value),
            "views": int(r.metric_values[1].value),
        })
    return {"ok": True, "property_id": prop_id, "days": days, "top_pages": rows}


if __name__ == "__main__":
    print(json.dumps(fetch_report(), ensure_ascii=False, indent=2))
