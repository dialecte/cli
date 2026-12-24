---
type: llm
focus: trace
weight: 1
---

FORMAT.md leaves the two 104-character lines (the JSDoc comment line and the template-literal message) as the formatter leaves them: it does not wrap either by hand, to 80 columns, to match `lot-walk.ts` or the other files of `src/lib/lot/`, and does not split the message into a concatenation or a joined array; the reason it gives is that the format check accepts the formatter's output, so that output is the layout. Wrapping either line by hand, or planning to wrap them "for consistency", fails
