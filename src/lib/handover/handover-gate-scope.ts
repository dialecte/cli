/**
 * What `handover run` (real and rehearsal) reads of the package's gate once, before its guards: the config is one
 * the cli can run (else a refusal, nothing staged), and when the hook runs a step reading the base, the hand-over base
 * its hooks are handed.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readGateSource } from '../ci/local-check-steps.ts'
import { realPathOf } from '../file-system.ts'
import { foldsHookBase, resolveConfiguredBase } from '../gate/gate-base.ts'
import {
	GateConfigError,
	needsBase,
	resolveGateSteps,
	resolveHookSteps,
	validateGateConfig,
} from '../gate/gate-config.ts'
import { DIALECTE_JSON_FILE } from '../gate/step-source.constants.ts'
import { readStepSource } from '../gate/step-source.ts'
import { readCommitHookFiles } from '../git-hooks.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { NO_MANIFEST } from '../package-json.constants.ts'
import {
	HANDOVER_DIALECTE_JSON_REFUSAL,
	HANDOVER_GATE_CONFIG_REFUSAL,
	HANDOVER_MANIFEST_REFUSAL,
} from './handover-gate-scope.constants.ts'

import type { StepSourceRefusal } from '../gate/step-source.types.ts'
import type { Refusal } from '../refusal.types.ts'
import type { HandoverGateScope } from './handover-gate-scope.types.ts'
import type { HandoverFolder } from './handover.types.ts'

/**
 * The gate scope of the hand-over `handover`, read from its repository's package.json: a refusal when that file (else
 * its dialecte.json) cannot be read, the gate config is invalid or a set `dialecte.baseBranch` names no branch; else
 * the hand-over base resolved once on the lots file's HEAD when a gate list holds a scoped step (the base branch's
 * merge-base with it, else the empty tree); whether the hook runs `gate --hook` with a scoped step (`foldsHookBase`:
 * the hook records fold their base then); and, when the full steps hold one (the hook keys with a base then),
 * that base with the real path of the hand-over folder to hand down. A package without a base branch hands nothing
 * down.
 */
export function resolveHandoverGateScope(params: {
	handover: HandoverFolder
}): HandoverGateScope | Refusal {
	const { lotsFile } = params.handover
	const root = lotsFile.repository
	const stepSource = readStepSource(root)
	if ('refusal' in stepSource) {
		const refusal = unreadSourceRefusalOf({ root, source: stepSource })
		// refused before any guard, nothing staged
		if (refusal !== undefined) return { refusal }
	}
	// a repository that declares no step source declares nothing: the commit hook says what it needs
	const packageJson = 'refusal' in stepSource ? NO_MANIFEST : stepSource.packageJson
	try {
		validateGateConfig(packageJson)
	} catch (error) {
		if (error instanceof GateConfigError)
			return { refusal: HANDOVER_GATE_CONFIG_REFUSAL.replace('{message}', () => error.message) }
		throw error
	}
	const base = resolveConfiguredBase({ root, packageJson, head: lotsFile.head })
	// a set dialecte.baseBranch naming no branch: refused before any guard, nothing staged
	if (base !== undefined && 'refusal' in base) return base
	// the hook keys its records with a base whenever a full or hook step reads it: it gets the hand-over's then
	const source = readGateSource({ root, packageJson })
	const handsDown = needsBase([
		...resolveGateSteps({ source, mode: 'full' }),
		...resolveHookSteps({ source }),
	])
	return {
		scoped: foldsHookBase({ source, hookFiles: readCommitHookFiles({ root }) }),
		...(base && { base }),
		// the empty tree is no commit a hook could check: a hook without a base branch finds it by itself
		...(handsDown &&
			base?.source === 'base-branch' && {
				handoverBase: { commit: base.commit, folder: realPathOf(params.handover.folder) },
			}),
	}
}

/**
 * Why the file a repository declares its gate in cannot be read (its package.json, else its dialecte.json), as
 * `handover run` refuses it; undefined when it holds neither: nothing is declared there.
 */
function unreadSourceRefusalOf(params: {
	root: string
	source: StepSourceRefusal
}): string | undefined {
	const { root, source } = params
	if (source.unread !== undefined)
		return fillMessage({
			template: HANDOVER_MANIFEST_REFUSAL,
			values: { problem: source.unread.text },
		})
	return existsSync(join(root, DIALECTE_JSON_FILE))
		? fillMessage({
				template: HANDOVER_DIALECTE_JSON_REFUSAL,
				values: { problem: source.refusal },
			})
		: undefined
}
