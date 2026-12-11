/** The types of the hook's tdd step (`hook-tdd.ts`). */

/**
 * A closed case not proven at the production committed: its line, whether only a red can prove it, and whether its
 * accept stands at another version (a route names the fix, no red or green does).
 */
export type StaleCase = { line: string; needsRed: boolean; needsAccept: boolean }
