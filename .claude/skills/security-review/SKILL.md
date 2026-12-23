---
name: security-review
description: Review an authorized project diff for access control, data handling, secret exposure and deployment risks.
---

# Review trust boundaries

1. Read the project threat model, identify affected assets and trace changed data from entry to storage, display, logs and external services. Treat third-party content as untrusted input.
2. Inspect authentication, authorization and account separation at each sensitive operation. Check server-side validation, output escaping, retention, redaction and permission scope.
3. Inspect workflow and dependency changes for unnecessary credentials, untrusted execution, unexpected network access and publication paths. Never print a secret. Identify its location and recommend remediation privately.
4. Use local fixtures and approved defensive checks to confirm expected access and denial behavior. Avoid testing real customer accounts or live external systems. Add focused tests for fixes in scope.

Report findings by impact, affected file and line, evidence, preconditions, recommended fix and test status. Identify unreviewed boundaries. Avoid claiming comprehensive coverage from a narrow review.
