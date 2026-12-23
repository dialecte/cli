/** The help definition of `dialecte run`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte run`: its help entry. */
export const RUN_DEFINITION = defineCommand({
	name: 'run',
	entry: {
		family: 'Use',
		summary:
			'Run a script against an in-memory project of the installed dialecte; one structured outcome',
		usage: [
			'dialecte run <script.ts> [--in <file>] [--out <file>] [--prepare] [--expect <file>]',
			'dialecte run <script.ts> [--seed <n>] [--now <iso>] [--package <name>] [--timeout <ms>] [--json]',
		],
		notes: [
			"the script's default export gets { project, doc, documentId, dialecte, helpers, utils }; ids seeded",
			'--prepare - stages the first transaction and commits nothing',
			'--expect - checks a JSON array of { tag, where?, under?, count? }',
			"Node 22.18+: .ts scripts run through Node's built-in type stripping",
		],
		exitCodes: ['1  the script failed or an expectation was not met'],
		example: 'dialecte run add-part.ts --in assembly.xml --expect expected.json',
	},
})
