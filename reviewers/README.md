# reviewers/ — which file to send

Everything in this folder except this note and `EDITOR.md` is **generated**.
Edit the bank or `CANDIDATES.md` and regenerate; do not hand-edit a worklist,
it will be overwritten.

Several files cover overlapping sets of entries, which is a hazard: sending the
wrong one means a reviewer re-reads 129 entries they already approved in July,
or works from a snapshot of a bank that no longer exists. Send only what this
table says to send.

## Send these

| File | Holds | To |
|---|---|---|
| `REVIEW-ES-ALL-UNAPPROVED.md` | every unapproved entry, Spanish side | `native-mx-01` |
| `REVIEW-IT-ALL-UNAPPROVED.md` | every unapproved entry, Italian side | `native-it-03` |
| `CANDIDATES-ES.md` | sketched pairings not yet drafted, Spanish side | `native-mx-01` |
| `CANDIDATES-IT.md` | sketched pairings not yet drafted, Italian side | `native-it-03` |

The two `CANDIDATES-*` files are **not** review packets — nothing in them can be
approved, because a candidate has no sources, examples or register tags. They
ask one thing: is the expression real, is the meaning right, and if not what is
the real expression for that meaning. Their literal readings and meanings come
from `candidate-glosses.json` and are unverified by design.

PDF versions render with `tools/build-review-pdf.mjs` and are gitignored —
binaries do not diff and would add ~800KB per rebuild.

## Do not send these

| File | Why it exists |
|---|---|
| `REVIEW-ES.md`, `REVIEW-IT.md` | the full lists **with** sources, interference claims and drafting notes. For the editor. |
| `REVIEW-ES-SIMPLE.md`, `REVIEW-IT-SIMPLE.md` | every non-retired entry, approved ones included. A cohort view, not a packet. |
| `REVIEW-*-READY-SIMPLE.md` | the ready cohort only — superseded by `ALL-UNAPPROVED`. |
| `REVIEW-*-READY-CLEAN-SIMPLE.md` | the no-open-questions cohort — superseded by `ALL-UNAPPROVED`. |
| `EDITOR.md` | decisions only the editor can make. Generated 2026-07-22 and stale. |

## The verification sheets are yours, not a reviewer's

`VERIFY-*.md` are **Stage 2**: one row per unverified citation, grouped by
dictionary. Only `jf` may sign this gate, so these never go to a native
reviewer. Open the URL, look up the headword, confirm the page supports the
claim in the Claim column.

| File | Citations |
|---|---|
| `VERIFY-RAE-DLE.md` | the RAE sitting |
| `VERIFY-TRECCANI.md` | the Treccani sitting |
| `VERIFY-DE-MAURO.md`, `VERIFY-CERVANTES.md` | the tail |
| `VERIFY.md` | all of them in one file |

## Regenerating

```bash
node tools/build-review-lists.mjs --simple --full    # the two packets to send
node tools/build-candidate-triage.mjs                # the two candidate files
node tools/build-verify-sheet.mjs --authority "RAE (DLE)"
node tools/build-review-lists.mjs --check            # reports anything stale
```

An entry needs **both** gates before it ships: Stage 2 signed by `jf` on every
citation, and Stage 3 signed by both native reviewers. Neither alone approves
anything, and the two run in parallel.
