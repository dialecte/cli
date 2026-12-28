import { readGateSource } from '../ci/local-check-steps.ts'
import { hashHookGateCommand, readTreeKey } from '../gate-records/check-key.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { resolveGateBase } from '../gate/gate-base.ts'
import { readPackageJson } from '../package-json.ts'
import { readCliVersion } from '../read-cli-version.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { hashText } from '../tdd/tdd-files.ts'

/**
 * The key of what judges a green beside the state hash: the lot base, the gate base, the base branch tip's hook list,
 * the `file:` dependency folders and the running cli's version. `undefined` when a part cannot be read.
 */
export function judgedKeyOf(params: { root: string }): string | undefined {
	const { root } = params
	try {
		const packageJson = readPackageJson(root)
		const lotBase = resolveTddBase({ root, packageJson })
		// the hooks' own base: in a stacked lot it is not the lot base
		const gateBase = resolveGateBase({ root })
		if ('failure' in lotBase || 'refusal' in gateBase) return undefined
		const source = readGateSource({ root, packageJson })
		const { linked } = readTreeKey({ root, tree: computeStateTree(root) })
		return hashText(
			JSON.stringify({
				lotBase: lotBase.commit,
				gateBase: gateBase.commit,
				hook: hashHookGateCommand({ source, gateBase: lotBase.commit }),
				linked,
				cli: readCliVersion(),
			}),
		)
	} catch {
		return undefined
	}
}
