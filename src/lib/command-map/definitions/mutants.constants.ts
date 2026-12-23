/** The help definition of `dialecte mutants`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte mutants`: its help entry. */
export const MUTANTS_DEFINITION = defineCommand({
	name: 'mutants',
	entry: {
		family: 'Check',
		summary: 'Mutation testing of the declared scope; survivors tracked until handled',
		usage: [
			'dialecte mutants run [--mode changed|audit] [--base <ref>]',
			'dialecte mutants status [--json]',
			'dialecte mutants schedule <follow-up> <key>... | schedule <follow-up> --all-new [--json]',
			'dialecte mutants abandon <run id> [--json]',
			'dialecte mutants migrate [--json]',
			'dialecte mutants judge [--file <file>] [--json]',
			'dialecte mutants record (--key <key>... | --file <file>) --family <family> --reason <text> [--removable] [--json]',
			'dialecte mutants drop <run id> [--json]',
		],
		notes: [
			'run - Stryker on package.json "dialecte": { "mutation" }; changed = the scope lines changed since the merge base, audit = the whole scope; without --mode the lot\'s switch decides',
			'status - running runs with their age, died runs, new survivors by lot, scheduled by follow-up',
			'judge - per file, the new survivors with the code around each, its covering tests, a family guess',
			'record - writes .dialecte/mutation-records.json, then moves the survivors to recorded',
		],
		exitCodes: ['1  run: only when Stryker fails, never on survivors'],
		example: 'dialecte mutants run --mode changed',
	},
})
