# Private review request: #73 ignored local housekeeping

Review this named local-file change, not an open PR. Do not mutate files or post GitHub comments. These records are ignored local artifacts; they were not force-added or committed. Review only the exact row correction and appended section below, independently reading the final files and source metadata. Report findings privately to the supervisor.

## Scope and before hashes

- `C:/Users/Q/code/Qlatt/papers-to-find.md`, one row only. Before SHA256: `50369596F44018EE92E05CD02998A37375A3FAD4F4DFD8ED6730114040FC5FE1`.
- `C:/Users/Q/code/Qlatt/paper-quest.md`, append only after its final `---`. Before SHA256: `F89C031E0FB7818C27169B2FB2FBE412E7E524B76A6BBFBAD8491AD3BF49A77F`.
- Task record: `C:/Users/Q/code/Qlatt/agent-notes/issue-73-local-housekeeping.md`.

After SHA256: `papers-to-find.md` = `B12DC3A8D77C7E11882EEB1FB44237CFD1A42ABA24308ED60AE7277FFFBF978D`; `paper-quest.md` = `3E420A370A2C3681611097FAAFF49008DC62D4D05DE23C73EE5E8A9A05A06833`. Read-only in-memory reversal of the exact row and removal of the appended section reproduced both before hashes, confirming all other bytes were preserved.

## Exact changed content

```diff
-| Perception of formant bandwidth | Hawks & Miller (1995) | Perceptual relevance |
+| [A formant bandwidth estimation procedure for vowel synthesis](https://doi.org/10.1121/1.412986) | Hawks & Miller (1995) | JASA 97(2), 1343–1344; retrieval pending |
```

Appended at the end of `paper-quest.md` (the original final `---` remains):

```diff
+
+## Existing local files verified 2026-10-21
+
+These files were already present at inspection; they are not new downloads from the historical January session above. PDF presence, byte size, and accompanying notes were checked, without paper-content verification.
+
+| Folder under `papers/` | Existing PDF | Bytes | Notes |
+|---|---|---:|---|
+| `Ishizaka_1972_TwoMassModelVocalCords/` | `paper.pdf` | 42553618 | `notes.md` present |
+| `Rosenberg_1971_EffectGlottalPulseShape/` | `paper.pdf` | 1015390 | `notes.md` present |
```

## Primary evidence and limits

Author-institution metadata: https://profiles.wustl.edu/en/publications/a-formant-bandwidth-estimation-procedure-for-vowel-synthesis-4372/ gives the title, authors, date, volume/issue/pages, and DOI. Check bibliographic metadata only; do not use extracted paper text or interpret equations.

Check file existence and lengths at `C:/Users/Q/code/Qlatt/papers/Ishizaka_1972_TwoMassModelVocalCords/paper.pdf` (42553618 bytes) and `C:/Users/Q/code/Qlatt/papers/Rosenberg_1971_EffectGlottalPulseShape/paper.pdf` (1015390 bytes), plus their `notes.md` existence. The registration claims presence, not PDF identity/content verification or a new download. No numeric claims about Bjorklund are made. All historical content outside these changes must remain intact.
