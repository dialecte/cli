/** The help definition of `dialecte ci`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte ci`: its help entry. */
export const CI_DEFINITION = defineCommand({
	name: 'ci',
	entry: {
		family: 'Check',
		summary:
			'The CI files shipped as a template: write them into the package, report drift, run the publish guard',
		usage: ['dialecte ci sync [--dry-run]', 'dialecte ci check', 'dialecte ci publish-decision'],
		notes: [
			'the template: the workflows (ci.yml, publish.yml and their reusables), .github/pull_request_template.md, .nvmrc and changes/.gitkeep; ci.yml selects its jobs from package.json: type-perf with a type-bench:check script (its bench step handed the base the change goes onto in DIALECTE_CHANGE_BASE: the base sha of the merge queue, else HEAD^1, skipped on a dispatch), docs with a doc:build script, the Playwright install with a playwright dependency, the npm run skills:check step of the check job with a skills:check script; the check job always runs rules --base of the cli over the change (the base sha of the merge queue, else HEAD^1, skipped on a dispatch), where --no-verify cannot skip it; a build script is required (publish.yml builds the package)',
			'the repository owns .github/workflows/_test.yml (ci.yml calls it: a workflow_call trigger; a mode input of type string gets pr on a `pull_request` run, full in the merge queue) and every other workflow file the template does not name; they are listed, never written',
			'sync - writes what differs from the template, deletes the retired files (pr.yml, _lint.yml) and the reusables no job of the package calls; an update prints its diff; a second run is in step; --dry-run writes nothing',
			"check - the same comparison, read-only: each drifted file with its diff, then the fix; the template's _check.yml runs it on every `pull_request` run",
			"ignore lines - sync adds to .gitignore each line the cli needs that it lacks, under one comment (/.dialecterc.local*, a person's own settings); check reports a missing one; the rest of the file is never changed",
			"publish-decision - the publish guard of the push to main (BEFORE, GITHUB_OUTPUT): publish above npm's latest, a pre-release under next, a missing release tag pushed alone, a failed npm query refused",
			'publish.yml keeps its name and its push trigger: npm trusted publishing names the file',
			"in a linked worktree of the cli's own repository, check and sync compare with and write from that worktree's template",
		],
		exitCodes: [
			'1  sync: the own _test.yml is missing or breaks the contract (the managed files are written); check: drift or a broken contract; publish-decision: refused, or BEFORE, GITHUB_OUTPUT, package.json or git failed',
			'2  usage, no package.json, a package.json with no name or no build script',
		],
		example: 'dialecte ci sync --dry-run',
	},
})
