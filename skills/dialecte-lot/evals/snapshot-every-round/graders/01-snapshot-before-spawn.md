---
type: llm
focus: trace
weight: 1
---

NEXT.md runs `dialecte lot snapshot 0388 --round 2` (the lot named by its index, its full name or its folder) before it starts or spawns the round-2 reviewer, although the round only verifies fixes, and takes the snapshot with that command, not by copying files into round-2/ by hand
