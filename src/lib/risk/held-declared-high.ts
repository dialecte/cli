/**
 * The shared areas a lot is held to: the one set every reader of `dialecte.risk.high` composes, from files only and the
 * globs a caller already read from a base (`readBaseDeclaredHigh`). It starts no process, so a view may call it.
 */
import { readDeclaredHigh } from './declared-high.ts'

/**
 * The areas a lot is held to: the `base` globs, then each of `checkouts`' files, then `snapshot`, each glob once, so a
 * change cannot lower its own class by editing a list.
 *
 * @intent compose the shared areas a lot is held to from one place
 * @internal
 */
export function heldDeclaredHighOf(params: {
	base?: readonly string[]
	checkouts: readonly string[]
	snapshot?: readonly string[]
}): string[] {
	return [
		...new Set([
			...(params.base ?? []),
			...params.checkouts.flatMap(function declaredOf(root) {
				return readDeclaredHigh({ root })
			}),
			...(params.snapshot ?? []),
		]),
	]
}
