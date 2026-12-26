### Fixed

- `dialecte tdd red` now takes a case failing on `toBeOneOf`, `toSatisfy` or a matcher added with `expect.extend` as a red by assertion, instead of refusing it as an error. A matcher that itself breaks, a screenshot matcher's miss, and a snapshot matcher's miss unless it reports vitest's snapshot mismatch, are still refused; a base run still refuses these matchers' misses.
