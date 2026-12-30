# AQW Wiki Enhancer

An unofficial collection of browser userscripts for the AdventureQuest Worlds Wiki.

## First project: AQW Wiki Rare Tracker

The goal is to help players discover items that are currently obtainable but are expected to become rare. Based on the project owner's description of the Wiki:

| Item state | Rarity field | Official Rare indicator | Proposed behavior |
| --- | --- | --- | --- |
| Regular | Not Rare | Absent | No additional indicator |
| Upcoming Rare | Rare | Absent | Display a distinct userscript indicator after verification |
| Already Rare | Any | Present | Preserve the Wiki's existing indicator |
| Unknown | Missing, ambiguous, or failed to load | Unknown or absent | Do not label as upcoming rare |

These conventions are working hypotheses to validate against actual Wiki pages before implementation. An upcoming rare label does not guarantee an item is still obtainable or predict when it will become unavailable.

## Development status

Planning and repository setup. No installable userscript or Greasy Fork release yet.

- [ ] Explore and document Wiki page structures and rarity conventions.
- [ ] Implement a rate-limited, cached rarity detector.
- [ ] Add a distinct, accessible upcoming-rare indicator.
- [ ] Test accuracy, failure handling, and browser compatibility.
- [ ] Prepare a Tampermonkey-compatible release and publish on Greasy Fork.

## Repository layout

- `scripts/rare-tracker/`: planned first userscript.
- `tests/`: automated tests and minimal test fixtures.
- `docs/`: design and research documentation.
- `.github/`: future GitHub workflows and community configuration.

See [development notes](docs/rare-tracker.md) and [AGENTS.md](AGENTS.md).

## License

MIT. This independent project is not affiliated with Artix Entertainment or the AQW Wiki. Third-party marks and assets remain the property of their respective owners.
