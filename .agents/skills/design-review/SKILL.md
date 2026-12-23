---
name: design-review
description: Evaluate interface quality, accessibility, responsiveness and interaction feel against the project's visual direction.
---

# Review design in use

1. Read the relevant design guidance and identify the primary user action. Compare the previous and current builds with the same content, viewport and motion settings.
2. Inspect rendered desktop and mobile views. Try long labels, empty and error states, zoom, keyboard focus and touch. Check clipping, contrast, hit areas, reading order and the path back from errors.
3. For animation or 3D, record start, drag, release and reset. Check frame pacing, accidental page scroll, pointer loss, reduced motion and fallback behavior. Separate device observations from emulation.
4. Rank findings by how they affect the primary action. For each issue, identify the affected state, reproduction steps, visible evidence and smallest useful fix. Distinguish defects from taste.
5. If edits are in scope, repeat the same interactions after each fix. Keep private screenshots out of public repositories.

Return the highest-impact findings first, with before and after evidence where available. State which views and inputs remain untested.
