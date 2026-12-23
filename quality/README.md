# Quality gate

No change goes live until it has passed these steps, in this order.

| Step | Who | What | Record |
|---|---|---|---|
| 1. Testing | Machine, on every pull request (`Quality gate` workflow) | Finds every page the change touches, opens each one before and after at computer and phone size, and presses every control on the changed pages | `quality-report` on the run |
| 2. Quality assurance | A checker who did not write the change | Does the change do what was asked? Uses it as a visitor would, switches every mode on and off again, tries the forms against a local copy | Pass or fail with what was tested |
| 3. Quality control | The same checker | Nothing lost, nothing covered, no old fault made worse, security of anything that takes input or signs people in | Same record |
| 4. Approval | The owner | Sees the short pass or fail result and says yes | The owner's own words |
| 5. After publishing | The checker | Live pages compared with the tested build, one message marked TEST through each form the change affects, result filed | Dated record |

## What stops a change

- A feature, link, button, field or form that was there before and is gone, or is now covered. This includes the language control, the privacy bar, search, menus, sign-in and the services sidebar.
- A control that does nothing, leads nowhere, or cannot be reached.
- A new script error, a page wider than the screen, a placeholder such as `[price]`, or a hosting address in view.
- A page that disappeared.
- A line that talks our own offer down: "does not promise a job", "coming soon", "not open yet", "everything here is planned", or a legal caution repeated on a page. Say what a person can do today and what it leads to, and only what is true. `node quality/wording.mjs site` lists every such line; `--test` proves the rules on lines that must fail and lines that must pass. Agreed exceptions go in `quality/wording-allow.json`.

Faults that were there before the change are listed but do not fail it.

## Removing something on purpose

Add the exact text from the report to `quality/allow.json`, with the name of the person who agreed, and take it out again after the release:

    [{ "text": "link \"Old page\" to /old.html", "agreed": "name, date" }]

## Run it by hand

    node quality/gate.mjs --site hfl --before ../before/site --after site

It needs Playwright with Chromium; set `PLAYWRIGHT_DIR` to the `node_modules` folder that holds it. A large change can be split with `--shard 0/10` to `--shard 9/10`.

## The way back

`main` publishes by itself on merge. To go back, revert the merge commit in a pull request, or redeploy the last good commit in the hosting dashboard. Write the last good commit in the release record before publishing.

## What it does not test

Safari, Firefox, a real phone, and pages behind sign-in. The report says so each time. The checker covers what matters of these by hand and says what was left.
