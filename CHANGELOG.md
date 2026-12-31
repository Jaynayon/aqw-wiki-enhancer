# AQW Wiki Rare Tracker changelog

## 1.0.0 (unreleased)

### Features

- Spot potential **Going Rare** items on New Releases and individual item pages. The amber hourglass preserves the Wiki's original icons and shows when the item was checked.
- Filter a release date by **Going Rare** or **unknown**. Unknown items show a reason beside the original link.
- Check one date, refresh previous results, or enable automatic checks for one pass across all incomplete dates. Automatic checks are off by default.
- Follow scan progress on each date and cancel manual scans independently.

### Reliability and performance

- Apply the same item and rarity checks to scanned pages and direct visits. Keep newer results when a pending lookup finishes late.
- Cache up to 10,000 item results locally and carry over fresh results from the earlier 500-item cache.
- Coordinate requests across browser tabs sharing Wiki storage. Space requests at least two seconds apart and respect the longest active server cooldown.
- Remove expired badges without repeatedly scanning an idle page.
