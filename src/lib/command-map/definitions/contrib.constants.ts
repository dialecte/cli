/** The help definition of `dialecte contrib`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte contrib`: its help entry. */
export const CONTRIB_DEFINITION = defineCommand({
	name: 'contrib',
	entry: {
		family: 'Check',
		summary: 'The contributor checks of a dialecte package (profile contributor)',
		usage: ['dialecte contrib [--no-reuse] [--json]'],
		notes: [
			'tree-moved - a contrib run whose tree moved while its steps ran writes no record (as the commit hook does) and exits 1 with the tree moved during the run: contrib judged <state>, the tree is <state>; nothing was recorded; run it again',
			'after gate --full and before handover: rules on the changed files (against the base of the lot, the order the rules step of the gate shares: the lot base of the store lot read from git (its fork point, never the base recorded at its start), else the merge-base with the base branch, as the rules step of the gate takes it, else the last release tag <name>@v<version>, every error kept without any; a rehearsal against the tip its last merge lot merges, else the gate base of the repository at the HEAD of the lots file: an error on a line the base holds is a warning; the base-aware rules are not run there, its note says so: base-aware rules not run here (dialecte rules runs them)), the "dialecte": { "contrib": { "steps" } } (default: npm run doc:build with the generatedDocs restored, npm run type-bench:check), the type-bench step alone handed the base of the change in DIALECTE_CHANGE_BASE (the base of the rules row when it is a commit; a rehearsal hands the tip its last merge lot merges, else the lot base of its repository, and with neither does not run that step), npm run type-narrowing when the package has that script and no step runs it (a skip line when it lacks it), no dependency named by a local folder, the mutation line when a scope is declared',
			"the changelog row (after rules): first the released CHANGELOG.md sections, on every run, changed by the lot or not (a merge brings them): a section altered against the base branch and where the change left it fails the row, naming it (rules: released-changelog); the record is keyed on the base's and the merge-base's CHANGELOG.md, so a release on main runs the row again; then in a package keeping changes/, a change that edits README.md, a page under doc/ or a file the package lists in dialecte.changelog.asking (a folder ends in /; the cli lists its command map) adds a changelog fragment changes/<lot>.md, or a no-entry note changes/<lot>.none.md saying why; else it fails naming the file",
			'a step a green record of this tree and install (a gate --full, or a gate --release) passed with the same command is not run again; its row names the mode of the record that answered; --no-reuse runs every row',
			'a step whose run is npm run <script> the package lacks is not wired: it fails, default or declared; then no row runs, the others read not run: a step of the list is not wired; "dialecte": { "contrib": { "skip": { "<default step>": "<reason>" } } } (dialecte.contrib.skip) opts a default step out, a warning with its reason',
		],
		exitCodes: ['2  refused in a consumer (nothing written)'],
		example: 'dialecte contrib',
	},
})
