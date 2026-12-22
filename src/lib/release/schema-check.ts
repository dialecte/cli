/**
 * The check and the writer of the schema type modules: every `src/**\/*.schema.json` has a fresh module in
 * `src/factory/json-schema/generated/`, formatted as the repository formats it.
 */
import {
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'

import { isRecord } from '../../factory/is-record.ts'
import {
	GENERATED_FOLDER,
	SCHEMA_FILE_SUFFIX,
	SCHEMA_TYPE_TARGETS,
} from '../../factory/json-schema/json-schema.constants.ts'
import { schemaShapeFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { schemaTypeModuleOf } from '../../factory/json-schema/schema-types.ts'
import { ownBin } from '../bin.ts'
import { FORMAT_CONFIG_FILE } from '../format.constants.ts'
import { formatFiles } from '../format.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import {
	FIXABLE_FAULT_KINDS,
	FORMAT_FOLDER_PREFIX,
	FORMATTER_FAULTS,
	GENERATED_UNREADABLE,
	NOT_A_SCHEMA_OBJECT,
	OXFMT_PACKAGE,
	SCHEMA_CHECK_REASONS,
} from './schema-check.constants.ts'
import { rootRelativeOf, schemaClashesOf, schemaSourceFilesOf } from './shipped-schemas.ts'

import type { SchemaTypeModule } from '../../factory/json-schema/json-schema.types.ts'
import type {
	DefaultSchemaFormatParams,
	ExpectedModule,
	GeneratedFolder,
	ModuleState,
	PathRead,
	SchemaAnalysis,
	SchemaCheck,
	SchemaCheckFault,
	SchemaCheckFaultKind,
	SchemaCheckParams,
	SchemaFormat,
	SchemaFormatResult,
	SchemaReading,
	SchemaWrite,
} from './schema-check.types.ts'

/** The faults of the generated modules of the package at `root`; writes nothing. */
export function schemaCheckOf(params: SchemaCheckParams): SchemaCheck {
	return checkOf({ faults: analysisOf(params).faults })
}

/**
 * Writes the missing and stale modules and deletes the orphans; on any fault writes and deletes nothing. It writes
 * only after a fault-free check, so no write follows a link. An I/O failure midway (EACCES, ENOSPC) can leave the
 * modules written so far (generated files; the next run repairs them).
 */
export function writeSchemaTypes(params: SchemaCheckParams): SchemaWrite {
	const { root } = params
	const analysis = analysisOf(params)
	const blocking = analysis.faults.filter(function blocksWriting(fault) {
		return !FIXABLE_FAULT_KINDS.some((kind) => kind === fault.kind)
	})
	if (blocking.length) return { ...checkOf({ faults: blocking }), written: [], deleted: [] }
	if (analysis.toWrite.length) mkdirSync(join(root, GENERATED_FOLDER), { recursive: true })
	for (const module of analysis.toWrite) writeFileSync(join(root, module.path), module.text)
	for (const orphan of analysis.orphans) rmSync(join(root, orphan))
	return {
		faults: [],
		lines: [],
		written: analysis.toWrite.map((module) => module.path).sort(),
		deleted: [...analysis.orphans].sort(),
	}
}

/** The formatter that runs the oxfmt at `oxfmtPath` over the files, with the config its folder finds. */
export function defaultSchemaFormatOf(params: DefaultSchemaFormatParams): SchemaFormat {
	const { oxfmtPath } = params
	return function formatWithOxfmt({ root, files }): SchemaFormatResult {
		if (!existsSync(oxfmtPath)) return { ok: false, reason: 'not-found' }
		const config = join(root, FORMAT_CONFIG_FILE)
		const formatted = formatFiles({
			root,
			files: [...files],
			options: { bin: oxfmtPath, ...(existsSync(config) ? { config } : {}) },
		})
		return formatted ? { ok: true } : { ok: false, reason: 'failed' }
	}
}

/** The formatter of the oxfmt the cli declares; a missing one is a failure, never text left as written. */
function declaredSchemaFormat(): SchemaFormat {
	const oxfmtPath = ownBin({ pkg: OXFMT_PACKAGE, binName: OXFMT_PACKAGE })
	return oxfmtPath ? defaultSchemaFormatOf({ oxfmtPath }) : formatterNotFound
}

function formatterNotFound(): SchemaFormatResult {
	return { ok: false, reason: 'not-found' }
}

/** The faults sorted by path then line, each with its line. */
function checkOf(params: { faults: SchemaCheckFault[] }): SchemaCheck {
	const lined = params.faults
		.map((fault) => ({ fault, line: lineOf({ fault }) }))
		.sort(byPathThenLine)
	return { faults: lined.map((entry) => entry.fault), lines: lined.map((entry) => entry.line) }
}

/** Code-unit order of the path, then of the line (a newline sorts below every character a path or line holds). */
function byPathThenLine(
	left: { fault: SchemaCheckFault; line: string },
	right: { fault: SchemaCheckFault; line: string },
): number {
	const [leftKey, rightKey] = [
		`${left.fault.path}\n${left.line}`,
		`${right.fault.path}\n${right.line}`,
	]
	if (leftKey === rightKey) return 0
	return leftKey < rightKey ? -1 : 1
}

/** `<path>: <reason>`; a basename clash is the shipped-schema refusal itself, which names both paths. */
function lineOf(params: { fault: SchemaCheckFault }): string {
	const { fault } = params
	if (fault.kind === 'clash' && fault.detail !== undefined) return fault.detail
	const reasons: Partial<Record<SchemaCheckFaultKind, string>> = SCHEMA_CHECK_REASONS
	return `${fault.path}: ${fault.detail ?? reasons[fault.kind] ?? fault.kind}`
}

/** Every fault of the package at `root`, and what the writer would write and delete. */
function analysisOf(params: SchemaCheckParams): SchemaAnalysis {
	const { root, format = declaredSchemaFormat() } = params
	const reading = readingOf({ root })
	const generated = generatedOf({ reading })
	const listed = generatedFolderOf({ root, stems: reading.stems })
	// a folder that cannot be read, or is no folder, is its one fault: none of its modules is judged
	if (listed.state === 'blocked')
		return {
			faults: [...reading.faults, ...generated.faults, listed.fault],
			toWrite: [],
			orphans: [],
		}
	const faults = [...reading.faults, ...generated.faults, ...listed.faults]
	const formatted = formattedOf({ root, modules: generated.modules, format })
	if (!formatted.ok)
		return {
			faults: [
				...faults,
				{ kind: 'formatter', path: GENERATED_FOLDER, detail: FORMATTER_FAULTS[formatted.reason] },
			],
			toWrite: [],
			orphans: [],
		}
	const judged = formatted.modules.map(function judgedOf(module) {
		return { module, state: moduleStateOf({ root, path: module.path, listed }) }
	})
	const toWrite = judged
		.filter(({ module, state }) => state.state === 'absent' || isStale({ module, state }))
		.map(({ module }) => module)
	const moduleFaults = judged.flatMap(function moduleFaultsOf({
		module,
		state,
	}): SchemaCheckFault[] {
		if (state.state === 'absent') return [{ kind: 'missing', path: module.path }]
		if (state.state === 'unreadable')
			return [unreadableFaultOf({ path: module.path, code: state.code })]
		return isStale({ module, state }) ? [{ kind: 'stale', path: module.path }] : []
	})
	const orphanFaults = listed.orphans.map((path): SchemaCheckFault => ({ kind: 'orphan', path }))
	return {
		faults: [...faults, ...moduleFaults, ...orphanFaults],
		toWrite,
		orphans: listed.orphans,
	}
}

/**
 * The generated module at `path` as the listing found it: absent when not listed, faulted (never read) when the
 * listing already faulted it (stray, unreadable status), else its read text, or why it cannot be read.
 */
function moduleStateOf(params: {
	root: string
	path: string
	listed: Extract<GeneratedFolder, { state: 'listed' }>
}): ModuleState {
	const { root, path, listed } = params
	if (listed.faulted.includes(path)) return { state: 'faulted' }
	if (!listed.modules.includes(path)) return { state: 'absent' }
	return readOf({ read: () => checkedOutTextOf({ file: join(root, path) }) })
}

/** The text of `file` with CRLF line endings read as LF: a checkout that converts line endings holds the same module. */
function checkedOutTextOf(params: { file: string }): string {
	return readFileSync(params.file, 'utf8').replaceAll('\r\n', '\n')
}

/** Whether the module's read text differs from the expected one. */
function isStale(params: { module: ExpectedModule; state: ModuleState }): boolean {
	return params.state.state === 'present' && params.state.value !== params.module.text
}

/** The schemas of the package: read, parsed, checked against the subset; a clash, a read or a parse fault each. */
function readingOf(params: { root: string }): SchemaReading {
	const { root } = params
	const files = schemaSourceFilesOf({ root })
	const clashes = schemaClashesOf({ root, files })
	const clashing = new Set(
		clashes.flatMap((clash) => [basename(clash.first), basename(clash.second)]),
	)
	const clashFaults = clashes.map((clash): SchemaCheckFault => ({
		kind: 'clash',
		path: clash.first,
		detail: clash.text,
	}))
	const parsed = files
		.filter((file) => !clashing.has(basename(file)))
		.map(function parsedOf(file) {
			return { label: basename(file), path: rootRelativeOf({ root, file }), ...schemaAt({ file }) }
		})
	const readFaults = parsed.flatMap(function readFault(entry): SchemaCheckFault[] {
		return entry.ok ? [] : [{ path: entry.path, ...entry.fault }]
	})
	const readable = parsed.flatMap((entry) => (entry.ok ? [{ ...entry, schema: entry.schema }] : []))
	const schemas = Object.fromEntries(readable.map((entry) => [entry.label, entry.schema]))
	const pathOf = Object.fromEntries(parsed.map((entry) => [entry.label, entry.path]))
	const idFaults = readable
		.filter((entry) => entry.schema.$id !== entry.label)
		.map((entry): SchemaCheckFault => ({ kind: 'id', path: entry.path }))
	const shapeFaults = schemaShapeFaultsOf({ schemas }).map((fault): SchemaCheckFault => ({
		kind: 'schema',
		path: pathOf[fault.schema] ?? fault.schema,
		detail: `${fault.pointer}: ${fault.cause}`,
	}))
	const broken = new Set(shapeFaults.map((fault) => fault.path))
	return {
		faults: [...clashFaults, ...readFaults, ...idFaults, ...shapeFaults],
		schemas,
		healthy: readable.filter((entry) => !broken.has(entry.path)).map((entry) => entry.label),
		stems: files.map((file) => stemOf({ basename: basename(file) })),
		pathOf,
	}
}

function stemOf(params: { basename: string }): string {
	return params.basename.slice(0, -SCHEMA_FILE_SUFFIX.length)
}

/** The schema in `file`, or why it cannot be one. */
function schemaAt(params: {
	file: string
}):
	| { ok: true; schema: Record<string, unknown> }
	| { ok: false; fault: Pick<SchemaCheckFault, 'kind' | 'detail'> } {
	const text = readTextOf({ file: params.file })
	if (text === undefined) return { ok: false, fault: { kind: 'unreadable' } }
	const value = parsedJsonOf({ text })
	if (!value.ok) return { ok: false, fault: { kind: 'not-json' } }
	if (!isRecord(value.value))
		return { ok: false, fault: { kind: 'schema', detail: NOT_A_SCHEMA_OBJECT } }
	return { ok: true, schema: value.value }
}

function readTextOf(params: { file: string }): string | undefined {
	try {
		return readFileSync(params.file, 'utf8')
	} catch {
		return undefined
	}
}

function parsedJsonOf(params: { text: string }): { ok: true; value: unknown } | { ok: false } {
	try {
		return { ok: true, value: JSON.parse(params.text) }
	} catch {
		return { ok: false }
	}
}

/** The source module of each healthy schema, unformatted; a generated-name clash is a fault instead. */
function generatedOf(params: { reading: SchemaReading }): {
	faults: SchemaCheckFault[]
	modules: SchemaTypeModule[]
} {
	const { reading } = params
	const results = reading.healthy.map(function moduleOf(label) {
		return {
			label,
			result: schemaTypeModuleOf({ basename: label, schemas: reading.schemas, target: 'source' }),
		}
	})
	return {
		faults: results.flatMap(({ label, result }): SchemaCheckFault[] =>
			result.ok ? [] : [{ kind: 'name-clash', path: reading.pathOf[label], detail: result.clash }],
		),
		modules: results.flatMap(({ result }) => (result.ok ? [result.module] : [])),
	}
}

/**
 * One raw read of the generated folder or of an entry of it: absent only when nothing is there (ENOENT); any other
 * error is kept with its code, so the caller faults instead of reading an unreadable path as missing or crashing.
 */
function readOf<Value>(params: { read: () => Value }): PathRead<Value> {
	try {
		return { state: 'present', value: params.read() }
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code ?? 'unknown'
		return code === 'ENOENT' ? { state: 'absent' } : { state: 'unreadable', code }
	}
}

/** The fault of a path under the generated folder that cannot be read, naming the error code. */
function unreadableFaultOf(params: { path: string; code: string }): SchemaCheckFault {
	return {
		kind: 'unreadable',
		path: params.path,
		detail: GENERATED_UNREADABLE.replace('{code}', params.code),
	}
}

/**
 * The generated folder, read once with links never followed: blocked (its one fault) when it cannot be read or is no
 * folder; else its entries: a non-regular entry or a non-module is stray, an entry whose status cannot be read is
 * unreadable (both never read), a module of no schema file an orphan. An absent folder lists nothing.
 */
function generatedFolderOf(params: { root: string; stems: string[] }): GeneratedFolder {
	const { root, stems } = params
	const folder = join(root, GENERATED_FOLDER)
	const status = readOf({ read: () => lstatSync(folder) })
	if (status.state === 'unreadable')
		return {
			state: 'blocked',
			fault: unreadableFaultOf({ path: GENERATED_FOLDER, code: status.code }),
		}
	if (status.state === 'present' && !status.value.isDirectory())
		return { state: 'blocked', fault: { kind: 'stray', path: GENERATED_FOLDER } }
	const listing =
		status.state === 'absent'
			? { state: 'absent' as const }
			: readOf({ read: () => readdirSync(folder) })
	if (listing.state === 'unreadable')
		return {
			state: 'blocked',
			fault: unreadableFaultOf({ path: GENERATED_FOLDER, code: listing.code }),
		}
	const suffix = SCHEMA_TYPE_TARGETS.source.fileSuffix
	const entries = (listing.state === 'present' ? [...listing.value].sort() : []).map(
		function entryOf(name) {
			const entry = readOf({ read: () => lstatSync(join(folder, name)) })
			return { name, path: `${GENERATED_FOLDER}/${name}`, entry }
		},
	)
	const faults = entries.flatMap(function entryFaultsOf({ name, path, entry }): SchemaCheckFault[] {
		if (entry.state === 'unreadable') return [unreadableFaultOf({ path, code: entry.code })]
		if (entry.state === 'present' && !(entry.value.isFile() && name.endsWith(suffix)))
			return [{ kind: 'stray', path }]
		return []
	})
	const modules = entries.filter(
		({ name, entry }) => entry.state === 'present' && entry.value.isFile() && name.endsWith(suffix),
	)
	return {
		state: 'listed',
		faults,
		faulted: faults.map((fault) => fault.path),
		modules: modules.map(({ path }) => path),
		orphans: modules
			.filter(({ name }) => !stems.includes(name.slice(0, -suffix.length)))
			.map(({ path }) => path),
	}
}

/**
 * The modules as the formatter writes them, formatted in a scratch folder of their own (the formatter is still
 * handed `root`, so its config applies as it would to the written modules), removed after.
 */
function formattedOf(params: {
	root: string
	modules: SchemaTypeModule[]
	format: SchemaFormat
}): { ok: true; modules: ExpectedModule[] } | { ok: false; reason: 'failed' | 'not-found' } {
	const { root, modules, format } = params
	if (!modules.length) return { ok: true, modules: [] }
	const folder = makeScratchFolder({ purpose: FORMAT_FOLDER_PREFIX, cwd: root })
	try {
		const files = modules.map(function writtenOf(module) {
			const file = join(folder, basename(module.path))
			writeFileSync(file, module.text)
			return file
		})
		const result = format({ root, files })
		if (!result.ok) return result
		return {
			ok: true,
			modules: modules.map((module, index) => ({
				path: module.path,
				text: readFileSync(files[index], 'utf8'),
			})),
		}
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}
