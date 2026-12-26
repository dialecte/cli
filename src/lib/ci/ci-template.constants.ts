/** The CI template shipped in the package: where it lives, its slots, and the paths it manages. */
import type { CiFacts, CliInvocation } from './ci-template.types.ts'

/** The template's folder, relative to the cli's package root (shipped through package.json `files`). */
export const CI_TEMPLATE_FOLDER = 'templates/ci'

/** The slot a workflow runs the cli through: a plain YAML word, so the template stays YAML a formatter reads. */
export const CLI_SLOT = '__dialecte_cli__'

/**
 * How a workflow runs the cli: the cli's own package from its sources, any other the installed devDependency only
 * (`--no-install`: npx never fetches a package of that name from the registry).
 */
export const CLI_INVOCATIONS: Readonly<Record<CliInvocation, string>> = {
	source: 'node src/cli.ts',
	installed: 'npx --no-install dialecte',
}

/** A line opening a block kept only when the fact it names holds: `#{{if docs}}`, indented as the formatter puts it. */
export const CONDITION_START_PATTERN = /^\s*#\{\{if (\w+)\}\}$/

/** The line closing a conditional block, indented as the formatter puts it. */
export const CONDITION_END_PATTERN = /^\s*#\{\{end\}\}$/

/** A line matching this is a condition line: one the two patterns above do not read is refused. */
export const CONDITION_MARKER_PATTERN = /#\s*\{\{/

/** A slot still in a rendered text: the running renderer does not know it. */
export const UNFILLED_SLOT_PATTERN = /__[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*__/

/** Why the running renderer refuses a template text, each said with the route a change takes. */
export const CI_TEMPLATE_REFUSALS = {
	unknownFact: 'the CI template names no fact {marker} in a condition',
	unfilledSlot: 'the CI template holds a slot left unfilled: {marker}',
	malformedCondition: 'the CI template holds a condition line that reads as none: {marker}',
	unclosedBlock: 'the CI template never closes the block of {marker}',
	nestedBlock: 'the CI template opens the block of {marker} inside another block',
	strayEnd: 'the CI template closes a block with none open: {marker}',
	route:
		'a template needing a new renderer form takes two changes: the renderer first, then the template',
} as const

/** A copy at a path only the running cli's template has, when git cannot say whether the change deleted it. */
export const CI_UNDECIDED_LINE =
	'ci: {path} is left as it is: no merge base with main says whether this change deleted its template'

/** Why a template folder cannot be read. */
export const CI_FOLDER_REFUSALS = {
	noFolder: 'no {folder} folder in {root}: restore it, the CI files are compared with it',
	notAFile: '{path} is neither a regular file nor a folder: a CI template holds only those',
} as const

/** The template files a fact selects: absent from the package when the fact does not hold. */
export const SELECTED_FILES: Readonly<Record<string, keyof CiFacts>> = {
	'.github/workflows/_type-perf.yml': 'typePerf',
	'.github/workflows/_docs.yml': 'docs',
}

/** Files of the flow before the template: sync deletes them. */
export const RETIRED_PATHS: readonly string[] = [
	'.github/workflows/_lint.yml',
	'.github/workflows/pr.yml',
]

/** Where the workflow files live: a file there the template does not manage is the repository's own. */
export const WORKFLOWS_FOLDER = '.github/workflows'

/** The repository's own test workflow, which ci.yml calls. */
export const OWN_TEST_PATH = '.github/workflows/_test.yml'

/** The input of the own test workflow that ci.yml passes `pr` or `full` to, when the workflow takes it. */
export const TEST_MODE_INPUT = 'mode'

/** The package.json facts the template reads. */
export const PACKAGE_FACTS = {
	buildScript: 'build',
	typePerfScript: 'type-bench:check',
	docsScript: 'doc:build',
	skillsCheckScript: 'skills:check',
	playwrightDependency: 'playwright',
} as const

/** What the own test workflow can lack. */
export const TEST_CONTRACT_FINDINGS = {
	missing: 'is missing: the repository owns its tests, ci.yml calls it',
	unreadable: 'is no readable YAML',
	noWorkflowCall: 'has no workflow_call trigger: ci.yml calls it',
	modeType: 'its mode input takes {type}: ci.yml passes the string pr or full',
} as const

/** Why the template cannot be rendered for a package. */
export const CI_FACTS_REFUSALS = {
	noPackage: 'no package.json here: run it in a package root',
	noName: 'package.json has no name',
	noBuild: 'package.json has no build script: publish.yml builds the package',
} as const

/** Lines of context around each change of a unified diff. */
export const DIFF_CONTEXT = 2
