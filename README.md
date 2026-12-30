# AQW Wiki Enhancer

**Rare Tracker** is an unofficial Tampermonkey userscript that helps you spot items that may be going rare on the AQW Wiki.

Look for the amber **Going Rare** hourglass on [New Releases](https://aqwwiki.wikidot.com/new-releases) and individual item pages. It appears when an item has `Rare Rarity` and no known sign of retirement. Check the item's source before farming. The badge can't confirm availability or a removal date.

## Install

1. Open Tampermonkey and create a new script.
2. Replace the editor contents with the full [Rare Tracker userscript](scripts/rare-tracker/rare-tracker.user.js) and save.
3. Reload New Releases and select a date.

## Find items

- **Check this tab** checks the remaining items for the selected date.
- **Refresh** rechecks that date, including cached items.
- **Enable automatic checks** scans all incomplete dates once per page load. It's off by default, and your preference is saved.

Click **Going Rare** to see only matching items, or **unknown** to see which items couldn't be classified and why. Click the active count again or press **Escape** to restore the full list.

The tracker remembers recent results across visits and shares them between browser tabs to avoid repeat requests.
