# Claude review log — Token Radar (token-radar-01)

Reviewer: Claude Opus 5.5 via Sub2API (`custom.sub2api`, Codex CLI).
Gate: 90/100 or higher before submission; fix and re-review until passed.

## Round 1 — 2026-12-01 ~02:10 UTC — 81/100

Sub-scores: functional completeness 24/30, model soundness 27/30,
dashboard professionalism 19/25, code quality 11/15.

Claude independently recomputed the model against the snapshot: all rows
matched exactly, no name special-casing found, all files custom (not the
starter's bytes), all 4 screenshots custom.

Findings and what was done:

1. **Board includes 138 below-floor protocols — NOT APPLIED (rules say
   otherwise).** The competition's RULES.txt states the watchlist "is a
   floor, never a ceiling" and a board "may rank protocols the watchlist
   does not name"; the starter itself adds 160 pre-token protocols below
   the floor. Rows below the $50M floor are therefore in scope. Instead
   of removing them, the rule is now stated explicitly in the dashboard's
   model explainer, in `lib/model.ts`'s header and in the README.
2. **"Cross Chain Bridge" and "Staking Pool" not excluded — FIXED.**
   Both added to `WRAPPED_CATEGORIES` in `lib/model.ts`. Board went from
   198 to 195 rows (40 watchlist + 155 early). The watchlist always
   ranks in full, so `reti-pooling` (Staking Pool, on the watchlist)
   still ranks; the stricter list applies only to early rows. Verified
   no other watchlist slug is affected.
3. **`base_usd` rounded before multiplication — FIXED.** `impliedValue()`
   now stores the unrounded base; `fmtFull` rounds at display time.
   Independent recomputation from the snapshot with full precision:
   0 mismatches across all 195 rows.
4. **Maturity bar used the absolute value — FIXED.** The bar now shows
   `(maturity − 0.70) / 0.30`, i.e. how much of the maturity range is
   earned. A 1.5-year protocol fills ~37%, not ~81%.
5. **Protocol/Category columns not sortable; Live view not sortable —
   FIXED.** `name` and `category` string sorting added to `sortedRows`;
   the Live view now sorts by TVL and market cap via header buttons.
6. **Search matched only name/slug — FIXED.** Search now also matches
   category and chain names.
7. **`stepText()` silently truncated long steps — FIXED.** `boardIssue()`
   now refuses any farm step ending in `...`, so the build fails loudly
   instead of shipping a truncated step. No current step triggers it.
8. **No unit tests — FIXED.** `tests/model.test.mjs` added (9 tests:
   growth floor/cap, maturity bounds, breadth bounds, exact product,
   ageDays, exclusion rules, risk bands, farm-step limits, buildBoard +
   boardIssue). `node --test tests/model.test.mjs` → 9 pass, 0 fail.
9. **Live rows not clickable — FIXED.** Live rows now use the default
   cursor (`table.static tbody tr { cursor: default }`) so they do not
   promise a detail view they have none of.
10. **Dashboard does not work standalone from the repo — FIXED.** When
    `window.RADAR` is undefined, the page now shows a warning pointing
    at the `main.ts` run instructions and the README instead of a blank
    board.

## Round 2 — 2026-12-01 ~02:30 UTC — 91/100 ✅ (gate passed)

Sub-scores: functional completeness 28/30, model soundness 28/30,
dashboard professionalism 22/25, code quality 13/15.

Finding 1 (below-floor rows) confirmed handled correctly — no deduction.
Remaining defects, all fixed after this round:

1. **(Medium) Note understated the rounding error — FIXED.** The
   detail-view note said a hand calculation "may differ by a few
   dollars"; recomputing from the 4-decimal factors diverges by up to
   $36,325 (veda). The note now says the error "grows with the implied
   value, up to tens of thousands of dollars on the largest rows".
2. **(Medium) Growth/breadth bars used absolute normalisation —
   FIXED.** Growth bar is now `(growth − 0.70) / 1.20` and breadth
   `(breadth − 1.00) / 0.15`, ranged like the maturity bar, so a floor
   value fills 0% instead of 37% / 87%.
3. **(Medium) Raw unclamped change shown next to the clamped
   multiplier — FIXED.** `radarRow()` now carries `growth_pct` (the
   clamped value); the detail view shows the clamped percentage and,
   when capped, appends "(capped from +4448.5%)". A test covers it:
   `radarRow carries the clamped growth_pct the dashboard displays`
   (10 tests total, all passing).
4. **(Low) Search placeholder undersold the scope — FIXED.** Now
   "Search name, slug, category or chain…".
5. **(Low) Live sort not persisted in the URL hash — FIXED.**
   `writeHash()`/`applyHash()` now carry `lsort=<key>:<dir>`; the Live
   sort header writes the hash on click.
6. **(Low) No test for the clamped-growth display path — FIXED** as
   far as a `.mjs` suite can: the new `radarRow` test above pins the
   exact values the dashboard renders.

## Round 3 — 2026-12-01 ~02:45 UTC — 95/100 ✅ (gate passed, final)

Sub-scores: functional completeness 29/30, model soundness 30/30,
dashboard professionalism 23/25, code quality 13/15.

All six round-2 fixes confirmed in place. Independent recomputation
from `out/data.js`: 0 mismatches on `implied_value_usd` and on
`growth_pct` across all 195 rows; rank order correct; 10/10 tests pass.
Remaining notes (all Low, no further round needed):

1. **Base bar overflow for two rows — FIXED after this round.**
   `steakhouse-financial` and `sentora-curator` have a base above the
   top implied value, so scaling the base bar by `MAX_IMPLIED` clamped
   it to 100%. The bar is now scaled by `MAX_BASE` (the largest base
   across rows). Display-only; model numbers unchanged. Committed as v4.
2. `lsort` hash round-trips cleanly — reviewer withdrew it, no bug.
3. `boardIssue` refuses any farm step ending in `...`, including a
   hypothetical natural ellipsis — dormant, no current step ends in
   `...`; left as-is (failing loudly is safer than shipping truncation).
