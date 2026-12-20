/** The kinds of bound a policy file puts on a personal key path. */
export type BoundKind = 'max' | 'min' | 'oneOf'

/** What one bound says of one value: it holds, lies outside the bound, or cannot be judged by it (fail closed). */
export type BoundVerdict =
	| { verdict: 'holds' }
	| { verdict: 'outside' | 'unjudgeable'; kind: BoundKind; limit: string }
