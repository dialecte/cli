import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'

/** Groups below q/tx/doc/project walked for skills: deep enough for `tx.lifecycle.transplant.deep`. */
export const METHOD_DISCOVERY_DEPTH = 3

export const SUBCOMMAND_NAMES = ['sync', 'generate', 'check', 'changed'] as const

/** The options of `skills sync`; any other `--` word is refused. */
export const SYNC_OPTIONS: readonly string[] = [
	'--agent',
	'--copy',
	'--from',
	'--contributing',
	'--no-contributing',
	'--vendor',
	'--agents-file',
	'--no-agents-file',
]

/** `skills sync` with an option it does not know. */
export function unknownOptionRefusal(option: string): string {
	return `skills sync: unknown option ${option} (known: ${SYNC_OPTIONS.join(', ')})`
}

/** `skills sync --agents-file --no-agents-file`. */
export const AGENTS_FILE_FLAGS_REFUSAL =
	'skills sync: --agents-file and --no-agents-file exclude each other'

/** `skills sync --no-contributing` in a contributor, whose profile always installs the contributor skills. */
export const CONTRIBUTOR_SYNC_REFUSAL =
	'skills sync: the contributor profile installs the contributor skills'

/** `skills sync`: a copy left out because another origin ships the same name. */
export function ignoredSkillLine(params: { origin: string; name: string }): string {
	return `ignored: ${params.origin} also ships ${params.name}; the cli's copy is used`
}

/** `skills sync`: the running cli supplies skills no installed package ships, so the whole sync copies. */
export function copiedNotLinkedLine(params: { names: string[] }): string {
	return `copied, not linked: the running ${CLI_PACKAGE} supplies ${params.names.join(', ')} (no installed package ships them); the whole sync is in copy mode`
}
