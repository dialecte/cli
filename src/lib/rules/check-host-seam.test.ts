/**
 * The host-seam rule of the rules check: in the cli package, each breach of the host seam in a judged file is an
 * error, never softened nor silenced; a change to the seam's definition (a production file of the host folder, or
 * a file of the rule) judges the whole tree once. Each case is a whole scratch package, committed, through
 * `checkRules`; the vendors are the cli's own.
 */
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { checkRules } from './check-rules.ts'

import { describe, expect, it } from 'vitest'

import type { HostSeamFindingKind } from '../host/host-seam.types.ts'
import type { RuleFinding } from './check-code-rules.types.ts'

const LAND_FILE = 'src/lib/lot/land.ts'
const VENDOR_LIST_FILE = 'src/lib/host/host-vendors.constants.ts'
const CLI_MANIFEST = { 'package.json': `${JSON.stringify({ name: '@dialecte/cli' })}\n` }
const CORE_MANIFEST = { 'package.json': `${JSON.stringify({ name: '@dialecte/core' })}\n` }

/** A production file spawning the vendor's tool outside its folder: the literal on line 4. */
const TOOL_SPAWN =
	"import { spawnSync } from 'node:child_process'\n\nexport function view() {\n\treturn spawnSync('gh', ['pr', 'view'])\n}\n"
const CLEAN_MODULE = 'export const COUNT = 1\n'
const VENDOR_LIST = 'export const HOST_VENDORS = []\n'

/** What the rule prints for each kind of breach, `{text}` the breaking text: stated here as the rule's words. */
const MESSAGES: Readonly<Record<HostSeamFindingKind, string>> = {
	'tool-literal':
		"the vendor's tool {text} outside its folder: run it through the host adapter (src/lib/host/<vendor>/)",
	'vendor-import':
		"an import of the vendor's folder ({text}) from outside it: go through the generic host files",
	'config-import':
		'a config file importing {text}: the config folder reads of the host only host.constants.ts',
	'noun-identifier':
		"the vendor's change-request noun in the identifier {text}: name it with the host's own words",
	'noun-path':
		"the vendor's change-request noun in the file path {text}: name it with the host's own words",
	'noun-text':
		"the vendor's change-request noun printed in {text}: print the host's noun (HostNouns) instead",
}

type ExpectedBreach = { file: string; line: number; kind: HostSeamFindingKind; text: string }

/** One case of a table: the package's files, the files the change gives, the breaches expected. */
type SeamCase = {
	name: string
	files: Record<string, string>
	given: string[]
	expected: ExpectedBreach[]
}

