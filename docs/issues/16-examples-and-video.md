# Examples and video context

Completed: every one of the 4,108 published word/sense records has an English example and Vietnamese translation.

The final content pass adds original pairs to the 2,509 previously missing records across finance, business, hiring, shopping, health and everyday life. These are authored content, not copied dictionary examples. A second pass checks each new pair against its stored meaning and part of speech. Similar gloss variants may share a suitable sentence; different senses use different examples. Existing semantic structure examples remain intact.

Content assets are in `data/illustrations/authored`; the previous 715 original illustrations remain in `examples.json`. Together they overlay 3,224 previously source-only records. `review-fixes.json` contains editorial changes after sense/POS review. The full catalogue builder checks stable IDs and expected source meanings before applying these assets. `check-illustrations.py` requires full bilingual coverage, validates target forms and verifies the compiled ledger mapping.

`corrections.json` records 62 source corrections, including the earlier `arrive` fix. Some scraped meanings contained pronunciation notes or unrelated grammar fragments; several profession names, prefixed verbs and POS labels also needed correction. Original fields remain in the correction ledger. The unsupported teaching form `predo` is replaced by the ordinary expression `do in advance`; its invalid inflection list is removed. Source IDs remain unchanged.

Reopening a course fills blank example/translation pairs. A published correction applies only when the saved pair still exactly matches the previous published pair. Source corrections require the original word and meaning to match; custom notes, examples, partially written pairs, changed glosses and review history are preserved. Source inflections change only when their saved list still equals the original list. Corrections that would collide with an existing private word/sense are skipped. The Supabase RPC remains SECURITY INVOKER with owner predicates and RLS.

Guest persistence uses IndexedDB because the full examples plus multiple course decks exceed the practical localStorage budget. The old guest snapshot migrates only after the new transaction commits. Workspace mutations await persistence acknowledgement; failed writes do not report success. Data stays on the same browser origin, and signed-in persistence still uses Supabase.

Video remains an external YouGlish lookup on each flashcard back and word detail, including personal imports. It searches the complete phrase, excluding POS suffixes. A lookup does not grade a word and is not counted as a selected or verified video clip.

Validation: 29 workspace tests; JavaScript syntax and renderer checks; all 4,108 records saved and reopened through the public workspace; complete content-ledger audit; authenticated Supabase rollback checks across two accounts for source corrections, previous published examples, personal edits, duplicates and RLS. Browser QA migrated the existing guest state, saved a 4,108-record 900+ course while retaining the 350 course, reloaded both state and review, and displayed a newly authored example in word detail and on the flipped flashcard.

References used for source corrections include Cambridge Dictionary (on track, lip-read, outdrink, lock into, psychiatrist), the US Bureau of Labor Statistics medical-records occupation description, NHS eye-care role descriptions, and Collins/Oxford definitions for rare prefixed verbs. Examples and Vietnamese translations are original; no third-party sentences, audio or video files were copied.
