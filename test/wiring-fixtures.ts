/**
 * Whole fixtures of the wiring sites table (WIR-1): a whole plan (the design's markdown) with its table, a whole
 * brief, one real repository for the base reads. The raw text of a cell is given as it is written, so a case can
 * hold a malformed cell.
 */
import { PLAN_FILE, PLAN_WITHOUT_WIRING_TEXT } from './brief-workspace.constants.ts'
import { briefWith, createBriefWorkspace, writeBriefFile } from './brief-workspace.ts'
import { git, writeFiles } from './scratch-repository.ts'
import {
	WIRING_FILE,
	WIRING_HEADER,
	WIRING_HEADING,
	WIRING_SEPARATOR,
	WIRING_SITE,
	WIRING_STEP_ONE,
} from './wiring-fixtures.constants.ts'

import type { BriefWorkspace } from './brief-workspace.types.ts'
import type { WiringCells } from './wiring-fixtures.types.ts'

/** A valid row of the brief's step 1 binding `subscribe`, `overrides` replacing cells as written. */
export function wiringRowOf(overrides: Partial<WiringCells> = {}): string {
	const cells: WiringCells = {
		site: `\`${WIRING_SITE}\``,
		file: `\`${WIRING_FILE}\``,
		step: '1',
		bound: 'row',
		oldExport: '-',
		note: 'the caller',
		...overrides,
	}
	return `| ${cells.site} | ${cells.file} | ${cells.step} | ${cells.bound} | ${cells.oldExport} | ${cells.note} |`
}

/**
 * The lines of one table section: the heading, a blank line, the header, the separator, the rows. A `null` heading,
 * header or separator is left out.
 */
export function wiringSectionOf(
	params: {
		rows?: string[]
		heading?: string | null
		header?: string | null
		separator?: string | null
	} = {},
): string[] {
	const heading = params.heading === undefined ? WIRING_HEADING : params.heading
	const header = params.header === undefined ? WIRING_HEADER : params.header
	const separator = params.separator === undefined ? WIRING_SEPARATOR : params.separator
	return [
		...(heading === null ? [] : [heading, '']),
		...(header === null ? [] : [header]),
		...(separator === null ? [] : [separator]),
		...(params.rows ?? [wiringRowOf()]),
	]
}

/** The whole plan: the two step headings, a blank line, then `sections` (lines) written as they are. */
export function wiringPlanOf(params: { sections?: string[] } = {}): string {
	const sections = params.sections ?? wiringSectionOf()
	return sections.length === 0
		? PLAN_WITHOUT_WIRING_TEXT
		: `${PLAN_WITHOUT_WIRING_TEXT}\n${sections.join('\n')}\n`
}

/** The 1-based line of the `nth` line of `text` holding `marker`; throws when there is none (a broken case). */
export function lineOfMarker(params: { text: string; marker: string; nth?: number }): number {
	const wanted = params.nth ?? 1
	let seen = 0
	const lines = params.text.split('\n')
	for (const [index, line] of lines.entries()) {
		if (!line.includes(params.marker)) continue
		seen += 1
		if (seen === wanted) return index + 1
	}
	throw new Error(`no line ${wanted} holds "${params.marker}"`)
}

/** The valid brief (step 1 only), `overrides` applied (a key given as `undefined` is left out). */
export function wiringBriefOf(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return briefWith({ steps: [WIRING_STEP_ONE], ...overrides })
}

/**
 * A workspace holding the whole plan and the whole brief on disk, over a real repository whose base declares
 * `subscribe` (and the `files` given, committed on `main`). The caller restores the environment (`vi.unstubAllEnvs`).
 */
export function createWiringWorkspace(
	params: {
		plan?: string
		brief?: Record<string, unknown>
		files?: Record<string, string>
	} = {},
): { workspace: BriefWorkspace; briefPath: string } {
	const workspace = createBriefWorkspace()
	writeFiles({
		root: workspace.briefFolder,
		files: { [PLAN_FILE]: params.plan ?? wiringPlanOf() },
	})
	if (params.files !== undefined) {
		writeFiles({ root: workspace.repository, files: params.files })
		git({ root: workspace.repository, args: ['add', '-A'] })
		git({ root: workspace.repository, args: ['commit', '-q', '-m', 'chore: more files'] })
	}
	const briefPath = writeBriefFile({ workspace, brief: params.brief ?? wiringBriefOf() })
	return { workspace, briefPath }
}
