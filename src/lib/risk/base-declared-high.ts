/**
 * The shared areas a lot's base declares, read through git: the one reader of a base's `dialecte.risk.high` list.
 */
import { tryReadGit } from '../git.ts'
import { declaredHighOf } from './declared-high.ts'
import { RISK_PACKAGE_FILE } from './risk.constants.ts'

import type { PackageJson } from '../package-json.types.ts'

/**
 * The globs `base`'s `package.json` declares high, read through git in the repository at `root`; none when the base
 * holds no `package.json`.
 *
 * @intent read the shared areas a lot's base declares, which no file of its tree can narrow
 * @internal
 */
export function readBaseDeclaredHigh(params: { root: string; base: string }): string[] {
	const baseText = tryReadGit({
		root: params.root,
		args: ['show', `${params.base}:./${RISK_PACKAGE_FILE}`],
	})
	return baseText === undefined
		? []
		: declaredHighOf({ manifest: JSON.parse(baseText) as PackageJson })
}
