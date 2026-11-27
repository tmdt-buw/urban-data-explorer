import unittest
from programs.common import station_features
from programs.observations import daily_rainfall

class ReadingTime(unittest.TestCase):
    def test_reports_latest_loaded_reading_for_each_station_without_filling_missing_days(self):
        stations = [dict(id=name, name=name, lat=51.27, lon=7.16) for name in ("a","b")]
        observations = {"a": [("2026-10-30T12:15:00Z", 3), ("2026-10-31T09:00:00Z", 0)]}
        for data in (station_features(observations, stations, "2026-11-01", "humidity"),
                     daily_rainfall(observations, stations, "2026-11-01")):
            a,b = [f["properties"] for f in data["features"]]
            self.assertEqual(a["latestMeasuredAt"], "2026-10-31T09:00:00+00:00")
            self.assertIsNone(a["measuredAt"])
            self.assertIsNone(a["value"])
            self.assertIsNone(b["latestMeasuredAt"])
