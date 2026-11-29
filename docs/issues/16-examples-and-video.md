# Examples and video context

Video lookup implemented. Full bilingual example coverage remains in progress.

- Every flashcard back and word detail offers an external YouGlish search for the complete word or phrase, including personal imports. Part-of-speech annotations are excluded from the query. Links open a new tab; they are not preverified video clips. A lookup neither grades a word nor changes study progress.
- Added 715 original English/Vietnamese example pairs by stable entry ID, bringing coverage to 1,599 of 4,108 entries. Remaining: 2,509. The technology, office, travel, transport, learning and communication topics have no missing pairs. Entries may list multiple senses; an example illustrates one of them.
- Authoring drafts and the materialized ledger are in `data/illustrations`. The full catalogue builder reapplies the ledger and refuses to silently attach an example to a changed gloss. Source-only records continue to show their missing-example status.
- Corrected the source gloss for `arrive`: the scraped field contained a pronunciation note instead of a meaning. This changes the public catalogue, not a user's edited gloss.
- Reopening an existing selected course fills a missing example/translation pair only if both fields are blank and the source word and gloss still match. It preserves personal examples (including partially written pairs), notes, IDs and reviews. Owner-scoped SECURITY INVOKER RPC retains RLS.

Validation: 25 workspace tests, route/flashcard rendering (including encoded phrases and untrusted characters), saving all 4,108 catalogue records, deterministic example-ledger checks, and authenticated SQL rollback tests across two accounts. Browser interaction verification remains unavailable after the earlier automatic approval review usage-limit rejection; no alternative browser path was used.

Next content work: author and review the remaining examples in business, shopping, health, hiring, finance and everyday-life topics. A video search is never counted as a completed bilingual example or a verified clip.
