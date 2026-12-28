import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'

/** Groups below q/tx/doc/project walked for skills: deep enough for `tx.lifecycle.transplant.deep`. */
export const METHOD_DISCOVERY_DEPTH = 3

export const SUBCOMMAND_NAMES = ['sync', 'generate', 'check', 'changed'] as const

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

/** The dependencies a new worktree's sync skipped, as a note of its start. */
export function skippedDependenciesNote(names: readonly string[]): string {
	return `skills not installed, skipped (nothing removed): ${names.join(', ')} - run npm install, then sync again`
}

/** The synced outputs git still lists: said by the sync and by a start. */
export function notExcludedText(reason: string): string {
	return `the synced files could not be excluded from git: ${reason}`
}
