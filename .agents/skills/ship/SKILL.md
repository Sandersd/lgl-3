---
name: ship
description: Prepare a tested release candidate or pull request, review readiness, and carry out an authorized release.
---

# Prepare a release

1. Identify the target, base revision and intended change. Inspect branch status, committed changes and local edits. Exclude unrelated work, generated evidence, credentials and personal data.
2. Follow the verify skill on the candidate. Inspect the entire diff for behavior changes, configuration, compatibility and rollback risk. Resolve review findings or document the remaining risk. Report whether an independent review occurred.
3. Prepare a concise change summary, test evidence, migration order, post-release smoke check and rollback steps. Name the previous known-good version. Flag irreversible operations and unresolved failures.
4. Use the existing release process within the owner's authorization. Check whether pushing the branch triggers publication. Keep publication, production deployment and merges pending unless authorized for this target. Recheck the candidate revision before release.
5. After an authorized release, verify the deployed revision and primary flow. If verification fails, follow the approved recovery plan or report the decision needed.

Report the exact stage reached, revision, evidence and next action. Include a release or review URL only after confirming it exists.
