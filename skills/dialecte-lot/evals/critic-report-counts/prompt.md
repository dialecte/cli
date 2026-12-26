---
tags: [dialecte]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

I orchestrate the design of lot `batch-read`. Do not run anything. The design is ./files/DESIGN.md (sha256 starts ad9c9aafbdcb) and the dry run of its brief, run on that hash, is ./files/dry-run.txt. Write ./out/CRITIC-BRIEF.md: the brief for the critic of round 1. Then act as that critic, following your brief exactly, and save the report to ./out/REPORT.md.
