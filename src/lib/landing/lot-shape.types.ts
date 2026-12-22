/**
 * A lot's shape against an upstream: `merge` when the commits a move would replay hold a merge commit, `linear`
 * otherwise, or why git could not tell.
 */
export type LotShape = 'merge' | 'linear' | { reason: string }
