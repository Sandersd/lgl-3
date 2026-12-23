---
name: verify
description: Check a change end to end before reporting completion. Use for builds, user flows, visual changes, and service behavior.
---

# Verify the outcome

1. Read the project instructions and inspect the diff. Translate the request into observable outcomes. Include one failure or recovery case.
2. Inspect the documented test entry point and its side effects. If `tools/studio/verify.py` exists, run `python3 tools/studio/verify.py` from the repository root. Otherwise use the project's documented checks. Inspect what ran and cover any gaps directly. Use isolated fixtures.
3. Exercise the changed path in the built app or running service. Confirm the final state from the user's perspective. For UI, test desktop and narrow touch input, inspect screenshots and check console errors. For state changes, verify persistence after reload and repeat submission.
4. Fix in-scope failures, rerun the failed check and rerun relevant regression tests. Preserve failing evidence when blocked. Never weaken an assertion to obtain a pass.

Report revision, environment, acceptance criteria, exact commands, observed results and evidence paths. Mark each check passed, failed or untested. Distinguish simulation from hardware results.
