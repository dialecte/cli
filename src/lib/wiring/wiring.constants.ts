import type { WiringColumn, WiringNoneReason } from './wiring.types.ts'

/** The heading line of the table, exactly. */
export const WIRING_HEADING = '## Wiring sites'

/** The six columns, in order. */
export const WIRING_COLUMNS: readonly WiringColumn[] = [
	'Site',
	'File',
	'Step',
	'Bound',
	'Old export',
	'Note',
]

/** The header line the table opens with. */
export const WIRING_HEADER = `| ${WIRING_COLUMNS.join(' | ')} |`

/** The separator row under the header. */
export const WIRING_SEPARATOR_PATTERN = /^\|[\s|:-]+$/

/** Cells before the Note: the Note is the rest of the line after them. */
export const WIRING_CELLS_BEFORE_NOTE = 5

/** The cell value of a row that binds no site, and the empty cell. */
export const WIRING_NONE_SITE = 'none'
export const WIRING_DASH = '-'
export const WIRING_OUT = 'out'

/** The cell forms. */
export const WIRING_SITE_PATTERN = /^`([\p{L}_$][\p{L}\p{N}_$]*)`$/u
export const WIRING_FILE_PATTERN = /^`([^`\s]+)`$/
export const WIRING_STEP_PATTERN = /^(?:([a-z0-9][a-z0-9-]*):)?([1-9]\d*|out)$/
export const WIRING_OLD_EXPORT_PATTERN = /^`([^`\s]+)` in `([^`\s]+)`$/
export const WIRING_ABSOLUTE_PATH_PATTERN = /^(?:[/\\]|[A-Za-z]:)/
export const WIRING_PARENT_SEGMENT = '..'

/** The two bounds of a step, and the reasons a `none` row may give. */
export const WIRING_STEP_BOUNDS = ['row', 'compile'] as const
export const WIRING_NONE_REASONS: readonly WiringNoneReason[] = [
	'no production path',
	'new files only',
]

/** What each cell must be, worded for a refusal (never naming another column). */
export const WIRING_FORMS = {
	site: 'one identifier in backticks, or `none`',
	file: 'one relative path in backticks (no `..`), or `-` on a `none` row',
	dash: '`-` on a `none` row',
	noneNote: '`no production path` or `new files only` on a `none` row',
	step: 'a step number from 1, `feature:number`, `out` or `feature:out`; `-` on a `none` row',
	bound: '`row` or `compile` on a numbered step, `-` on `out` and on a `none` row',
	oldExport: '`name` in `path` on a `compile` row, else `-`',
	note: 'some text on an `out` row; `no production path` or `new files only` on a `none` row',
} as const

/** The message templates of the table's faults. */
export const WIRING_TEXTS = {
	missingHeading:
		'the plan holds no `{heading}` line: add it above a table whose header is `{header}`',
	secondHeading: 'line {line}: a second `{heading}` line, the table is written once',
	header: 'line {line}: the table header must be `{header}`',
	noHeader: 'line {line}: the `{heading}` line is not followed by the table header `{header}`',
	shortRow: 'line {line}: the row holds fewer than six cells',
	cell: 'line {line}: the {column} cell must be {form}',
	duplicate: 'lines {first} and {line}: the site `{site}` is written twice for step {step}',
} as const

/** The `lot start` route of a site fault on a step already holding the most behaviours (WIR-1 D6). */
export const WIRING_START_FULL_TEXT =
	'line {line}: the site `{site}` ({file}) of step {step} is bound by no behaviour of its own, and step {step} already holds the most behaviours: split step {step} (a new step and its `spec` heading) or mark `{site}` `compile`; run `lot start` again'

/** The message templates of the faults of the rows a brief takes (vendor-neutral). */
export const WIRING_BRIEF_TEXTS = {
	pastCount:
		'line {line}: the site `{site}` is written for step {step}, but the brief has {count} steps',
	tableMissing:
		'no row of the `{heading}` table applies to this brief: list its wiring sites, or write one `none` row with a reason',
	noneUnproved:
		'line {line}: the `none` row says `{reason}`, but the scope entry `{entry}` is a folder or a glob, which cannot be proved',
	noneProduction:
		'line {line}: the `none` row says `{reason}`, but the scope entry `{entry}` is a production path',
	noneExisting:
		'line {line}: the `none` row says `{reason}`, but the scope entry `{entry}` is a production file that exists at the base',
	notAtBase:
		'line {line}: the site `{site}` of step {step} is not declared in `{file}` at the base (at the first column)',
	outsideScope:
		'line {line}: the site `{site}` of step {step} lies in `{file}`, which is outside the scope',
	outsideScopeOld:
		'line {line}: the old export `{name}` of the site `{site}` (step {step}) lies in `{file}`, which is outside the scope',
	unbound:
		'line {line}: the site `{site}` ({file}) is bound by no behaviour of step {step}: add a behaviour holding `{site}` in backticks, or mark it `compile`',
	oldNotAtBase:
		'line {line}: the old export `{name}` of the site `{site}` (step {step}) is not declared in the typed file `{file}` at the base',
	compileUnlinked:
		'line {line}: the site `{site}` ({file}) of step {step} is not linked to the old export `{name}` (`{oldFile}`): its declaration must use `{name}`, in the old file or in a file importing `{name}` from it',
	shared:
		'line {line}: the site `{site}` ({file}) shares its behaviour in step {step} with {others}: one site each, a behaviour binds one site',
} as const

/** The declaration forms at the first column (WIRING-1 D2): optional modifiers, then the keyword and the name. */
export const WIRING_DECLARATION_START =
	'(?:export[ \\t]+)?(?:default[ \\t]+)?(?:declare[ \\t]+)?(?:(?:async[ \\t]+)?function[ \\t]*\\*?|(?:abstract[ \\t]+)?class|const[ \\t]+enum|const|let|var|interface|type|enum)[ \\t]+'

/** A line that ends a declaration span: any declaration at the first column, or an `export`. */
export const WIRING_SPAN_END_PATTERN = new RegExp(`^(?:${WIRING_DECLARATION_START}|export\\b)`)

/** The quote characters of a string literal and of a template literal. */
export const WIRING_QUOTES = ["'", '"'] as const
export const WIRING_TEMPLATE_QUOTE = '`'

