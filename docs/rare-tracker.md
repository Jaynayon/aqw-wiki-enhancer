# Rare Tracker — development build 0.1.0

## Problem

The project owner describes an ambiguity on Wiki listing pages: an item whose detail page lists its rarity as Rare may not yet have the official Rare indicator next to its link or on its detail page. These items are believed to be currently available but expected to become unavailable. The userscript should make this distinction visible without requiring players to open every item manually.

## Initial acceptance criteria

- Confirm the actual rarity field and official indicator markup on representative listing and detail pages.
- Preserve existing official Rare markers; do not add or imitate them.
- Add a distinct, accessible upcoming-rare indicator only when the classification is supported by verified evidence.
- Do not assert current availability when evidence is missing, conflicting, stale, or ambiguous.
- Avoid repeated requests for the same item; enforce request limits and cache results with expiration.
- Leave unrelated links and page interactions unchanged.
- Do not publish before maintainer review.

## Evidence from the Wiki

- [New Releases](https://aqwwiki.wikidot.com/new-releases), 12/23/26 → Armors, lists [PermaFrost Clawsuit](https://aqwwiki.wikidot.com/permafrost-clawsuit) with `acsmall.png`. The detail page has `aclarge.png`, `<strong>Rarity:</strong> Rare Rarity<br />`, and no `rare` page tag. Its Price field links to [Tinsel's Armor Gift](https://aqwwiki.wikidot.com/tinsel-s-quests#2026). This is the candidate example. The listing rotates, so preserve the pattern in a synthetic fixture.
- The [Wiki key](https://aqwwiki.wikidot.com/key) defines the small Rare icon as unavailable. [Rare Warrior](https://aqwwiki.wikidot.com/rare-warrior) has the same rarity value as Clawsuit plus `rarelarge.png` and a `rare` page tag. [Blade of Awe](https://aqwwiki.wikidot.com/blade-of-awe) has Artifact Rarity.
- A missing marker cannot establish live availability or a deadline. Even a linked quest may have expired. Tinsel's page contains multiple years with repeated quest names and Rare markers in other sections. Never classify an item from an unrelated image on the page.

## First version

Use an original amber **Going Rare** badge with an inline SVG hourglass and CSS styling. Show it after the existing icon group on a listing and in a larger size beside the item status icons on an item page. Provide a keyboard- and touch-accessible explanation such as “Rare Tracker found Rare Rarity and no Wiki retirement marker. Check the source before farming. Availability and end date unconfirmed.” Preserve link targets and existing markup. Include a checked time, a refresh action and a way to disable automatic lookups.

### Shared decision rules

1. Identify a supported item template and its own status icons. A Wiki Rare icon on that row (`raresmall.png`) or in the item's status block (`rarelarge.png`) suppresses the badge immediately, including cached matches. Match the Wiki image path and filename. Ignore icons on related links.
2. Read the labeled rarity value up to the line break. Normalize whitespace and compare the whole value to `Rare Rarity`. Other known values get no badge. Never match a substring such as Rare inside another rarity.
3. Suppress uncertain cases, including a lone `rare` tag, conflicting availability notes, pseudo-rare restrictions, missing or duplicate fields, unrecognized templates and failed requests. Record unknown separately from a known non-match. Focus the first version on exact Rare Rarity matches. Defer separate classifications for seasonal, pseudo-rare and special offer items.
4. Only show a candidate when the above checks pass. A later version could show **Leaves Jan 10** when a dated announcement explicitly covers the item or its acquisition route. Require a source link, year and timezone handling, and expire that claim automatically. Never infer a countdown from release age.

### Lookup pipeline

- Default to automatic checks OFF unless a player explicitly enabled them. Show the saved ON/OFF setting separately from live activity, including manual scans, queued work, the current item and date, finishing requests, limits and completion. Keep cached badges and local detail detection available in both modes.
- Run in Tampermonkey on the HTTPS Wiki host only. Read the current item DOM directly with zero extra requests. Share the parser with listing lookups. No game access, network interception, backend or external assets needed.
- Support the verified New Releases headings for armors, capes, grounds, helmets, housing, miscellaneous items, pets and weapon types listed in the script. Inspect the visible date panel under the release `.yui-navset` using its own `.yui-nav` and `.yui-content`. Nested tab sets exist. Bound each section by its bold heading and the next section. Use panel visibility because the same tab IDs can recur in different weeks.
- Reevaluate on tab changes. Use IntersectionObserver for visible rows, prioritize deliberate hover or keyboard focus, and offer **Check this tab** to cover offscreen supported rows on demand. Display coverage such as “8/12 checked · 1 unknown” so blank rows are never taken as proof of availability. Drop pending work for hidden panels.
- Accept only ordinary same-origin item links. Strip fragments, deduplicate by URL across queued and in-flight requests and apply results to all eligible occurrences. Use same-origin fetch, reject redirects, check HTTP status and HTML type, and parse detached HTML without loading subresources or inserting fetched markup.
- Trial limits per tab session are one request at a time, at least two seconds between starts, 20 automatic lookups per release date and 10 seconds per timeout. Pause when the document is hidden. Manual checks use the same queue and pacing. Stop on access challenges, 403 or 429, honor Retry-After and avoid automatic retries. Revisit limits after checking site guidance and measuring real traffic.
- Cache only versioned evidence and timestamps locally by item URL. Start with a one-hour expiry for candidates and six hours for known non-matches. Bound storage to 500 entries. Use a short in-memory failure cooldown. Discard stale badges, prefer fresh detail evidence, and fall back to memory if storage is unavailable.

### Scope and verification

- Recognize item pages through the Items breadcrumb, a Location or Locations label, Price and one Rarity field. Unsupported layouts may be missed. A missing indicator is never proof that an item is available.
- The automatic budget is per date panel, shared by visible, hovered and focused links during the current page load. Manual scans bypass the count limit but share pacing. Requests are serialized within each browser tab. Multiple browser tabs can independently start lookups.
- Failed checks stay unknown for the current page. Refresh can retry after one minute. If requests stop due to access restrictions, wait for the server's cooldown and reload. The script never automatically resumes a stopped queue in the same page.
- Offline Edge checks used saved Wiki HTML with live resources blocked. The badge followed Clawsuit's AC icon on both views. Rare Warrior and Blade of Awe had no badge. Automated tests use synthetic fixtures only.
- Before distribution, verify the installed script on the live Wiki in Tampermonkey. Switch dates with a scan in progress, check pointer, keyboard and touch tooltips, confirm only intended requests in the network panel, and compare against current acquisition sources. Publication requires maintainer approval.
