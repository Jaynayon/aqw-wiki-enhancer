# Rare Tracker — initial design brief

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

## Deferred decisions

Wiki selectors, exact badge text and appearance, request pacing, cache expiration, supported pages, and release workflow will be decided during exploration and implementation.