/** The user's config folders kept out of the run: a fresh folder of the test's own. */
function machineOf(): Record<string, string> {
	return { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') }
}

/** The host-seam findings of a rules run given `given` in a committed scratch package of `files`. */
function hostSeamFindingsOf(params: { files: Record<string, string>; given: string[] }) {
	const root = createScratchRepository(params.files)
	return checkRules({ root, givenFiles: params.given, environment: machineOf() })
		.findings.filter((finding) => finding.rule === 'host-seam')
		.map(projectionOf)
}

function projectionOf(finding: RuleFinding) {
	const { file, line, rule, severity, message } = finding
	return { file, line, rule, severity, message }
}

/** The finding the rule reports for a breach: an error with its kind's message naming the breaking text. */
function findingOf(breach: ExpectedBreach) {
	return {
		file: breach.file,
		line: breach.line,
		rule: 'host-seam',
		severity: 'error',
		message: MESSAGES[breach.kind].replace('{text}', breach.text),
	}
}

describe('host-seam rule: a breach in a judged file', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each<SeamCase>([
		{
			name: 'H-1 a production file spawning the vendor tool',
			files: { ...CLI_MANIFEST, [LAND_FILE]: TOOL_SPAWN },
			given: [LAND_FILE],
			expected: [{ file: LAND_FILE, line: 4, kind: 'tool-literal', text: 'gh' }],
		},
		{
			name: 'H-1k a production file importing a vendor folder',
			files: {
				...CLI_MANIFEST,
				[LAND_FILE]:
					"import { createHost } from '../host/github/github-host.ts'\n\nexport const A = createHost\n",
			},
			given: [LAND_FILE],
			expected: [
				{
					file: LAND_FILE,
					line: 1,
					kind: 'vendor-import',
					text: '../host/github/github-host.ts',
				},
			],
		},
		{
			name: 'H-1k a config file importing a host file other than its constants',
			files: {
				...CLI_MANIFEST,
				'src/lib/config/config-checks.ts':
					"import { HOST_VENDORS } from '../host/host-vendors.constants.ts'\n\nexport const A = HOST_VENDORS\n",
			},
			given: ['src/lib/config/config-checks.ts'],
			expected: [
				{
					file: 'src/lib/config/config-checks.ts',
					line: 1,
					kind: 'config-import',
					text: '../host/host-vendors.constants.ts',
				},
			],
		},
		{
			name: "H-1k an identifier spelling the vendor's change-request noun",
			files: { ...CLI_MANIFEST, [LAND_FILE]: 'export const pullRequestCount = 1\n' },
			given: [LAND_FILE],
			expected: [{ file: LAND_FILE, line: 1, kind: 'noun-identifier', text: 'pullRequestCount' }],
		},
		{
			name: "H-1k a file path holding the vendor's change-request noun",
			files: { ...CLI_MANIFEST, 'src/lib/lot/pull-request.ts': CLEAN_MODULE },
			given: ['src/lib/lot/pull-request.ts'],
			expected: [
				{
					file: 'src/lib/lot/pull-request.ts',
					line: 1,
					kind: 'noun-path',
					text: 'src/lib/lot/pull-request.ts',
				},
			],
		},
		{
			name: "H-1k a printed text holding the vendor's change-request noun",
			files: { ...CLI_MANIFEST, [LAND_FILE]: "export const LINE = 'open the pull request'\n" },
			given: [LAND_FILE],
			expected: [{ file: LAND_FILE, line: 1, kind: 'noun-text', text: 'open the pull request' }],
		},
		{
			name: 'H-2 the same breach in a package that is not the cli',
			files: { ...CORE_MANIFEST, [LAND_FILE]: TOOL_SPAWN },
			given: [LAND_FILE],
			expected: [],
		},
		{
			name: 'H-2b the same breach in a tree with no package manifest',
			files: { [LAND_FILE]: TOOL_SPAWN },
			given: [LAND_FILE],
			expected: [],
		},
		{
			name: 'H-7 a test file of src holding the vendor tool',
			files: {
				...CLI_MANIFEST,
				'src/lib/lot/land.test.ts': "export const ARGV = ['gh', 'pr']\n",
			},
			given: ['src/lib/lot/land.test.ts'],
			expected: [],
		},
		{
			name: "H-8 a test helper whose path and identifier hold the vendor's change-request noun",
			files: {
				...CLI_MANIFEST,
				'test/helpers/pull-request-helper.ts': 'export const pullRequestHelper = 1\n',
			},
			given: ['test/helpers/pull-request-helper.ts'],
			expected: [
				{
					file: 'test/helpers/pull-request-helper.ts',
					line: 1,
					kind: 'noun-path',
					text: 'test/helpers/pull-request-helper.ts',
				},
				{
					file: 'test/helpers/pull-request-helper.ts',
					line: 1,
					kind: 'noun-identifier',
					text: 'pullRequestHelper',
				},
			],
		},
	])('$name', ({ files, given, expected }) => {
		expect(hostSeamFindingsOf({ files, given })).toEqual(expected.map(findingOf))
	})
})

