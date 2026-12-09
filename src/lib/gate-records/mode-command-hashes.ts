/** The command hashes the records of each mode are keyed with, computed once for a reader at one gate base. */
import { readGateSource } from '../ci/local-check-steps.ts'
import { foldsHookBase, readEmptyTree } from '../gate/gate-base.ts'
import { needsBase, releaseCoversFull, resolveGateSteps } from '../gate/gate-config.ts'
import { readCommitHookFiles } from '../git-hooks.ts'
import { foldHookBase, gateCommandHash, hashHookFiles, hashHookGateCommand } from './check-key.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { ModeCommandHashes } from './mode-command-hashes.types.ts'

/**
 * The command hash a record of each mode must hold to answer for the package at `root` now, read at `gateBase` (the
 * base the reader resolved once; absent when no gate list reads a base): `fast` and `full` keyed with it, the hook's
 * files folded with it when the hook runs `gate --hook` with a step reading the base (`foldsHookBase`), what `gate
 * --hook` keys its `hook-gate` record with, `release` with the empty tree when its list reads a base, and whether the
 * release list covers `full`. The lists are resolved from the gate source read together (`readGateSource`): with
 * `tree`, the hook files, the package.json and the CI check job as that tree holds them (a hooks folder outside the
 * repository from disk; the caller's `packageJson` when the tree holds none). Throws a `GateConfigError` for a gate
 * config the cli cannot run.
 */
export function readModeCommandHashes(params: {
	root: string
	packageJson: PackageJson
	gateBase?: string
	/** The tree whose hook files, package.json and CI check job the hashes are read at; absent: the working files. */
	tree?: string
	/** A base branch tip's gate this cli refuses does not refuse: the lot's own lists are read (see `readGateSource`). */
	ignoreRefusedTier?: boolean
}): ModeCommandHashes {
	const { root, gateBase, tree } = params
	const source = readGateSource({
		root,
		packageJson: params.packageJson,
		...(tree !== undefined && { tree }),
		...(params.ignoreRefusedTier && { ignoreRefusedTier: true }),
	})
	const releaseSteps = resolveGateSteps({ source, mode: 'release' })
	const hookFiles = readCommitHookFiles({ root, tree })
	const hook = hashHookFiles(hookFiles)
	return {
		fast: gateCommandHash({ root, steps: resolveGateSteps({ source, mode: 'fast' }), gateBase }),
		full: gateCommandHash({ root, steps: resolveGateSteps({ source, mode: 'full' }), gateBase }),
		hook:
			gateBase !== undefined && foldsHookBase({ source, hookFiles })
				? foldHookBase({ hook, gateBase })
				: hook,
		hookGate: hashHookGateCommand({ source, gateBase }),
		release: gateCommandHash({
			root,
			steps: releaseSteps,
			gateBase: needsBase(releaseSteps) ? readEmptyTree(root) : undefined,
		}),
		releaseCoversFull: releaseCoversFull({ source }),
		// the tier's in a lot; else the caller's package.json, as the card and the plan read it before (not the tree's)
		hookProvesFull:
			(source.hookPackageJson ?? params.packageJson).dialecte?.gate?.hook === undefined,
	}
}