/** The line end the text helpers keep. */
export const WIRING_LINE_END = '\n'

/** The extensions of a typed file: the type check reads these. */
export const WIRING_TYPED_FILE_PATTERN = /\.(?:ts|tsx|mts|cts)$/

/** A braces import at the start of a statement, up to its `from` (the specifier is blanked after it): the list is group 1. */
export const WIRING_BRACES_IMPORT_PATTERN =
	/(?<![\w$.])import\s+(?:type\s+)?\{([^}]*)\}\s*from(?=[\s'"])/g

/** A quoted specifier at the start of a text. */
export const WIRING_SPECIFIER_PATTERN = /^(['"])([^'"\n]*)\1/

/** The specifier extension a source import writes for a `.ts` file. */
export const WIRING_SCRIPT_EXTENSION = '.js'
export const WIRING_TYPED_EXTENSION = '.ts'

/** An export list `export [type] { ... }` (the list is group 1) and an `export *` re-export. */
export const WIRING_EXPORT_LIST_PATTERN = /(?<![\w$.])export\s+(?:type\s+)?\{([^}]*)\}/g
export const WIRING_EXPORT_STAR_PATTERN = /(?<![\w$.])export\s*\*/

/** The templates of the faults only a later verb raises (vendor-neutral). */
export const WIRING_HEAD_TEXTS = {
	oldStillExported:
		'line {line}: the old export `{name}` (`{oldFile}`) of the site `{site}` (step {step}) is still declared or exported at the landed head',
} as const

/** What each verb prints for a fault it words by its own route; `{detail}` is the fault's own text. */
export const WIRING_LINES = {
	unboundAtBrief:
		'the site `{site}` ({file}) of step {step} would be bound by no behaviour: keep or add a behaviour of step {step} holding `{site}` in backticks, then run `lot brief` again',
	sharedAtBrief:
		'the site `{site}` ({file}) of step {step} would share its behaviour with {others}: replace a behaviour of step {step} with one holding `{site}` alone, then run `lot brief` again',
	fullAtBrief:
		'the site `{site}` ({file}) of step {step} would be bound by no behaviour of its own: step {step} holds the most behaviours, so replace a behaviour of step {step} with one holding `{site}` alone, then run `lot brief` again, or mark the site `compile` through the design route (`lot design {lot} --from <file>`, then `lot design {lot} --approve --by <who>`)',
	fullAtApprove:
		'{detail}: step {step} holds the most behaviours, so replace a behaviour of step {step} with one holding `{site}` alone (`lot brief {lot} --from <brief.json> --by <who> --reason <text>`), or mark the site `compile` through the design route (`lot design {lot} --from <file>`, then `lot design {lot} --approve --by <who>`), then `lot approve`',
	outsideScopeAtApprove:
		'{detail}: run `lot scope {lot} --add {file} --by <who> --reason <text>`, then `lot approve`',
	boundAtApprove:
		'{detail}: run `lot brief {lot} --from <brief.json> --by <who> --reason <text>` with it, then `lot approve`',
	stillExportedAtApprove:
		'{detail}: delete or rename `{name}` in `{oldFile}` (drop any `export *` that re-exports it), commit, `lot land {lot}`, then `lot approve`',
	designAtApprove:
		'{detail}: fix the design (`lot design {lot} --from <file>`, then `lot design {lot} --approve --by <who>`), then `lot approve`',
	note: '! lot brief: {detail} (the stored brief already has it)',
} as const
