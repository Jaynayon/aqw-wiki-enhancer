# AQW Wiki Enhancer

An unofficial collection of browser userscripts for the AdventureQuest Worlds Wiki.

## First project: AQW Wiki Rare Tracker

The amber **Going Rare** hourglass helps players spot items worth checking before they disappear.

| Item state | Rarity field | Official Rare indicator | Proposed behavior |
| --- | --- | --- | --- |
| Regular | Not Rare | Absent | No additional indicator |
| Upcoming Rare | Rare | Absent | Display a distinct userscript indicator after verification |
| Already Rare | Any | Present | Preserve the Wiki's existing indicator |
| Unknown | Missing, ambiguous, or failed to load | Unknown or absent | Do not label as upcoming rare |

The script checks for the exact value `Rare Rarity` and no known retirement marker. It cannot confirm live availability or predict an end date.

Only New Releases supports listing scans. Known catalogs such as Armors and Swords exit before the tracker reads item content, accesses storage, adds styles or schedules requests, even when automatic checks are enabled. On individual pages, the tracker uses [Wiki breadcrumbs](docs/rare-tracker.md#breadcrumb-checks) to recognize item categories and checks the item fields regardless of how far down they appear.

## Try the local build

1. In Tampermonkey, create a new script. Replace the editor contents with the entire [Rare Tracker userscript](scripts/rare-tracker/rare-tracker.user.js), including its metadata header, and save.
2. Reload [New Releases](https://aqwwiki.wikidot.com/new-releases) and choose a date with item listings. A tracker bar appears in supported date panels. Look beside the existing icons on item links or open an [item page](https://aqwwiki.wikidot.com/permafrost-clawsuit). Hover or focus the hourglass for details.
3. Check the item's acquisition source before farming. A blank row may still be unchecked. The script leaves the Wiki's own icons intact.

**Automatic checks are OFF by default.** The tracker can still display cached results and inspect an item page you open without making background requests. The toolbar shows Going Rare and unknown counts alongside the checked total. Hover over a button for a short explanation of its current action. During scans, a thin progress bar and a status line show progress and current activity.

- **Check this tab** scans unchecked items, including offscreen rows. **Refresh** rechecks the whole date, skipping requests still on cooldown. Neither action enables automatic checks.
- **Enable automatic checks** queues every incomplete release date, including hidden dates and offscreen rows. The tracker skips completed dates and checks only missing or expired results. Visible rows, hover and keyboard focus influence the order within a date. Your selection persists across visits.
- **Disable automatic checks** stops automatic scheduling. **Cancel scan** stops manual scheduling for that date. A request already sent can finish, and the tracker identifies it until it ends.

Reloading the page keeps fresh results, including unknowns. Going Rare results last one hour. Known non-matches and pages with missing or ambiguous rarity last six hours. Failed requests and timeouts stay unknown for five minutes across reloads, unless the Wiki imposes a separate cooldown. Unknowns count as checked and never receive a badge.

### View checked items

Click **Going Rare** or **unknown** to show only matching items and their headings below the toolbar. The change log, shops and other unrelated sections disappear while filtering. Click the other count to switch filters, or click the active count again or press Escape to restore the full date. The counts still cover the whole date. Filters update as scans finish and make no extra requests.

The **unknown** filter shows a reason beside each matching item, such as a missing rarity field or a timed-out request. Older cached results may show “Reason not recorded.” Use **Refresh** to recheck the date when cooldowns allow. Going Rare is a tracker estimate. Confirm availability on the item's acquisition page.

### Scanning multiple release dates

Start **Check this tab** on one date, switch dates and start another scan. Manual scans continue across date changes. An amber spinner beside a date marks the current request. A blue ring marks a queued scan. Hover over either indicator for its meaning. A green circle with a white checkmark means every item on that date has been checked, including any unknown results. Idle, incomplete dates have no indicator.

Each date shows its own activity. The scans take turns, sharing one request at a time with at least two seconds between starts. A result can satisfy multiple dates listing the same item. Switching to another browser tab pauses new requests until you return.

The tracker saves each result immediately and keeps up to 10,000 items across reloads. Fresh results from the previous 500-item cache carry over automatically. With automatic checks enabled, a reload requests only missing or expired items. If browser storage is full or disabled, unsaved results last only for the current page.

The script uses only the HTTPS Wiki host and has no runtime dependencies. Results and the automatic check preference use the Wiki origin's local storage. This development build has not been published.

## Browser tests

With Node.js 22+ and Edge installed, run `npm ci` and `npm test`. Set `BROWSER_CHANNEL=chrome` to use an installed Chrome instead. Playwright Core is test-only. The suite uses synthetic pages and mocked requests.

## Repository layout

- `scripts/rare-tracker/`: standalone Tampermonkey script.
- `tests/`: automated tests and minimal test fixtures.
- `docs/`: design and research documentation.
- `.github/`: future GitHub workflows and community configuration.

See [development notes](docs/rare-tracker.md) and [AGENTS.md](AGENTS.md).

## License

MIT. This independent project is not affiliated with Artix Entertainment or the AQW Wiki. Third-party marks and assets remain the property of their respective owners.
