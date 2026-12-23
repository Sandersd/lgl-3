# Engineering decisions

2026-12-23. Keep the static build and release path unchanged. Pull-request checks only read repository contents. Review is separate from release because the existing workflow listens for pushes to main.

2026-12-23. Keep shared project policy in AGENTS.md. Mirror the selected repository skills under .agents/skills and .claude/skills. Update both on changes. Verification produces local evidence and distinguishes an offline pass from a browser pass. Revisit the initial size thresholds after measuring an intentional new release.
