/** The help definition of `dialecte skills`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte skills`: its help entry. */
export const SKILLS_DEFINITION = defineCommand({
	name: 'skills',
	entry: {
		family: 'Workspace',
		summary: 'Agent skills shipped in skills/<name>/: sync | generate | check | changed',
		usage: [
			'dialecte skills sync [--agent claude,copilot,agents] [--copy] [--from <workspace>] [--contributing | --no-contributing] [--vendor <id>] [--no-session-check] [--agents-file | --no-agents-file]',
			'dialecte skills generate [zero-config flags]',
			'dialecte skills check [--workspace <dir>] [zero-config flags]',
			'dialecte skills changed [--base <ref>]',
		],
		notes: [
			'sync - install the consumer skills of your dependencies (or of local checkouts) for your agents; --contributing adds the contributor skills, remembered until --no-contributing; remembers the model vendor; with the contributor skills, a doctor --brief session-start check in AGENTS.md and the station agents (--no-session-check leaves the check out); a missing AGENTS.md is created only on a yes or with --agents-file, the section is never removed, and --no-agents-file leaves AGENTS.md alone',
			'generate - rewrite the generated blocks (verb map, method index, hook files) from the source',
			'check - fail on a cited API / path / npm script / cli invocation that does not exist, or a stale block',
			'changed - per skill, hand-written change (evals due) or generated blocks only',
			"in a linked worktree of the cli's own repository, check judges commands and stations by that worktree's doc/commands/surface.json, or by the running cli's own lists when that file is absent or unreadable",
		],
		exitCodes: [],
		example: 'dialecte skills sync --agent claude',
	},
})
