# Rare Tracker — 1.0.0 (unreleased)

## Distribution

Use manual synchronization from the [GitHub source file](https://raw.githubusercontent.com/Jaynayon/aqw-wiki-enhancer/master/scripts/rare-tracker/rare-tracker.user.js). Keep the [Greasy Fork description](greasy-fork-description.md) and [changelog](../CHANGELOG.md) in Git. After maintainer approval, verify the version on GitHub before importing or manually syncing it. Do not enable automatic sync or webhooks.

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

### Breadcrumb checks

These samples cover the 14 supported New Releases headings. Each row shows the linked ancestors after Items on the detail page. The item title is plain text. Catalog pages omit their own link, so a catalog and an item can have the same breadcrumb depth. For example, [Grounds](https://aqwwiki.wikidot.com/grounds) has the same linked ancestors as an ordinary Misc. Item. [Rare Armors](https://aqwwiki.wikidot.com/sort-by-rare-armors) links back to Items, while [Rare Swords](https://aqwwiki.wikidot.com/sort-by-rare-swords) also links to Weapons.

| Release heading | Linked categories after Items | Sample item |
| --- | --- | --- |
| Armors | [/armors](https://aqwwiki.wikidot.com/armors) | [permafrost-clawsuit](https://aqwwiki.wikidot.com/permafrost-clawsuit) |
| Capes & Back Items | [/capes-back-items](https://aqwwiki.wikidot.com/capes-back-items) | [clingy-dekanunu](https://aqwwiki.wikidot.com/clingy-dekanunu) |
| Grounds | [/misc-items](https://aqwwiki.wikidot.com/misc-items) → [/grounds](https://aqwwiki.wikidot.com/grounds) | [aura-grinding](https://aqwwiki.wikidot.com/aura-grinding) |
| Helmets & Hoods | [/helmets-hoods](https://aqwwiki.wikidot.com/helmets-hoods) | [caroltown-holly-hat](https://aqwwiki.wikidot.com/caroltown-holly-hat) |
| Housing | [/housing](https://aqwwiki.wikidot.com/housing) → [/houses](https://aqwwiki.wikidot.com/houses) | [aisha-s-castle](https://aqwwiki.wikidot.com/aisha-s-castle) |
| Housing | [/housing](https://aqwwiki.wikidot.com/housing) → [/floor-items](https://aqwwiki.wikidot.com/floor-items) | [aisha-s-throne](https://aqwwiki.wikidot.com/aisha-s-throne) |
| Housing | [/housing](https://aqwwiki.wikidot.com/housing) → [/wall-items](https://aqwwiki.wikidot.com/wall-items) | [10th-lord-of-chaos-painting](https://aqwwiki.wikidot.com/10th-lord-of-chaos-painting) |
| Misc. Items | [/misc-items](https://aqwwiki.wikidot.com/misc-items) | [ice-orb-shards](https://aqwwiki.wikidot.com/ice-orb-shards) |
| Misc. Items | [/misc-items](https://aqwwiki.wikidot.com/misc-items) → [/use-items](https://aqwwiki.wikidot.com/use-items) | [accuracy-elixir](https://aqwwiki.wikidot.com/accuracy-elixir) |
| Pets | [/pets](https://aqwwiki.wikidot.com/pets) | [caroltown-fluffball](https://aqwwiki.wikidot.com/caroltown-fluffball) |
| Pets | [/pets](https://aqwwiki.wikidot.com/pets) → [/battle-pets](https://aqwwiki.wikidot.com/battle-pets) | [frosty-golem-battle-pet](https://aqwwiki.wikidot.com/frosty-golem-battle-pet) |
| Axes | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/axes](https://aqwwiki.wikidot.com/axes) | [platinum-desire-axe](https://aqwwiki.wikidot.com/platinum-desire-axe) |
| Daggers | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/daggers](https://aqwwiki.wikidot.com/daggers) | [double-baby-dekanunu](https://aqwwiki.wikidot.com/double-baby-dekanunu) |
| Gauntlets | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/gauntlets](https://aqwwiki.wikidot.com/gauntlets) | [frosty-golem-gauntlets](https://aqwwiki.wikidot.com/frosty-golem-gauntlets) |
| Maces | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/maces](https://aqwwiki.wikidot.com/maces) | [naval-clawsuit-talons](https://aqwwiki.wikidot.com/naval-clawsuit-talons) |
| Polearms | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/polearms](https://aqwwiki.wikidot.com/polearms) | [reinguard-spear](https://aqwwiki.wikidot.com/reinguard-spear) |
| Staffs | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/staffs](https://aqwwiki.wikidot.com/staffs) | [platinum-desire-staff](https://aqwwiki.wikidot.com/platinum-desire-staff) |
| Swords | [/weapons](https://aqwwiki.wikidot.com/weapons) → [/swords](https://aqwwiki.wikidot.com/swords) | [blade-of-awe](https://aqwwiki.wikidot.com/blade-of-awe) |

The Misc. Items samples have Location or Locations and Price but no Rarity. They demonstrate the navigation structure only and must remain unmarked.

Direct visits also recognize the Wiki's other item categories without expanding New Releases scans. Verified under Items were [Necklaces](https://aqwwiki.wikidot.com/2014-pvp-medal-1500), [Classes](https://aqwwiki.wikidot.com/abyssal-angel-legend) and [Enhancements](https://aqwwiki.wikidot.com/adventurer-s-cape-enhancement). The latter two samples lacked Rarity. Under Items → Weapons, additional samples covered [Bows](https://aqwwiki.wikidot.com/airship-assault-bow), [Guns](https://aqwwiki.wikidot.com/13th-musket), [HandGuns](https://aqwwiki.wikidot.com/adrift-hunter-s-flintlock), [Rifles](https://aqwwiki.wikidot.com/acidic-raylock), [Wands](https://aqwwiki.wikidot.com/archfiend-mage-s-wand) and [Whips](https://aqwwiki.wikidot.com/11th-hero-of-balance-whip).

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
- Only `/new-releases` starts the listing tracker. On direct visits, skip known catalog URLs and `/sort-by-*` pages first. Require a recognized linked path after Items before examining the content. Check for bold Location or Locations, Price and exactly one Rarity anywhere in the template before accessing storage or adding styles. Unrecognized paths or incomplete templates exit early. New Releases still treats incomplete fetched templates as unknown.
- Support the verified New Releases headings for armors, capes, grounds, helmets, housing, miscellaneous items, pets and weapon types listed in the script. Inspect every date panel under each release `.yui-navset` using its own `.yui-nav` and `.yui-content`. Nested tab sets exist and tab IDs can recur in different weeks. Bound each section by its bold heading and the next section.
- Automatic checks queue all incomplete dates on enable and on subsequent visits. Hidden dates and offscreen rows remain eligible. IntersectionObserver prioritizes visible rows within a date. Completed dates stay idle while their results remain fresh, including cached unknowns. Each date shows its own item, progress and activity. Its tab shows an amber spinner during a request, a blue ring while queued, a gray ring while paused, and a green circle with a white checkmark when all items have been checked (including unknown results). Indicators include text alternatives and honor reduced motion.
- After each request, rotate to the next eligible panel. Hover and keyboard focus affect priority within a date. Cancellation and refresh affect only the selected scan. Refresh keeps a local set of pending URLs so other dates retain their results until shared evidence changes. Access restrictions stop all dates.
- Accept only ordinary same-origin item links. Strip fragments, deduplicate by URL across queued and in-flight requests and apply results to all eligible occurrences. Use same-origin fetch, reject redirects, check HTTP status and HTML type, and parse detached HTML without loading subresources or inserting fetched markup.
- Manual and automatic scans share a Web Lock across tabs in the same storage partition. Recheck visibility, eligibility, cache, pacing and cooldown under the lock. Run one lookup at a time with two seconds between starts and a 10-second timeout. Stop on access challenges, 403 or 429 and retain the longest Retry-After. A separate write lock lets direct item visits update the cache during a lookup. A late response must preserve newer evidence.
- Store up to 10,000 results in versioned local storage. New Releases reads only listed URLs at startup and migrates the previous shared cache. Ignore expired entries. On overflow, clean up expired entries and evict oldest results, reusing verified eviction candidates across inserts. New detail pages defer capacity maintenance until idle, so the limit can be temporarily exceeded. Eviction leaves the current scan's in-memory results intact.
- The Going Rare and unknown counts toggle mutually exclusive filters per date. Keep the toolbar, Items heading, matching categories and matching rows with their icons and notes. Temporarily hide all other sections, including the change log and shops. Clearing the filter restores the original content. Keep repeated occurrences of a matching URL while counting and checking unique URLs. Unknown results store a short tracker-generated explanation alongside the state, without storing page content. Show it inline while the unknown filter is active. Older entries without an explanation remain valid until refreshed or expired.
- Candidates expire after one hour. Known non-matches and unknowns from missing or ambiguous rarity on fetched HTML pages expire after six hours. Reloading restores fresh unknowns as checked without a badge or a new request. Explicit Refresh can recheck these pages sooner. Prefer fresh detail evidence and fall back to memory if storage is unavailable.

### Scope and verification

- Recognize item pages through the Items breadcrumb, a Location or Locations label, Price and one Rarity field. Unsupported layouts may be missed. A missing indicator is never proof that an item is available.
- Automatic scans cover each URL once per page load, including fresh cache hits. Expiry removes stale badges without starting another pass. Disabling automatic checks leaves manual scans running. Cancelling a manual scan leaves unchecked items eligible if automatic checks remain enabled. Browser profiles and separate storage partitions coordinate independently. If locks or shared pacing storage are unavailable, scanning stops.
- Failed requests, timeouts and non-HTML responses persist as unknown until their five-minute retry deadline. On an open page they stay unknown until an explicit Refresh or reload after that deadline. Access restrictions and challenges use the queue's cooldown instead (at least one minute, honoring Retry-After). Reload after that cooldown to resume a stopped queue.
- Offline Edge checks used saved Wiki HTML with live resources blocked. The badge followed Clawsuit's AC icon on both views. Rare Warrior and Blade of Awe had no badge. Automated tests use synthetic fixtures only.
- Before distribution, verify the installed script on the live Wiki in Tampermonkey. Switch dates with a scan in progress, check pointer, keyboard and touch tooltips, confirm only intended requests in the network panel, and compare against current acquisition sources. Publication requires maintainer approval.
