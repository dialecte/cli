/** The help definition of `dialecte inbox`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte inbox`: its help entry. */
export const INBOX_DEFINITION = defineCommand({
	name: 'inbox',
	entry: {
		family: 'Grow',
		summary:
			'What waits on someone across every lot store: health findings, questions for a person, questions for a caller, ready hand-overs, failed lots',
		usage: ['dialecte inbox [--repository <name>] [--simulated] [--json]'],
		notes: [
			'reads every store of the store list and the store of the current folder, and the cli scratch folders of the temporary folder, files only: first one line per health finding, red first (duplicate work, landing time and slow worktree adds of the last 24 hours; stalled runs, idle worktrees and leaked scratch folders as they are now), <✗|!> health  <repository>[  <lot>]  <rule>: <finding>  next: <command>; a red finding waits, an amber one is listed only',
			'then one line per waiting lot (one per open question), grouped person, caller, ready, failed and by index, each with its exact next command; then working <n> · simulated <m>; a lot whose records do not read is a damaged line',
			'--repository - the lots and the health findings of the repository folder of that name only (the basename, exactly), the counts too; the health of no other repository and no scratch folder is read',
			'--simulated - the simulated lots that wait are listed in their groups (they are only counted without it)',
			'--json - { waiting: the status of each waiting lot, working, simulated, damaged, skipped: the stores not read (only when one is), health: the findings (empty when none) }',
		],
		exitCodes: ['1  no lot waits, no lot is damaged and no health finding is red'],
		example: 'dialecte inbox --repository scl',
	},
})
