---
name: regression
description: Reproduce a reported defect or flaky test, fix its cause and add durable regression coverage.
---

# Prevent a repeat failure

1. Gather the exact failing revision, input, environment and observed outcome. Sanitize production examples before using them as fixtures. Check whether the baseline already fails.
2. Reduce to the shortest reliable reproduction. For intermittent failures, record attempts, failures, seed, timing and ordering. Distinguish fixture or runner failures from application defects.
3. Add a focused test with a meaningful assertion. Run it against the original behavior and confirm it fails for the expected reason. If reproduction remains incomplete, document the uncertainty and add diagnostics.
4. Correct the cause with the smallest maintainable change. Avoid blanket retries, arbitrary waits, skipped tests and unreviewed snapshot replacement.
5. Rerun the same reproduction and adjacent flows. Check a boundary case and a recovery case. Compare failure counts across equivalent runs.

Return the reproduction, cause, changed files, failing and passing evidence, and remaining uncertainty. A single successful run gives limited evidence for a flaky test.
