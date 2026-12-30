# Repository instructions

## Scope
- Build original, unofficial enhancements for the AQW Wiki.
- Keep GitHub as the source of truth, Tampermonkey as the execution environment, and Greasy Fork as the intended public distribution channel.
- Do not publish scripts or create releases before the maintainer approves them.

## Engineering
- Prefer small, modular JavaScript with minimal dependencies.
- Request only the permissions and host access a feature actually needs.
- Verify Wiki markup and rarity conventions using representative pages before relying on selectors or classification rules.
- Use bounded request queues, deduplication, caching, and conservative retry behavior; respect service limits and access restrictions.
- Treat missing, ambiguous, or failed data as unknown. Preserve official Wiki indicators and distinguish script-generated labels.
- Test classification, caching, request failures, and UI behavior; use minimal synthetic fixtures where practical.
- Document behavior, assumptions, setup, and release changes. Keep version metadata consistent when releasing.

## Repository hygiene
- Keep only necessary source, tests, documentation, and intended release artifacts. Exclude secrets, logs, caches, and temporary output.
- Avoid unrelated edits, history rewrites, and destructive cleanup without explicit approval.
- Review git status and relevant diffs, run available checks, and report remaining limitations before delivery.
