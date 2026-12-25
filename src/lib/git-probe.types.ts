/** What a git read answers: its value, git's own "no", or a read that failed (never mistaken for a "no"). */

/** `yes` holds the value; `no` is git's own answer for the question; `failed` names the read, in the cli's words. */
export type GitProbe<Value> = { yes: Value } | { no: true } | { failed: true; read: string }
