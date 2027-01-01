# Final-check tries: what a member is told, and how many tries count

## Finding (tested 31 December 2026)

A final check is one fixed set of questions. The learning service marked every try question by question, for every member, and set no limit on tries. In a test on the local test stack, a member who knew nothing answered A to every question, then B, then C, read the marks after each try, and passed with 100% on the fourth try. All eight courses tested gave the same result.

A second route gave the same marks to anyone, with no sign-in and no record: the practice marking action (`practice` in `netlify/functions/lms.mjs`), which marks against the same private answers.

The answer sequence itself was never sent to a browser. The marks gave it away one question at a time. The member learning area was not switched on when this was found, so no certificate was affected.

## The rule now

Two settings on the hosting service decide the rule. Neither needs a database change, and both are read on every request.

| Setting | Values | When it is not set |
|---|---|---|
| `LMS_CHECK_FEEDBACK` | `result`, `score` or `marks` | `result` |
| `LMS_CHECK_TRIES_PER_DAY` | a whole number from 0 to 50. 0 means no limit | 3 |

A value that is missing or mistyped counts as the value in the last column, so a typing slip never opens the check up.

What a member is told after a try that is **not passed**:

| `LMS_CHECK_FEEDBACK` | The member is told |
|---|---|
| `result` | Not passed yet, the pass mark, and the tries left. No score and no marks. |
| `score` | The above and the score. No marks. |
| `marks` | The above, the score, and right or wrong for each question. This is how it worked before. |

A try that is **passed** always shows the score and the marks. The true score of every try stays on the member's record for staff, whatever the member is shown.

Practice marking is open only with `marks` and no limit together. With any other rule it answers "Practice marking is closed", because it keeps no record of who asked and would be a way round the rule. While the member database is not switched on it answers "not switched on yet", as it always has, so nothing changes for a visitor before switch-on.

## Why these defaults

Ten questions, four options each, pass at seven right. Tries a member who knows nothing needs to pass by guessing alone, by calculation and by a simulation of 200,000 guessers:

| What is shown after a try | Tries to pass | At three tries a day |
|---|---|---|
| Marks for each question | 4 | 2 days |
| Score only | about 10 (half need 10 or fewer, the worst case is 16) | about 4 days |
| Passed or not yet only | about 285 (one blind try passes 1 time in 285) | about 95 days |

## How tries are counted

- Per member and per course, in any 24 hours. A try on an earlier version of the check counts in the same 24 hours.
- A try beyond the limit is told nothing about its answers and leaves no record, so it cannot pass and uses up no later try. The answer names the time the next try opens.
- Answers for an old version of the check are refused before anything is saved.
- A member who has already passed does not need another try: the final-check page offers the certificate straight away.
- When no try is open, the final-check page shows when the next one opens and offers no way to send answers.

Tries sent at the same moment can never count as more than the limit. Each try is saved in three steps:

1. It is saved as waiting: `max = 0`, score 0, not passed.
2. It is marked as counted (`max` = the number of questions) only if fewer counted tries than the limit stand in its 24 hours. Then it looks once more. If the limit of other counted tries stands there now, it gives way: it is removed and the member is asked to send the answers once more.
3. Only then is the real result written.

Every try marks itself before that last look, so of two tries that cross, at least one sees the other. A pass is never on record before step 3. A waiting try that was never finished, because the server stopped half way, counts for nothing; other tries stop giving way to it after 15 seconds. Member pages and staff reports leave waiting tries out. If the server stops in the instant between steps 2 and 3, the try stays counted with a score of 0; the answers that were sent are on its record, so staff can see what happened.

Measured on the local test stack: 400 rounds of 12 tries sent at once and 100 rounds of 40 sent at once never gave more than three results. In some rounds fewer than three were marked; the tries still open could be used afterwards.

## The staff report

The staff report leaves waiting tries out. It also reads the newest 5,000 tries now. Before, it read 5,000 in no set order, so on a site with more tries than that it could miss the latest results. This was found when the new tests were run on a test database that held more than 5,000 tries.

## What this change does not cover

- Members telling each other the answers. The question set is fixed. Planned: a larger reviewed set for each course, with the questions drawn afresh for each try.
- Tries are counted for each account. How people join, and whether one person can hold several accounts, is the joining rule and a separate decision.
- Tries are counted for each course page. If the same final check is ever loaded for two course pages, a member who has joined both has the day's tries on each.
- The count relies on every read seeing the latest write, which holds for the project's main database address. If read replicas are ever added to the database, keep `SUPABASE_URL` on the main address and not on the load-balancer address: a replica can be a moment behind, and two tries sent at the same moment could then both count.
- The staff report still reads at most 2,000 course records and 5,000 tries, certificates and members. A site with more than that needs the report to read in pages, which is a separate change.
- The public question files under `site/assets/quiz/` are the old question sets. They hold no answers. Removing them is a separate change.

## Tests

`tests/e2e/final-check-tries.test.mjs`, 18 tests against the local test database described in `tests/e2e/README.md`:

    cd tests/e2e && node --test final-check-tries.test.mjs

They cover each feedback value, the limit and the 24 hours, the guesser above (it passes with `marks` and no limit, and learns nothing with the defaults), practice marking with the member database on and off, mistyped settings, a try that breaks half way, the staff report with more tries on record than it reads, and two forced crossings in which one try's row is held back in an open database transaction while another try runs.

## To change the rule

Set the two values in the hosting service's environment and restart the service. To go back to how it worked before, set `LMS_CHECK_FEEDBACK=marks` and `LMS_CHECK_TRIES_PER_DAY=0`. Do that only with the finding above in mind.
