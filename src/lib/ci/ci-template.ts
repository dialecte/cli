/** The CI template shipped in the package (`templates/ci/`): read, rendered for a package's facts, compared. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { isSiblingCheckout } from '../cli-floor/sibling-checkout.ts'
import { onDiskPathOf } from '../file-system.ts'
import { findPackageFolder } from '../find-package-folder.ts'
import { probeFileAtRef, probeGit, readHeadOrNone } from '../git.ts'
import { YAML_READ_OPTIONS } from '../yaml.constants.ts'
import {
	CI_FOLDER_REFUSALS,
	CI_TEMPLATE_FOLDER,
	CI_TEMPLATE_REFUSALS,
	CLI_INVOCATIONS,
	CLI_SLOT,
	CONDITION_END_PATTERN,
	CONDITION_MARKER_PATTERN,
	CONDITION_START_PATTERN,
	RETIRED_PATHS,
	SELECTED_FILES,
	TEST_CONTRACT_FINDINGS,
	TEST_MODE_INPUT,
	UNFILLED_SLOT_PATTERN,
	WORKFLOWS_FOLDER,
} from './ci-template.constants.ts'

import { parse } from 'yaml'

import type { CiChange, CiFacts, CiFiles, CiPlan, TestContract } from './ci-template.types.ts'

/**
 * The template files by path: those of `root` when it is another checkout of the running cli's repository, so a
 * change is compared with its own template; else the running package's (the cli's own folder, sources or bundle).
 */
export function readCiTemplate(params: { root?: string; runningPackage?: string } = {}): CiFiles {
	const { root, runningPackage = findPackageFolder() } = params
	const judged = root !== undefined && isSiblingCheckout({ root, runningPackage })
	const owner = judged ? root : runningPackage
	const folder = join(owner, CI_TEMPLATE_FOLDER)
	if (!existsSync(folder))
		throw new Error(
			CI_FOLDER_REFUSALS.noFolder.replace('{folder}', CI_TEMPLATE_FOLDER).replace('{root}', owner),
		)
	return new Map(
		filesUnder(folder).map((file) => [
			relative(folder, file).split('\\').join('/'),
			readFileSync(file, 'utf8'),
		]),
	)
}

/** Every file under a folder, dot files included, sorted; a link or any other entry is refused. */
function filesUnder(folder: string): string[] {
	return readdirSync(folder, { withFileTypes: true })
		.flatMap((entry) => {
			const path = join(folder, entry.name)
			if (entry.isDirectory()) return filesUnder(path)
			if (entry.isFile()) return [path]
			throw new Error(CI_FOLDER_REFUSALS.notAFile.replace('{path}', path.split('\\').join('/')))
		})
		.sort()
}

/**
 * Which of `paths` the template held where the checkout `root` left the running cli's HEAD, and, while it merges,
 * where the merged commit did: `held`, the templates this change can have deleted. A path not found held while a git
 * read failed, or a side has no merge base, is `undecided`, never absent.
 */
export function templatePathsAtFork(params: {
	root: string
	runningPackage: string
	paths: readonly string[]
}): { held: string[]; undecided: string[] } {
	const { root, paths } = params
	if (paths.length === 0) return { held: [], undecided: [] }
	const head = readHeadOrNone(params.runningPackage)
	const merging = probeGit({
		root,
		args: ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'],
		noExit: [1],
	})
	const sides = ['HEAD', ...('yes' in merging ? [merging.yes.trim()] : [])]
	const reads = sides.map((side) => mergeBasesOf({ root, side, head }))
	const unread = 'failed' in merging || reads.includes(undefined)
	const bases = reads.flatMap((read) => read ?? [])
	const states = paths.map((path) => {
		const probes = bases.map((ref) =>
			probeFileAtRef({ root, ref, path: `${CI_TEMPLATE_FOLDER}/${path}` }),
		)
		const held = probes.some((probe) => 'yes' in probe)
		const failed = unread || probes.some((probe) => 'failed' in probe)
		return { path, held, undecided: !held && failed }
	})
	return {
		held: states.filter((state) => state.held).map((state) => state.path),
		undecided: states.filter((state) => state.undecided).map((state) => state.path),
	}
}

/**
 * Every merge base of `side` and the commit `head` (`baseBranchMergeBaseOf` answers only one); undefined when there is
 * none or git cannot say.
 */
function mergeBasesOf(params: {
	root: string
	side: string
	head: string | undefined
}): string[] | undefined {
	if (params.head === undefined) return undefined
	const bases = probeGit({
		root: params.root,
		args: ['merge-base', '--all', params.side, params.head],
		noExit: [1],
	})
	return 'yes' in bases ? bases.yes.split('\n').filter(Boolean) : undefined
}

/** The files a package with these facts gets: the selected ones, conditional blocks kept or dropped, slots filled. */
export function renderCiFiles(params: { facts: CiFacts; template: CiFiles }): CiFiles {
	const { facts } = params
	return new Map(
		[...params.template]
			.filter(([path]) => {
				const fact = SELECTED_FILES[path]
				return fact === undefined || facts[fact] === true
			})
			.map(([path, text]) => [path, renderText({ facts, path, text })]),
	)
}

/**
 * A template text for the facts: each `#{{if fact}}` block kept when the fact holds, the cli slot filled. A text
 * this renderer cannot render whole is refused: a change's template may be newer than the running renderer.
 */
