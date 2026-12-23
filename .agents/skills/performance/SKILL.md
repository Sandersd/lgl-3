---
name: performance
description: Measure and improve runtime, rendering, bundle size, service latency or CI duration using comparable baselines.
---

# Measure before optimizing

1. Choose one user-visible bottleneck and one quality constraint. Use the project's stated budget. If none exists, report a baseline and propose a target separately.
2. Name the revision, build mode, hardware or runner, data set, cache state and test path. Measure repeated runs under comparable conditions. Separate warm and cold starts. Report sample count and median. Use tail percentiles only with adequate samples.
3. Find the expensive step using a trace, profiler, bundle breakdown or CI timing. For graphics, inspect frame times during motion as well as idle. Record software rendering explicitly.
4. Make one focused change if authorized. Repeat the same measurement, run functional checks and compare visual or output quality. Keep inconclusive results labeled as such. Avoid trading correctness for speed.

Return before and after measurements with units, absolute delta, variance or range, evidence location and remaining bottleneck. If timing access is missing, identify the missing measurement without estimating a gain.
