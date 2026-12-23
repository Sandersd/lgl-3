---
name: documentation
description: Update project instructions, product principles, technical decisions and runbooks after behavior or operating procedures change.
---

# Keep project context accurate

1. Inspect the relevant code, configuration, tests and existing instructions. Identify the authoritative location for each fact. Preserve owner decisions and local conventions.
2. Update the smallest relevant document. Keep setup, verification and recovery steps executable from a named working directory. Refer to variable names and safe fixtures, never credential values or private customer data.
3. For decisions, record date, rationale, tradeoffs and conditions for reconsideration. Separate shipped behavior, proposed work and assumptions. Link shared guidance instead of duplicating it across tool-specific files.
4. Verify local links, paths and example commands in a safe environment. Check any changed instructions against both agent entry points when present. Leave production actions as documented steps unless separately authorized.

Return changed documents and checks performed. Flag stale or conflicting instructions with evidence and explain any unresolved setup steps.
