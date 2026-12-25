/**
 * The shared areas a lot's base declares, read through git: the one reader of a base's `dialecte.risk.high` list.
 */
import { probeFileAtRef } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { declaredHighOf } from './declared-high.ts'
import { RISK_BASE_UNREAD, RISK_PACKAGE_FILE } from './risk.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { BaseUnread } from './risk.types.ts'

/**
 * The globs `base`'s `package.json` declares high, read through git in the repository at `root`; none when the base
 * holds no `package.json`; `unread` naming the read when git cannot read it (never none).
 *
 * @intent read the shared areas a lot's base declares, which no file of its tree can narrow
 * @internal
 */
export function readBaseDeclaredHigh(params: {
	root: string
	base: string
}): string[] | { unread: BaseUnread } {
	const probe = probeFileAtRef({ root: params.root, ref: params.base, path: RISK_PACKAGE_FILE })
	if ('no' in probe) return []
	if ('failed' in probe)
		return {
			unread: {
				read: probe.read,
				text: fillMessage({ template: RISK_BASE_UNREAD, values: { read: probe.read } }),
			},
		}
	return declaredHighOf({ manifest: JSON.parse(probe.yes) as PackageJson })
}