describe(
	'host-seam rule: the change judged, the whole tree once when the seam moves',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		const LAND_BREACH: ExpectedBreach = {
			file: LAND_FILE,
			line: 4,
			kind: 'tool-literal',
			text: 'gh',
		}

		it.each<SeamCase>([
			{
				name: 'H-3 an unchanged breach, a change of no definition file',
				files: { ...CLI_MANIFEST, [LAND_FILE]: TOOL_SPAWN, 'src/lib/lot/other.ts': CLEAN_MODULE },
				given: ['src/lib/lot/other.ts'],
				expected: [],
			},
			{
				name: 'H-4 an unchanged breach, the vendor list changed',
				files: { ...CLI_MANIFEST, [LAND_FILE]: TOOL_SPAWN, [VENDOR_LIST_FILE]: VENDOR_LIST },
				given: [VENDOR_LIST_FILE],
				expected: [LAND_BREACH],
			},
			{
				name: "H-4b an unchanged breach, a file of a vendor's folder changed",
				files: {
					...CLI_MANIFEST,
					[LAND_FILE]: TOOL_SPAWN,
					'src/lib/host/github/github.constants.ts': "export const GH_COMMAND = 'gh'\n",
				},
				given: ['src/lib/host/github/github.constants.ts'],
				expected: [LAND_BREACH],
			},
			{
				name: 'H-4c an unchanged breach, only a test file of the host folder changed',
				files: {
					...CLI_MANIFEST,
					[LAND_FILE]: TOOL_SPAWN,
					'src/lib/host/github/github-host.test.ts': CLEAN_MODULE,
				},
				given: ['src/lib/host/github/github-host.test.ts'],
				expected: [],
			},
			{
				name: 'H-4d an unchanged breach, a file of the rule itself changed',
				files: {
					...CLI_MANIFEST,
					[LAND_FILE]: TOOL_SPAWN,
					'src/lib/rules/check-host-seam.constants.ts': CLEAN_MODULE,
				},
				given: ['src/lib/rules/check-host-seam.constants.ts'],
				expected: [LAND_BREACH],
			},
			{
				name: 'H-2c an unchanged breach in a package that is not the cli, a file of its host folder changed',
				files: { ...CORE_MANIFEST, [LAND_FILE]: TOOL_SPAWN, 'src/lib/host/x.ts': CLEAN_MODULE },
				given: ['src/lib/host/x.ts'],
				expected: [],
			},
			{
				name: 'H-9 the breach file and the vendor list both changed',
				files: { ...CLI_MANIFEST, [LAND_FILE]: TOOL_SPAWN, [VENDOR_LIST_FILE]: VENDOR_LIST },
				given: [LAND_FILE, VENDOR_LIST_FILE],
				expected: [LAND_BREACH],
			},
		])('$name', ({ files, given, expected }) => {
			expect(hostSeamFindingsOf({ files, given })).toEqual(expected.map(findingOf))
		})
	},
)

describe(
	'host-seam rule: never silenced, never softened',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('H-5 an allow comment over the breach → the host-seam error stays, the comment is an invalid-allow', () => {
			const root = createScratchRepository({
				...CLI_MANIFEST,
				[LAND_FILE]:
					"import { spawnSync } from 'node:child_process'\n\nexport function view() {\n\t// dialecte-allow host-seam: the vendor's own call\n\treturn spawnSync('gh', ['pr', 'view'])\n}\n",
			})

			const findings = checkRules({
				root,
				givenFiles: [LAND_FILE],
				environment: machineOf(),
			}).findings

			expect(
				findings
					.filter((finding) => finding.rule === 'host-seam' || finding.rule === 'invalid-allow')
					.map((finding) => ({
						rule: finding.rule,
						severity: finding.severity,
						line: finding.line,
					}))
					.sort((first, second) => first.line - second.line),
			).toEqual([
				{ rule: 'invalid-allow', severity: 'error', line: 4 },
				{ rule: 'host-seam', severity: 'error', line: 5 },
			])
		})

		it('H-6 a breach on a line the change did not add, judged against the base → still an error', () => {
			const root = createScratchRepository({
				...CLI_MANIFEST,
				[LAND_FILE]: "export const TOOL = 'gh'\n",
			})
			writeFiles({
				root,
				files: { [LAND_FILE]: "export const TOOL = 'gh'\nexport const OTHER = 1\n" },
			})

			const findings = checkRules({ root, givenFiles: [], base: 'HEAD', environment: machineOf() })
				.findings.filter((finding) => finding.rule === 'host-seam')
				.map(projectionOf)

			expect(findings).toEqual([
				findingOf({ file: LAND_FILE, line: 1, kind: 'tool-literal', text: 'gh' }),
			])
		})
	},
)