function renderText(params: { facts: CiFacts; path: string; text: string }): string {
	const { path } = params
	const rendered = params.text.split('\n').reduce<{
		lines: string[]
		block: { fact: string; kept: boolean } | undefined
	}>(
		function keepLine(state, line) {
			const fact = CONDITION_START_PATTERN.exec(line)?.[1]
			if (fact !== undefined) {
				if (state.block !== undefined)
					throw refusalOf({ path, reason: 'nestedBlock', marker: fact })
				return { lines: state.lines, block: { fact, kept: isFact({ ...params, name: fact }) } }
			}
			if (CONDITION_END_PATTERN.test(line)) {
				if (state.block === undefined)
					throw refusalOf({ path, reason: 'strayEnd', marker: line.trim() })
				return { lines: state.lines, block: undefined }
			}
			if (CONDITION_MARKER_PATTERN.test(line))
				throw refusalOf({ path, reason: 'malformedCondition', marker: line.trim() })
			if (state.block?.kept === false) return state
			return { lines: [...state.lines, line], block: state.block }
		},
		{ lines: [], block: undefined },
	)
	if (rendered.block !== undefined)
		throw refusalOf({ path, reason: 'unclosedBlock', marker: rendered.block.fact })
	const text = rendered.lines.join('\n').split(CLI_SLOT).join(CLI_INVOCATIONS[params.facts.cli])
	const slot = UNFILLED_SLOT_PATTERN.exec(text)?.[0]
	if (slot !== undefined) throw refusalOf({ path, reason: 'unfilledSlot', marker: slot })
	return text
}

/** Whether the fact a condition names holds; a name that is no fact is refused. */
function isFact(params: { facts: CiFacts; path: string; name: string }): boolean {
	const value: unknown = Object.entries(params.facts).find(([key]) => key === params.name)?.[1]
	if (typeof value !== 'boolean')
		throw refusalOf({ path: params.path, reason: 'unknownFact', marker: params.name })
	return value
}

/** The refusal of a template text: the template file, what the renderer met in it, then the route. */
function refusalOf(params: {
	path: string
	reason: Exclude<keyof typeof CI_TEMPLATE_REFUSALS, 'route'>
	marker: string
}): Error {
	const reason = CI_TEMPLATE_REFUSALS[params.reason].replace('{marker}', params.marker)
	return new Error(`${CI_TEMPLATE_FOLDER}/${params.path}: ${reason}; ${CI_TEMPLATE_REFUSALS.route}`)
}

/** The repository's own `_test.yml` text (undefined: missing) against what ci.yml needs of it. */
export function testContractOf(text: string | undefined): TestContract {
	if (text === undefined)
		return { present: false, mode: false, findings: [TEST_CONTRACT_FINDINGS.missing] }
	const workflow = parseYaml(text)
	if (workflow === undefined)
		return { present: true, mode: false, findings: [TEST_CONTRACT_FINDINGS.unreadable] }
	const triggers = recordOf(recordOf(workflow)?.on)
	if (triggers === undefined || !('workflow_call' in triggers))
		return { present: true, mode: false, findings: [TEST_CONTRACT_FINDINGS.noWorkflowCall] }
	const mode = recordOf(recordOf(recordOf(triggers.workflow_call)?.inputs)?.[TEST_MODE_INPUT])
	if (mode === undefined) return { present: true, mode: false, findings: [] }
	if (mode.type === 'string') return { present: true, mode: true, findings: [] }
	return {
		present: true,
		mode: false,
		findings: [TEST_CONTRACT_FINDINGS.modeType.replace('{type}', String(mode.type ?? 'no type'))],
	}
}

/** YAML text parsed, or undefined when it is not YAML. */
function parseYaml(text: string): unknown {
	try {
		return parse(text, YAML_READ_OPTIONS)
	} catch {
		return undefined
	}
}

/** A value as a plain object, or undefined. */
function recordOf(value: unknown): Record<string, unknown> | undefined {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined
}

/**
 * What a sync would change in `root`: each managed path (`managed`: the template's paths and the retired ones) that
 * differs from `wanted`, created, updated or deleted; the workflow files no managed path names are the repository's own.
 * A path that is the same file on disk as a wanted one is never deleted.
 */
export function planCiSync(params: {
	root: string
	wanted: CiFiles
	managed: readonly string[]
}): CiPlan {
	const { root, wanted } = params
	const managed = new Set([...params.managed, ...RETIRED_PATHS, ...wanted.keys()])
	const wantedFiles = new Set([...wanted.keys()].map((path) => onDiskPathOf(join(root, path))))
	const changes = [...managed].sort().flatMap((path): CiChange[] => {
		const file = join(root, path)
		const after = wanted.get(path)
		const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined
		if (after === undefined)
			return before === undefined || wantedFiles.has(onDiskPathOf(file))
				? []
				: [{ kind: 'delete', path }]
		if (before === undefined) return [{ kind: 'create', path, after }]
		return before === after ? [] : [{ kind: 'update', path, before, after }]
	})
	const workflows = join(root, WORKFLOWS_FOLDER)
	const own = existsSync(workflows)
		? readdirSync(workflows, { withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => `${WORKFLOWS_FOLDER}/${entry.name}`)
				.filter((path) => !managed.has(path))
				.sort()
		: []
	return { changes, own }
}
