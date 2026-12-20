import type { RunBudget } from './runner.types.ts'

/** The default budget of a run: raw tokens, cache reads included. */
export const RUN_BUDGET: RunBudget = { maxContextTokens: 180_000, maxTotalTokens: 8_000_000 }
