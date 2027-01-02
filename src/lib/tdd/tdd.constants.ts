import { RETIRED_SKIP_REASON } from './retired-reds.constants.ts'
import { SKIPPED_AT_RUN_REASON } from './run-time-skip.constants.ts'

import type { FailureKind, ReceiptKind } from './tdd.types.ts'

/** The receipts of a worktree, in its git folder: never in the tree, never committed. */
export const TDD_LEDGER_FILE = 'dialecte-tdd.json'

/** The kinds a move stays within: a test file moves to a test file, other test code to other test code. */
export const TEST_FILE_KIND = 'test file'
export const TEST_CODE_KIND = 'test code'

/**
 * The message a stub throws until the implement station writes it: `throw new Error('not implemented: add')`.
 * Any error whose message starts with it is the stub's, whatever its class.
 */
export const NOT_IMPLEMENTED_PATTERN = /^not implemented\b/i

/** The class a stub throws (`stub-shape.ts`). */
export const STUB_ERROR_CLASS = 'Error'

/** A line holding nothing but whitespace, matched up to its line break. */
export const BLANK_LINE_PATTERN = /\n[ \t\r]*(?=\n)/g

/** The failures that count as a red. */
export const RED_KINDS: readonly FailureKind[] = [
	'assertion',
	'not-implemented',
	'error-in-production',
]

/** vitest's message for a test or a hook that ran out of time. */
export const TIMEOUT_PATTERN = /^(Test|Hook) timed out in \d+ms/

/** `mul is not a function`: the name the test called. */
export const NOT_CALLABLE_PATTERN = /^(\S+) is not a (function|constructor)\b/

/** A module import that names an export the module does not have. */
export const MISSING_EXPORT_PATTERN = /does not provide an export named/

/** The transform of a file failed on its syntax. */
export const SYNTAX_FAILURE_PATTERN = /PARSE_ERROR|Transform failed|SyntaxError|Unexpected token/

/** Calls that assert: the stub's error counts as a red only when thrown from inside their arguments. */
export const ASSERTION_CALLEE = 'expect'

/** The modules whose bindings assert: a call through one (`assert.equal(...)`, `deepStrictEqual(...)`) asserts. */
export const NODE_ASSERT_SPECIFIERS: readonly string[] = [
	'node:assert',
	'node:assert/strict',
	'assert',
	'assert/strict',
]

/** A member chain through this segment asserts without an import: the test context's `t.assert.equal(...)`. */
export const NODE_ASSERT_SEGMENT = 'assert'

/** Test files: what vitest includes by default. */
export const TEST_FILE_PATTERN = /\.(test|spec)\.[cm]?[jt]sx?$/

/** A Python file: the only files pytest collects test modules from. */
export const PYTHON_FILE_PATTERN = /\.py$/

/** pytest's `python_files` when a configuration declares none. */
export const DEFAULT_PYTHON_FILES = ['test_*.py', '*_test.py'] as const

/** pytest's `norecursedirs` when a configuration declares none. */
export const DEFAULT_NORECURSEDIRS = [
	'*.egg',
	'.*',
	'_darcs',
	'build',
	'CVS',
	'dist',
	'node_modules',
	'venv',
	'{arch}',
] as const

/** The settings of a pytest configuration that decide which files its discovery collects. */
export const PYTEST_DISCOVERY_KEYS = {
	pythonFiles: 'python_files',
	testpaths: 'testpaths',
	norecursedirs: 'norecursedirs',
} as const

/** The folder pytest's discovery never enters, and the files that mark a folder as a virtual environment it skips. */
export const PYTHON_CACHE_FOLDER = '__pycache__'
export const VIRTUAL_ENVIRONMENT_MARKERS: ReadonlyArray<readonly string[]> = [
	['pyvenv.cfg'],
	['conda-meta', 'history'],
]

/** The characters that start a comment line of an ini file (pytest keeps a `#` after a value). */
export const INI_COMMENT_CHARACTERS = '#;'

/** The characters that make a `testpaths` entry a glob. */
export const GLOB_MAGIC_PATTERN = /[*?[]/

/** A pytest configuration file of tests, wherever it is: test code, never production. */
export const CONFTEST_FILE_PATTERN = /(^|\/)conftest\.py$/

/** The runners in the order their groups run and print. */
export const RUNNER_ORDER = ['vitest', 'node', 'pytest'] as const

/** How each runner is named on a progress line. */
export const RUNNER_DISPLAY_NAMES = {
	vitest: 'vitest',
	node: 'node --test',
	pytest: 'pytest',
} as const satisfies Record<(typeof RUNNER_ORDER)[number], string>

/** The module a test file imports to run under `node --test`. */
export const NODE_TEST_SPECIFIER = 'node:test'

/** The events of a `node --test` run the cli's node reporter reads; it ignores every other. */
export const NODE_EVENT_TYPES = {
	start: 'test:start',
	pass: 'test:pass',
	fail: 'test:fail',
	stderr: 'test:stderr',
} as const

/** The events of the tests and suites of a file: a start opens a title, an end records a case or an error. */
export const NODE_TEST_EVENT_TYPES: readonly string[] = [
	NODE_EVENT_TYPES.start,
	NODE_EVENT_TYPES.pass,
	NODE_EVENT_TYPES.fail,
]

/** The `failureType` of a test or suite whose own code threw (not a failure of a test under it). */
export const NODE_CODE_FAILURE = 'testCodeFailure'

/** The `failureType` of a test that ran out of time. */
export const NODE_TIMEOUT_FAILURE = 'testTimeoutFailure'

/** The bound in node's timeout message (`test timed out after 10ms`). */
export const NODE_TIMEOUT_BOUND_PATTERN = /(\d+)\s*ms/

/** A node timeout as vitest words it, so `TIMEOUT_PATTERN` reads it: `{ms}` the bound. */
export const NODE_TIMEOUT_MESSAGE = 'Test timed out in {ms}ms'

/** A V8 stack frame: `at fn (file:///p:L:C)` or `at file:///p:L:C`. */
export const V8_FRAME_PATTERN = /^\s*at (?:.*? \()?(.+?):(\d+):(\d+)\)?$/

/** A frame of node's own code (`node:internal/...`): left out, as vitest leaves it out. */
export const NODE_INTERNAL_FRAME_PREFIX = 'node:'

/** The node reporter module, next to the cli's entry (built) or next to this file (sources). */
export const NODE_REPORTER_FILE_NAMES = ['tdd-node-reporter.js', 'tdd-node-reporter.ts'] as const

/** The environment of a nested `node --test` run: with it, a run reports to its parent instead of its reporters. */
export const NODE_TEST_CONTEXT_VARIABLE = 'NODE_TEST_CONTEXT'

/**
 * The files that may make a folder a pytest folder, in the order pytest looks for them in one folder (the first that
 * configures pytest wins, `readPytestConfig` says which does).
 */
export const PYTEST_CONFIG_FILES = [
	'pytest.toml',
	'.pytest.toml',
	'pytest.ini',
	'.pytest.ini',
	'pyproject.toml',
	'tox.ini',
	'setup.cfg',
] as const

/** The configuration files that configure pytest even with no pytest section. */
export const ALWAYS_PYTEST_CONFIG_FILES: readonly string[] = [
	'pytest.toml',
	'.pytest.toml',
	'pytest.ini',
	'.pytest.ini',
]

/** Where each kind of configuration file keeps pytest's settings. */
export const PYTEST_INI_SECTION = 'pytest'
export const PYTEST_CFG_SECTION = 'tool:pytest'
export const PYTEST_TOML_TABLE = 'pytest'
export const PYPROJECT_PYTEST_TABLE = 'tool.pytest'
export const PYPROJECT_INI_OPTIONS_TABLE = 'tool.pytest.ini_options'
export const PYPROJECT_FILE = 'pyproject.toml'

/** A folder's own virtual environment interpreter, on POSIX and on Windows. */
export const VENV_PYTHON_PATH = ['.venv', 'bin', 'python'] as const
export const VENV_WINDOWS_PYTHON_PATH = ['.venv', 'Scripts', 'python.exe'] as const

/** The lock file of a uv project, and the command that runs its python with the lock as it is. */
export const UV_LOCK_FILE = 'uv.lock'
export const UV_PYTHON_COMMAND = ['uv', 'run', '--frozen', 'python'] as const

/** The python on the PATH when no folder has its own: `python3`, or `python` on Windows. */
export const DEFAULT_PYTHON_COMMAND = 'python3'
export const DEFAULT_WINDOWS_PYTHON_COMMAND = 'python'

/** The cli's pytest plugin: the module name `-p` loads, and its file next to the cli's entry or this file. */
export const PYTEST_PLUGIN_MODULE = 'dialecte_tdd_pytest'
export const PYTEST_PLUGIN_FILE_NAMES = ['dialecte_tdd_pytest.py'] as const

/** The interpreter's arguments that run pytest, in a package's own run. */
export const PYTEST_MODULE_ARGUMENTS = ['-m', 'pytest'] as const

/**
 * The interpreter's arguments that run pytest in a base copy's run, the copy's pytest folder next: whatever the
 * python's version, that folder goes first on `sys.path` and the entries of the current folder (`''`, the cwd)
 * leave it before pytest is imported, so the copy's modules win over any other folder on the path (the lot's own,
 * an interpreter or `PYTHONPATH` put first). A python without pytest says so as `-m pytest` does.
 */
export const BASE_COPY_PYTEST_ARGUMENTS = [
	'-c',
	[
		'import os, sys',
		'folder = sys.argv[1]',
		'current = {"", os.getcwd(), folder}',
		'sys.path[:] = [folder] + [entry for entry in sys.path if entry not in current]',
		'sys.argv = ["pytest"] + sys.argv[2:]',
		'try:',
		'    import pytest',
		'except ImportError:',
		'    sys.exit("No module named pytest")',
		'sys.exit(pytest.console_main())',
	].join('\n'),
] as const

/**
 * The pytest arguments of every run after the interpreter's own: the cli's plugin loaded, no cache folder written,
 * the other files run when one fails to collect, the short output.
 */
export const PYTEST_ARGUMENTS = [
	'-p',
	PYTEST_PLUGIN_MODULE,
	'-p',
	'no:cacheprovider',
	'--continue-on-collection-errors',
	'-q',
] as const

/** The pytest argument that lists the cases and runs none. */
export const PYTEST_COLLECT_ARGUMENT = '--collect-only'

/** The environment the plugin reads: the case names to keep (JSON, every case without it), the package root. */
export const PYTEST_NAMES_VARIABLE = 'DIALECTE_TDD_NAMES'
export const PYTEST_ROOT_VARIABLE = 'DIALECTE_TDD_ROOT'

/** The environment variable naming the JSON file of base texts the cli's pytest plugin reads own code from too. */
export const PYTEST_BASE_TEXTS_VARIABLE = 'DIALECTE_TDD_BASE_TEXTS'

/** The environment variable asking the cli's pytest plugin for each test file's own code (`1`: a red run). */
export const PYTEST_OWN_CODE_VARIABLE = 'DIALECTE_TDD_OWN_CODE'

/** The variables of a python run: no bytecode written beside the sources, the import path the plugin joins. */
export const PYTHON_NO_BYTECODE_VARIABLE = 'PYTHONDONTWRITEBYTECODE'
export const PYTHON_PATH_VARIABLE = 'PYTHONPATH'

/** The uv option naming the project whose environment `uv run` uses: the lot's, for a base copy's run. */
export const UV_PROJECT_OPTION = '--project'

/** The key of a `pyproject.toml` naming its project. */
export const PROJECT_NAME_KEY = 'project.name'

/**
 * Asks an interpreter how the project its first argument names is installed: prints `editable` when its
 * distribution says so (`direct_url.json` `dir_info.editable`, or an `__editable__` / `.pth` file it installs),
 * `installed` otherwise, nothing when it is not installed.
 */
export const EDITABLE_PROBE_SCRIPT = [
	'import json, sys',
	'from importlib import metadata',
	'try:',
	'    found = metadata.distribution(sys.argv[1])',
	'except metadata.PackageNotFoundError:',
	'    sys.exit(0)',
	'direct = json.loads(found.read_text("direct_url.json") or "{}")',
	'paths = [str(path) for path in (found.files or [])]',
	'editable = direct.get("dir_info", {}).get("editable") or any(',
	'    "__editable__" in path or path.endswith(".pth") for path in paths',
	')',
	'print("editable" if editable else "installed")',
].join('\n')
export const EDITABLE_PROBE_ANSWER = 'editable'

/** The bound of the editable probe, in milliseconds: a guard against a hang, never a measure of speed. */
export const EDITABLE_PROBE_TIMEOUT = 60_000

/** What a python prints when pytest is not importable: the run is then no pytest run at all. */
export const NO_PYTEST_PATTERN = /No module named pytest/

/** The failure of a pytest folder whose python has no pytest (`{folder}` relative with a `/`, `{reason}` its line). */
export const NO_PYTEST_FAILURE = 'pytest is not installed for {folder} ({reason})'

/** The rows of stacked parametrize decorators, as the plugin joins them in a case's source. */
export const PYTHON_ROW_SEPARATOR = '\0'

/** A line that defines a Python function (`def <name>(`, `async def <name>(`, at any indentation): its name. */
export const PYTHON_DEF_LINE_PATTERN = /^\s*(?:async\s+)?def\s+(\w+)\s*\(/

/** A normalised decorator that is a `...parametrize(...)` call, as the plugin leaves it out of a case's text. */
export const PYTHON_PARAMETRIZE_DECORATOR_PATTERN = /^@\s*[\w.\s]*\.\s*parametrize\s*\(/

/** A Python name of a failed `pytest.raises` / `pytest.warns`: an assertion when its message says the miss. */
export const PYTEST_FAILED_NAME = 'Failed'
export const PYTEST_MISSED_PATTERN = /^DID NOT (RAISE|WARN)\b/

/** pytest-timeout's `Failed: Timeout >1.0s`: a case that ran out of time. */
export const PYTEST_TIMEOUT_PATTERN = /^Timeout\b/

/** The Python stub: `raise NotImplementedError`, whatever its message. */
export const PYTHON_STUB_NAME = 'NotImplementedError'

/** The Python errors of a file that does not parse. */
export const PYTHON_SYNTAX_ERROR_NAMES: readonly string[] = [
	'SyntaxError',
	'IndentationError',
	'TabError',
]

/** A Python import of a name its module lacks. */
export const PYTHON_MISSING_NAME_PATTERN = /cannot import name '[^']+'/

/** A Python attribute read on a module that lacks it: `module 'pkg.gen' has no attribute 'x'` (the module dotted). */
export const PYTHON_MISSING_ATTRIBUTE_PATTERN = /^module '([\w.]+)' has no attribute '[^']+'/

/** The file of a Python module, from a folder: `<parts>.py` or `<parts>/__init__.py`. */
export const PYTHON_MODULE_SUFFIX = '.py'
export const PYTHON_PACKAGE_FILE = '__init__.py'

/** Test code beyond the test files: helpers and fixtures in a test or fixture folder, snapshots. */
export const TEST_FOLDER_PATTERN =
	/(^|\/)(test|tests|__tests__|__fixtures__|fixtures|__snapshots__)\//

/** A snapshot file, wherever it is. */
export const SNAPSHOT_FILE_PATTERN = /\.snap$/

/** vitest's message for a snapshot that does not match its stored value: a failed assertion. */
export const SNAPSHOT_MISMATCH_PATTERN = /^Snapshot `.*` mismatched/

/** The functions that declare a test case. */
export const CASE_FUNCTIONS: readonly string[] = ['it', 'test']

/** The modifiers of a case function, as its chain spells them: the call they end in declares a test case. */
export const CASE_MODIFIERS: readonly string[] = [
	'skip',
	'todo',
	'only',
	'concurrent',
	'sequential',
	'fails',
]

/** A name writable as an identifier. */
export const IDENTIFIER_NAME_PATTERN = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u

/** The functions that register code a runner runs around test cases. */
export const HOOK_FUNCTIONS: readonly string[] = [
	'beforeAll',
	'beforeEach',
	'afterEach',
	'afterAll',
	'aroundAll',
	'aroundEach',
]

/** The members of a case function that set fixtures for the suite they stand in (`test.override(...)`). */
export const FIXTURE_SETTERS: readonly string[] = ['override', 'scoped']

/** The functions that group test cases under a title. */
export const SUITE_FUNCTIONS: readonly string[] = ['describe', 'suite']

/** The modifiers called with a table before the call taking the title (`it.each(table)(...)`): a format title. */
export const TABLE_MODIFIERS: readonly string[] = ['each', 'for']

/** The condition modifier that skips a case when its argument is true (`it.skipIf(true)(...)`). */
export const SKIP_IF_MARKER = 'skipIf'

/** The modifiers called with a condition before the call taking the title (`it.skipIf(condition)(...)`). */
export const CONDITION_MODIFIERS: readonly string[] = [SKIP_IF_MARKER, 'runIf']

/** The functions a focus marker (`.only`) narrows a run with. */
export const TEST_FUNCTIONS: readonly string[] = ['it', 'test', 'describe', 'suite', 'bench']

export const ONLY_MARKER = 'only'

/** The markers a call never runs through (`it.skip(...)`, `describe.todo(...)`, `test.skip.each(table)(...)`). */
export const SKIP_MARKERS: readonly string[] = ['skip', 'todo']

/** `http://localhost:63315/@fs/abs/path?v=1`, `file:///abs/path`: how a browser run may spell a file. */
export const BROWSER_PATH_PREFIX_PATTERN = /^(?:https?:\/\/[^/]+(?:\/@fs)?|file:\/\/)/

export const QUERY_SUFFIX_PATTERN = /[?#].*$/

/** Separator of the describe titles and the test title in a case's full name, as vitest prints it. */
export const CASE_NAME_SEPARATOR = ' > '

/** Separates a test file from a case name on the command line: `src/add.test.ts::add > one plus two`. */
export const CASE_ARGUMENT_SEPARATOR = '::'

/**
 * The curly quotes a lot declaration entry and a test title compare as their straight counterparts: an entry
 * typed with `'` names a title written with `’`, and the reverse. Nothing else folds (no backtick, prime or case).
 */
export const FOLDED_QUOTES: ReadonlyMap<string, string> = new Map([
	['\u{2018}', "'"],
	['\u{2019}', "'"],
	['\u{201C}', '"'],
	['\u{201D}', '"'],
])

/**
 * Each quote of a fold group (`FOLDED_QUOTES`: a straight quote and the curly ones folded to it) as the regular
 * expression class of that group: a name filter written with one quote of the group matches a title written with any.
 */
export const QUOTE_CLASSES: ReadonlyMap<string, string> = new Map(
	[...new Set(FOLDED_QUOTES.values())].flatMap(function classesOfGroup(straight) {
		const group = [
			straight,
			...[...FOLDED_QUOTES].filter(([, folded]) => folded === straight).map(([curly]) => curly),
		]
		return group.map((quote) => [quote, `[${group.join('')}]`] as const)
	}),
)

/** The curly quotes `FOLDED_QUOTES` folds, as one pattern. */
export const CURLY_QUOTE_PATTERN = /[\u{2018}\u{2019}\u{201C}\u{201D}]/gu

/** After an unused entry's explanation: the closest real label of the change (a case, or a test file), `{label}`. */
export const UNUSED_ENTRY_CLOSEST = '; the closest: {label}'

/** How many closest labels an unused entry's line names. */
export const UNUSED_ENTRY_CLOSEST_LIMIT = 1

/** Ending an unused entry's line: the verb that drops it, `{list}` its list, `{entry}` the entry (a move: its from and to) as shell words. */
export const UNUSED_ENTRY_REMOVE = '; drop it: dialecte lot {list} --remove {entry}'

/**
 * The line of a file-level `moved` entry naming a pair tdd matches itself (a rename git pairs, a file moved with its
 * bytes) that no case carries a red through: `{from}`, `{to}` its paths, `{remove}` the `UNUSED_ENTRY_REMOVE` ending.
 */
export const MOVED_ENTRY_NOT_NEEDED =
	'moved entry {from} → {to}: not needed, tdd pairs this move{remove}'

/**
 * The paths whose text the presence map reads (`changedTestCodeOf`): a JS/TS test file, a Python file (pytest decides
 * which are tests), a file of a test or fixture folder, a snapshot. Any other changed path keeps its presence alone.
 */
export const TEST_CODE_PATH_PATTERNS: readonly RegExp[] = [
	TEST_FILE_PATTERN,
	PYTHON_FILE_PATTERN,
	TEST_FOLDER_PATTERN,
	SNAPSHOT_FILE_PATTERN,
]

/**
 * A `gone` or `moved` entry of the lot file the presence map refuses (`declaredPathRefusalOf`): `{list}` its list,
 * `{path}` the path it names, `{to}` the new path of the rename it names the old one of, `{remove}` the
 * `UNUSED_ENTRY_REMOVE` ending that drops it.
 */
export const DECLARED_PATH_REFUSALS = {
	present:
		'{list} entry {path}: the path is present and unchanged since the base, the lot file is stale{remove}',
	unknown:
		'{list} entry {path}: no such test file at the base, in the change or in the receipts{remove}',
	renamed:
		'{list} entry {path}: git reports it renamed to {to}; declare a case removed in the rename as gone {to}{remove}',
} as const

/** A lot exempt from the test receipts: `"tdd": "exempt: <reason>"`. */
export const TDD_EXEMPT_PATTERN = /^exempt:\s*(.+)$/

/** The environment variable naming the file the reporter writes the run to. */
export const REPORT_ENVIRONMENT_VARIABLE = 'DIALECTE_TDD_REPORT'

/** The reporter module, next to the cli's entry (built) or next to this file (sources). */
export const REPORTER_FILE_NAMES = ['tdd-reporter.js', 'tdd-reporter.ts'] as const

/** A test name pattern no case matches: the run collects the cases and runs none. */
export const COLLECT_ONLY_PATTERN = '^$'

/** How many lines of an error's message a receipt and a report keep. */
export const MESSAGE_LINES = 6

export const PROVES_NOTHING = 'it ran green: this test proves nothing yet'

export const FROZEN_AFTER_RED = 'tests are frozen after red; go back to the test station'

/** What a frozen file that is test code by the build config alone is named with. */
export const LEFT_OUT_BY_NAME =
	'{file} (left out by `{pattern}` in tsconfig.build.json at the lot base)'

/** An `include` segment naming files; any other names a folder, as TypeScript reads it. */
export const INCLUDE_FILE_PATTERN = /[.*?]/

/** The fallback when no package binary is found: the package's own vitest through npx, never a download. */
export const VITEST_COMMAND = ['npx', '--no-install', 'vitest', 'run'] as const

/** Where a package manager links a dependency's binary, relative to a folder holding `node_modules`. */
export const VITEST_BIN_PATH = ['node_modules', '.bin', 'vitest'] as const

/** The argument that makes the vitest binary run once instead of watching. */
export const VITEST_RUN_ARGUMENT = 'run'

/** A folder holding this entry (a folder, or a file in a worktree) is the repository root. */
export const REPOSITORY_MARKER = '.git'

/** How many last lines of a run that wrote no report are shown. */
export const RUN_OUTPUT_TAIL_LINES = 20

/** What separates the killed processes in the one line of a stalled run's failure. */
export const REPORT_LINE_SEPARATOR = ' / '

export const NO_RED_RECEIPT = 'no red receipt: the test station runs tdd red first'

/**
 * The refusal of a case with no receipt whose file holds a counted red under a cut title of it, one line per pair:
 * `{cut}` and `{whole}` the ids as shell words. The route: `lot moved`, then `tdd red` (carries the cut red), then `tdd green`.
 */
export const CUT_TITLE_RED_RECEIPT =
	'no red receipt under this title, its red sits under a cut title: lot moved {cut} {whole} "<reason>", then tdd red, then tdd green'

/** What the texts below end with: where a person's verbs do not reach. */
const NEW_PACKAGE_LIMIT =
	'for a package that is new in the lot there is no way yet: a person cannot sign for it from the main checkout'

/** How a case whose code is right already is answered: a person signs, production stays as it is. */
export const PROVE_ANEW_STEPS = `in a lot, a person accepts the case, from its package's folder in the main checkout: lot accept '<file>::<case>' <reason> --by <person> --lot <lot>; then run tdd red in the lot's worktree, which records it; never edit production to earn a red; ${NEW_PACKAGE_LIMIT}`

/**
 * The line `tdd red`, `tdd green` and the gate print when a case they refuse holds its receipts in another package:
 * `{cases}` the cases. The route holds before and after a first refused run.
 */
export const PROVEN_ELSEWHERE_ROUTE = `receipts of another package do not count here: {cases} - ${PROVE_ANEW_STEPS}`

/** The kinds of receipt that rest on an earlier one of their case: they prove nothing anew. */
export const RESTING_KINDS: readonly ReceiptKind[] = ['green', 'kept']

/** The line of the gate and `tdd status` for receipts of an older build: `{count}` them, `{cases}` their cases. */
export const UNNAMED_RECEIPTS_LINE = `{count} receipt(s) name no package (an older build wrote them, and another package may count them as its own): {cases} - they still count here; to answer one anew when it holds a red, a person first voids that red, from its package's folder in the main checkout: lot voided '<file>::<case>' <reason> --by <person> --lot <lot>; then, ${PROVE_ANEW_STEPS}`

export const TDD_SUBCOMMANDS = ['red', 'green', 'status', 'log'] as const

/** The gate step that checks the receipts, after the hygiene. */
export const TDD_STEP = { name: 'tdd', run: '' } as const

export const VITEST_PACKAGE = 'vitest'

export const TDD_NEXT_STEPS =
	'the test station runs `dialecte tdd red`, the implement station `dialecte tdd green`'

/** The ledger's format: a ledger of another format is refused, never read wrongly. */
export const LEDGER_VERSION = 3

export const NOTHING_CHANGED_SINCE_RED = 'nothing in production changed since red'

/**
 * The detail of a green line: a case proven without a red that the run did not run though its source does not skip it
 * (a moved file's `skipIf(<env>)`, a node:test todo).
 */
export const SKIPPED_AT_THIS_RUN = 'skipped at this run'

export const CHANGED_AND_PASSES =
	'its test changed since its receipt and it passes: this test proves nothing yet'

export const ONLY_REFUSAL =
	'remove the focus markers first (.only, only: true), line {lines}: vitest skips the other cases'

export const TEST_CODE_CHANGED_SINCE_RED = 'test code changed since its red and it passes'

/** The refusal of a case with a green before its last red, whose test code then changed and that passes. */
export const TEST_CODE_CHANGED_AFTER_GREEN =
	'test code changed since its red, after its green, and it passes'

/** The route of a red whose test code changed after a green, or that a later red outdated: the exact entry. */
const EXACT_ENTRY_ROUTE =
	'in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {case} <reason>, then tdd red judges it on the lot base (or records it revised when the base cannot run it)'

/** A refusal with no route to name: `{reason}` the reason, `{files}` the changed test code. */
export const TEST_CODE_CHANGED_NO_ROUTE_DETAIL = '{reason} ({files})'

/** The detail of a refusal `TEST_CODE_CHANGED_AFTER_GREEN`: `{reason}`, `{files}` the changed test code, `{lot}`, `{case}`. */
export const TEST_CODE_CHANGED_AFTER_GREEN_DETAIL = `${TEST_CODE_CHANGED_NO_ROUTE_DETAIL}: ${EXACT_ENTRY_ROUTE}`

/**
 * The detail of a refusal `TEST_CODE_CHANGED_SINCE_RED` (the receipt keeps the reason): `{reason}` the reason, `{files}` the
 * changed test code, `{lot}` the lot id, `{case}` the case id as tdd prints it. `<reason>` stays a placeholder: the lane writes it.
 */
export const TEST_CODE_CHANGED_DETAIL =
	'{reason} ({files}): in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {case} <reason> (or one of those files, or the test file), then tdd red judges it on the lot base'

/**
 * The refusal of `tdd green` for a case whose red a later red run outdated: `{at}` the run's time, `{files}` the test
 * code it froze, `{lot}` the lot id, `{case}` the case id as tdd prints it. `<reason>` stays a placeholder: the lane writes it.
 */
export const RED_OUTDATED = `its red no longer proves its test code: a red run at {at} froze {files} after it; ${EXACT_ENTRY_ROUTE}`

/**
 * Why the read rule skips a receipt: its lot file entry is gone, or a red then a green of its case hash
 * precede it. `SkippedReceiptReason` is derived from it.
 */
export const SKIPPED_RECEIPT_REASONS = {
	undeclared: 'no longer declared',
	proven: 'proven red → green before it',
	rollback: 'production rolled back',
	retired: RETIRED_SKIP_REASON,
} as const

/** What a red run adds to a proven case's line when an `accept` entry still names it: no receipt is recorded. */
export const ACCEPTANCE_NOT_NEEDED =
	'acceptance not needed (proven red → green): it can be removed from the lot file'

/**
 * What a red run adds to a proven, unchanged case's line when a `revised` entry covers it: no receipt is
 * recorded; `{reason}` the entry's reason.
 */
export const REVISION_NOT_NEEDED = 'revision not needed (nothing changed since its proof): {reason}'

/** The label of the grouped line of the cases moved exactly from one source file. */
export const MOVED_LABEL = 'moved'

/** The label of the grouped line of the cases a runner registers, moved by name from one source file. */
export const MOVED_BY_NAME_LABEL = 'moved by name'

/** The end of a moved line when a target's code around its test calls differs from the source's. */
export const MOVED_SURROUNDINGS_CHANGED = ' · test code changed around them'

/** The end of a moved by name line: the runner calls at the base and now. */
export const MOVED_RUNNER_CHANGED = ' · runner changed: {from} → {to}'

/** A case several files hold now (or held at the base) under one name and project: moved from none. */
export const AMBIGUOUS_MOVE_LINE = 'ambiguous  {case}  in {files}: moved from none of them'

/** The collect-only run of the base sources the by-name match needed, and how long it took. */
export const BASE_COLLECT_LINE = 'base collect  {files} file(s)  {duration}'

/** Added to the base collect line when the run failed: nothing moved by name. */
export const BASE_COLLECT_FAILED_LINE = 'failed, nothing moved by name: {failure}'

/**
 * The bound of the collect-only run of the base sources: a guard against a hang. Collecting a few files
 * takes seconds even on a loaded machine; five minutes is far above it.
 */
export const BASE_COLLECT_TIMEOUT_MS = 300_000

/** The label of a `tdd status` or gate line naming the receipts of a case the read rule skips. */
export const SKIPPED_RECEIPTS_LABEL = 'skipped'

/** What `"accept"` or `"revised"` of the lot file must hold, `{list}` the list's name. */
export const CASE_LIST_SHAPE =
	'each "{list}" entry must be { "case": "<file>::<name>", "reason": "<why>" }'

/** The extensions a relative import may leave out. */
export const MODULE_EXTENSIONS: readonly string[] = ['.ts', '.tsx', '.mts', '.js', '.mjs', '.json']

/** The tsconfig files of a package root that may map `paths`. */
export const TSCONFIG_FILE_PATTERN = /^tsconfig(\..+)?\.json$/

/**
 * A Vite import query or fragment after a specifier's file (`?worker&url`, `?raw`, `#part`): never at its first
 * character, where `#` starts a subpath import (`#internal/x`).
 */
export const SPECIFIER_QUERY_PATTERN = /(?<=.)[?#].*$/

/** `import.meta.<name>(...)`: Vite's glob import, whose patterns name the files a test reads. */
export const META_GLOB_NAME = 'glob'

/** Before a pattern of `import.meta.glob` that leaves the files it matches out. */
export const NEGATED_GLOB_PREFIX = '!'

/** A specifier that names a file of the package, not a dependency: `#imports`, `~/`, `@/`. */
export const LOCAL_SPECIFIER_PATTERN = /^(#|~\/|@\/)/

export const UNRESOLVED_IMPORT_HINT = 'map it in a tsconfig "paths" or a vite resolve.alias'

/** A changed helper no changed test file depends on, frozen through the unchanged test files importing it. */
export const HELPER_FROZEN_THROUGH_DEPENDENTS =
	'through the unchanged test files importing it, which pass with it: {files}'

/** Why such a helper stays unfrozen: an unchanged test file importing it fails with it. */
export const HELPER_DEPENDENT_FAILS = 'an unchanged test file importing it fails with it: {files}'

/** Why such a helper stays unfrozen: every unchanged test file importing it ran no case (all skipped or pending). */
export const HELPER_DEPENDENTS_RAN_NO_CASE =
	'the unchanged test files importing it ran no case: {files}'

/** A module file's extension, for the name a test file writes when it imports it. */
export const MODULE_EXTENSION_PATTERN = /\.[cm]?[jt]sx?$/

/** The file a folder's import resolves to, without extension: a test file names the folder. */
export const INDEX_MODULE_NAME = 'index'

/** The most unchanged test files a red run runs to freeze changed helpers no changed test depends on. */
export const HELPER_DEPENDENTS_LIMIT = 20

/** Why such a helper stays unfrozen: no unchanged test file names it (the search goes by name). */
export const HELPER_IMPORTED_BY_NONE =
	'no unchanged test file found naming it (a barrel, an alias or a glob is not followed here): a `revised` entry naming it lets a red run freeze it'

/** Why such a helper stays unfrozen: more unchanged test files import the helpers than a red run runs, `{count}` its. */
export const HELPER_DEPENDENTS_OVER_LIMIT =
	'{count} unchanged test files import it, more than a red run runs for a helper ({limit}): a `revised` entry naming it lets a red run freeze it'

/** The progress step of the run of the unchanged test files importing changed helpers. */
export const HELPER_DEPENDENTS_STEP = 'tdd red: the unchanged test files importing changed helpers'

/** Why a red run leaves a helper a `revised` entry names unfrozen: a changed dependent of it is not in the run. */
export const HELPER_DEPENDENT_OUTSIDE_RUN =
	'a changed test file outside this run depends on it: {files}'

/** The keys a lot file may hold; any other is a typo, refused. */
export const LOT_KEYS: readonly string[] = ['tdd', 'accept', 'revised', 'gone', 'moved', 'mutation']

/** The keys of an `accept` or `revised` entry. */
export const CASE_ENTRY_KEYS: readonly string[] = ['case', 'reason']

/** The receipts that prove a case before its code: a red, or a pass needing no red. */
export const PROOF_KINDS: readonly string[] = ['red', 'unchanged', 'accepted', 'revised']

/** The receipts of a run that passed the case: a green, or a pass needing no red recorded at a red or a green run. */
export const PASS_KINDS: readonly string[] = ['green', 'unchanged', 'accepted', 'revised']

/** Test code under a declared production folder: fixtures and snapshots by their folder. */
export const FIXTURE_FOLDER_PATTERN = /(^|\/)(__fixtures__|fixtures|__snapshots__)\//

/** A script beside the code (`tool.script.ts`): test code, also under a declared production folder. */
export const SCRIPT_FILE_PATTERN = /\.script\.[cm]?[jt]sx?$/

/** Source compared by its tokens (format-insensitive); any other file by its bytes. */
export const SOURCE_FILE_PATTERN = /\.[cm]?[jt]sx?$/

/** Closing brackets: a comma right before one is a trailing comma, formatting only. */
export const CLOSING_TOKENS: readonly string[] = [')', ']', '}', '>']

/** Before a comma, these mean no element came first (`[,]`, `[1,,]`): the comma is a hole, kept. */
export const OPENING_ELEMENT_TOKENS: readonly string[] = ['[', ',', '(', '{', '<']

/** A comment in trivia: a block or a line comment. */
export const COMMENT_PATTERN = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g

/** The token of an array hole (`[,]`): it has no text of its own. */
export const HOLE_TOKEN = '<hole>'

/** Comments a tool reads, compared like code: a test environment, a bundler hint. */
export const TOOL_COMMENT_PATTERN = /@(vitest|jest)-environment|@vite-ignore/

/** What `dialecte lot` writes. */
export const LOT_VERBS: readonly string[] = [
	'exempt',
	'accept',
	'revised',
	'gone',
	'moved',
	'mutation',
]

/** The keys of a `moved` entry. */
export const MOVED_ENTRY_KEYS: readonly string[] = ['from', 'to', 'reason']

/** What `"moved"` of the lot file must hold. */
export const MOVED_LIST_SHAPE =
	'each "moved" entry must be { "from": "<case or file>", "to": "<case, file or glob>", "reason": "..." }: two cases, or a file (never a glob) and a file or glob'

/** A case label's project suffix (` [project]`), the project captured. */
export const PROJECT_SUFFIX_PATTERN = / \[([^\]]+)\]$/

/** A moved case's red line: the case its red was carried from, `{from}`. */
export const MOVED_FROM = 'moved from {from}'

/** A moved case refused: its test call is not the one the red of `{from}` froze. */
export const MOVED_CALL_DIFFERS =
	'moved from {from}, but its test call differs from the one that red froze: prove it red again'

/** A moved case refused: test code it depends on is not as the red of `{from}` froze it, `{files}`. */
export const MOVED_DEPENDENCY_DIFFERS =
	'moved from {from}, but the test code it depends on differs from what that red froze: {files}'

/** A moved case refused: its file holds own code its earlier file did not at that red, the first such statement `{statement}`. */
export const MOVED_OWN_CODE_DIFFERS =
	'moved from {from}, but its file holds code the file that red froze did not: {statement}'

/** A moved case refused: the red it would carry, or this run, recorded no own code of its file; what to do instead. */
export const MOVED_NO_OWN_CODE =
	'moved from {from}, but that red, or this run, recorded no code of its file to compare with (a red older than the record, or a file the run did not report): prove it red again, or accept it with dialecte lot accept <case> <reason>'

/** The progress step of the one run on the base's production of the moved cases that may carry a red. */
export const MOVED_BASE_RUN_STEP = 'tdd red on the base, moved cases'

/** A moved pytest case refused: it runs under other conftests than at that red, `{files}` those not in both. */
export const MOVED_CONFTESTS_DIFFER =
	'moved from {from}, but its conftests differ from those of that red: {files}'

/** A moved case refused: as written now it passes on the base's production. */
export const MOVED_PASSES_ON_BASE =
	'moved from {from}, but it passes on the base production: the move proves nothing'

/** A moved case refused: `{from}` holds no red receipt to carry. */
export const MOVED_NO_RED = 'moved from {from}, which holds no red receipt'

/**
 * A run's note when the change's cases cannot be listed while a `moved` entry names a case: no accept travels along a
 * move (the run fails closed), `{reason}` the listing's failure.
 */
export const CHANGE_LISTING_FAILED_NOTE =
	'moved entries: the change cannot be listed, so no accept travels along a move: {reason}'

/** The keys of a `gone` entry. */
export const GONE_ENTRY_KEYS: readonly string[] = ['file', 'reason']

/** What `"gone"` of the lot file must hold. */
export const GONE_LIST_SHAPE =
	'each "gone" entry must be { "file": "<file or glob>", "reason": "<why>" }'

/** Characters a regular expression reads as syntax: a glob's literal characters, escaped. */
export const GLOB_SPECIAL_CHARACTER_PATTERN = /[.+^${}()|[\]\\]/g

/** A test call of the base gone without a title: the finding a `gone` entry of the lot file covers. */
export const UNTITLED_CALL_GONE = 'a test call of the base is gone'

/** What a production state records for a file of the base the change deletes. */
export const DELETED_PRODUCTION_FILE = 'deleted'

/** Why tdd refuses a production entry that is a folder (`hashEntry`): `{path}` filled, the run exits 2. */
export const FOLDER_ENTRY_REFUSAL =
	'{path} is a folder git lists as one entry (a nested repository); tdd hashes files and links only: add it to .git/info/exclude or remove it'

/**
 * The line `tdd red` and `tdd green` print after their case lines when a receipt of the run is flagged `rollback`,
 * followed by the route of its kind; `{files}` the files moved back.
 */
export const ROLLBACK_LINE =
	'rollback: production moved back to an earlier content: {files} - a red or a green at code put back proves nothing about the order the code and its test came in'

/** What the line of a receipt flagged `rollback` carries: it is written and never counted. */
export const ROLLBACK_NOT_COUNTED_END = ` · not counted (${SKIPPED_RECEIPT_REASONS.rollback})`

/**
 * The route `tdd red` and `tdd green` print after `ROLLBACK_LINE` when a receipt of the run is flagged `rollback` and
 * so not counted, one per kind of receipt.
 */
export const ROLLBACK_UNCOUNTED_ROUTES = {
	red: 'not counted: prove the code put back first with tdd green of the cases already green (or once production moves forward), then tdd red, then tdd green at production not moved back',
	green:
		'not counted: run tdd green again with the cases already green (or alone once production moves forward); a green counts once taken at production not moved back',
} as const

/**
 * The clause both routes end with, for a lot with no case green yet: how to leave the put-back state when nothing
 * already green can prove it.
 */
export const ROLLBACK_NO_GREEN_ROUTE = `with no case green yet that passes here: leave production as it is; in a lot, a person voids the red of each case whose receipts were taken at the later code, from its package's folder in the main checkout (lot voided '<file>::<case>' <reason> --by <person> --lot <lot>), then run tdd red again; a voided case needs a new red and its green, or a person's signature; ${NEW_PACKAGE_LIMIT}`

/** The route after `ROLLBACK_LINE` when every case a red run flagged keeps an earlier red that still counts. */
export const ROLLBACK_EARLIER_RED =
	'not counted, and not needed: each case above keeps its earlier red, which still counts; tdd green then takes production not moved back'

/** What every rollback refusal line starts with; the `refused` entry's reason is the line without it. */
export const ROLLBACK_REFUSAL_PREFIX = 'red refused: '

/**
 * The refusals of a red taken on production that went back on the lot's greens (LEH-SKW A3): the whole state is one
 * the lot left after a green (`{at}` that green's time, `{case}` its case), or a guard case green at `{at}` fails at
 * this production.
 */
export const ROLLBACK_REFUSALS = {
	wholeState:
		'red refused: production is back at a state the lot left at {at} after the green of {case} (rollback)',
	guard:
		'red refused: {case}, green at {at}, fails at this production: production went back on a green',
} as const

/**
 * A red refused whole because production moved while its guard cases ran in a runner call of their own (LEH-SKW
 * station decision D11): no receipt, no freeze, run it again.
 */
export const PRODUCTION_MOVED_REFUSAL =
	'red refused: production changed while the guard cases ran; run tdd red again'

/**
 * The route a rollback refusal ends with, per refusal kind (every route is one the engine takes): `{lot}` the lot's
 * name, or `<lot>` when the run knows none. A guard case holds a red receipt, so no accept counts for it.
 */
export const ROLLBACK_ROUTE = {
	wholeState: `if the revert is honest: ${ROLLBACK_UNCOUNTED_ROUTES.red}; ${ROLLBACK_NO_GREEN_ROUTE}`,
	guard:
		'if the revert is honest: a case named above stays a guard until its own call changes (a change outside its call keeps it one), and holds a red receipt, so no accept counts for it; in the test station (lot station {lot} start test-writer --step <n>), either edit its call to what production does now (lot revised <case> "<reason>", then tdd red), or put its test file back as its last red froze it, run tdd green <file> at this production, make the change again and run tdd red; a case deleted instead keeps its red until a person retires it (lot gone <case> <reason> --by <person> --lot {lot}, from the main checkout)',
} as const

/** The lot a rollback route names when the run reaches no lot store. */
export const ROLLBACK_ROUTE_NO_LOT = '<lot>'

/** The line of a guard case that failed in the red's run and passed alone (the run goes on). */
export const GUARD_FLAKY_LINE = '{case} failed once, passed alone (flaky?)'

/** The receipt kinds whose case guards a later red (LEH-SKW A3): its last proof stands green. */
export const GUARD_RECEIPT_KINDS: readonly string[] = ['green', 'kept']

/** The vitest option naming the files run before every test file: suite infrastructure, production for tdd. */
export const SETUP_FILES_PROPERTY = 'setupFiles'

/** A `setupFiles` or `globalSetup` value tdd cannot read, on `tdd status`: `{config}`, `{property}`, `{text}`. */
export const UNREAD_SETUP_LINE =
	'unread  {config} {property}  {text}: tdd cannot read which files it names; they count as test code'

/** Between the parts of an own-code statement's identity: its scope's titles, its kind, its target, its names. */
export const OWN_CODE_SEPARATOR = '\0'

/** Before an import's specifier that resolves nowhere, as an own-code target. */
export const UNRESOLVED_TARGET_PREFIX = '?'

/** How many same-file consts a config value is followed through (`const A = [...B]`, `const B = [C]`). */
export const CONST_FOLLOW_DEPTH = 8

/** The vitest config property naming the files run once around the whole run (`globalSetup`): suite infrastructure. */
export const GLOBAL_SETUP_PROPERTY = 'globalSetup'

/** Config files a test project is declared in: where a test file's import aliases come from. */
export const TEST_CONFIG_FILES = [
	'vitest.config.ts',
	'vitest.config.mts',
	'vitest.config.js',
	'vitest.config.mjs',
	'vitest.workspace.ts',
	'vite.config.ts',
	'vite.config.mts',
	'vite.config.js',
	'vite.config.mjs',
] as const

/** The refusal reason of a case whose id another case of the run shares: `{count}`, `{lines}` and `{hint}` filled in. */
export const DUPLICATE_ID_REASON = '{count} cases share this id (lines {lines}): {hint}'

/** The hint of a duplicate whose title is a table's format (an `.each` / `.for` call): its rows print alike. */
export const DUPLICATE_HINT_TABLE =
	'two rows give the same whole title: name each row by a short distinct field (`$name`)'

/** The hint of a duplicate whose title is a plain one. */
export const DUPLICATE_HINT_RENAME = 'rename one'

/** What a case without a location prints in the lines of a duplicate. */
export const UNKNOWN_LINE = '?'

/** The label of the line of a duplicate a run does not judge. */
export const DUPLICATE_LABEL = 'duplicate'

/** The detail of a group's line (the gate's tdd step, the hand-over card): `{lines}` its members' lines. */
export const DUPLICATE_LINES_DETAIL = 'lines {lines}'

/** The label of a group's line on the hand-over card, after its failed mark. */
export const DUPLICATE_CARD_LABEL = 'duplicate id'

/** The gate's tdd step reason when duplicate ids exist: `{count}` files, `{files}` their paths. */
export const DUPLICATE_GATE_REASON = 'duplicate case ids in {count} file(s): {files}'

/** Where the tdd base came from: `--base`, the lot base (`{ref}` how lines name its ref), HEAD when no base branch is found. */
export const TDD_BASE_SOURCES = {
	flag: '--base',
	lotBase: 'lot base {ref}',
	lotBaseJoined: 'lot base {ref} joined with {base}',
	gateBase: "lot base, the gate's own",
	head: 'HEAD (no base branch found)',
} as const

/** The line the gate's tdd step shows beside the base it measured from: `{commit}` a short id, `{source}` as above. */
export const TDD_BASE_LINE = 'tdd base: {commit} ({source})'

/**
 * Why a test file of a run reports no case (a refusal): `{config}` the vitest config that holds the file and that the
 * default config does not list.
 */
export const ZERO_CASE_REASONS = {
	otherConfig:
		'ran no case: the file belongs to {config}, which the default config does not list (projects)',
	noCase: 'ran no case of the file',
	allSkipped: 'every case is skipped',
	skippedAtRun: SKIPPED_AT_RUN_REASON,
} as const

/** The zero-case refusals whose cases the state lists with hashes (a person accept reaches them). */
export const LISTED_ZERO_CASE_REASONS: readonly string[] = [
	ZERO_CASE_REASONS.allSkipped,
	ZERO_CASE_REASONS.skippedAtRun,
]

/**
 * The line of a selected file no runner takes (no vitest config includes it, it imports no `node:test`): it leaves
 * the selection, never refused nor frozen.
 */
export const NOT_A_VITEST_FILE_LINE =
	'not a test file of a known runner (no vitest config includes it, no node:test import)'

/** The label of a refused file's or case's line (`refused  <file>  <reason>`). */
export const REFUSED_LABEL = 'refused'

/** The label of that line (`outside  <file>  <line>`): no case line, never counted as a refusal. */
export const NOT_A_VITEST_FILE_LABEL = 'outside'

/**
 * The line of a pytest file a conftest leaves out of collection (`outside  <file>  <line>`): pytest collects a file
 * named on its command line whatever a conftest says, so the cli's plugin asks pytest's own ignore hook.
 */
export const PYTEST_IGNORED_FILE_LINE =
	"not a test file pytest collects (a conftest's collect_ignore, collect_ignore_glob or pytest_ignore_collect leaves it out)"

/** The case states of a run that ran no case: skipped (`.skip`, `.todo`) or never started. */
export const NOT_RUN_CASE_STATES: readonly string[] = ['skipped', 'pending']

/** A vitest config of the package root: `vitest.config.ts`, `vitest.unit.config.mts`... */
export const VITEST_CONFIG_FILE_PATTERN = /^vitest(\.[^.]+)*\.config\.[cm]?[jt]s$/

/** The vite config of the package root: vitest reads it when no `vitest.config.*` exists. */
export const VITE_CONFIG_FILE_PATTERN = /^vite\.config\.[cm]?[jt]s$/

/** The config a vitest run with no `--config` reads: the first of these that exists. */
export const DEFAULT_CONFIG_FILES: readonly string[] = [
	'vitest.config.ts',
	'vitest.config.mts',
	'vitest.config.cts',
	'vitest.config.js',
	'vitest.config.mjs',
	'vitest.config.cjs',
	'vite.config.ts',
	'vite.config.mts',
	'vite.config.cts',
	'vite.config.js',
	'vite.config.mjs',
	'vite.config.cjs',
]

/** vitest's default `test.include` (`**\/*.{test,spec}.?(c|m)[jt]s?(x)`), its alternatives as braces. */
export const DEFAULT_VITEST_INCLUDE: readonly string[] = ['**/*.{test,spec}.{,c,m}{j,t}s{,x}']

/** vitest's default `test.exclude`. */
export const DEFAULT_VITEST_EXCLUDE: readonly string[] = ['**/node_modules/**', '**/.git/**']

/** The fields of a vitest config tdd reads to know which config holds a test file. */
export const VITEST_CONFIG_PROPERTIES = {
	test: 'test',
	include: 'include',
	exclude: 'exclude',
	projects: 'projects',
} as const

/** The flag of a red a revised case earned on the base's production (its file frozen as at any red). */
export const RED_ON_BASE_FLAG = 'red on base'

/** A revised case that passes on the base's production too: the revision proves nothing; accept it or prove it red. */
export const PASSES_ON_BASE_TOO =
	'passes on the base too: the revision proves nothing; prove it red or accept it: lot accept <case> <reason>'

/**
 * A revised case that passes on the base's production too and holds a red receipt at any case hash: its red leaves an
 * accept no evidence (design LEH-SKW A1 row 1, `lastRedReceiptOf`), so only a new red proves it. Never base evidence.
 */
export const PASSES_ON_BASE_TOO_AFTER_RED =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: in a test-writer station edit the test so it fails on the unchanged production (lot revised), then tdd red; when the case is a guard by nature, a person voids its red: lot voided <case> <reason>'

/**
 * The text of `PASSES_ON_BASE_TOO_AFTER_RED` stored in the ledgers of lots started before it named `lot voided`:
 * read as the same refusal, never written. Deleted when no ledger carries it.
 */
export const PASSES_ON_BASE_TOO_AFTER_RED_PRIOR =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: an edit that makes the case fail, then tdd red'

/** The name prefix of the folder a reporting run writes its report and inputs in: removed when the run ends. */
export const REPORTING_RUN_FOLDER_PREFIX = 'dialecte-tdd-'

/** The name prefix of the folder a collect-only run of the base's tree works in: removed when the run ends. */
export const BASE_COLLECT_FOLDER_PREFIX = 'dialecte-base-collect-'

/** The name prefix of the throwaway folder a base run works in, in the scratch root: removed when the run ends. */
export const BASE_RED_FOLDER_PREFIX = 'dialecte-base-red-'

/** The file in which cli versions before the scratch root named a base run's owner (its scratch.json does now). */
export const BASE_RED_OWNER_FILE = 'owner.pid'

/** The folder of a base run's throwaway folder the base's tree is written into, beside its owner file. */
export const BASE_RED_TREE_FOLDER = 'tree'

/**
 * What a thrown error that is a missing file or path is, by its code or name: node's (and an OSError's) `ENOENT`,
 * Python's `FileNotFoundError`, node's module-not-found codes when the module is a relative or absolute path (the
 * path is only in the message). On a base copy, an input git ignores that the copy lacks.
 */
export const MISSING_FILE_CODE = 'ENOENT'
export const MISSING_FILE_ERROR_NAME = 'FileNotFoundError'
export const MODULE_NOT_FOUND_CODES: readonly string[] = [
	'ERR_MODULE_NOT_FOUND',
	'MODULE_NOT_FOUND',
]
export const MODULE_PATH_NOT_FOUND_PATTERN =
	/Cannot find (?:module|package) ['"](?:\.{1,2}[\\/]|[\\/])/

/**
 * The failure kinds of a thrown error a base run may blame on a missing input: never an assertion or a stub's
 * red, whatever their message says.
 */
export const MISSING_INPUT_KINDS: readonly FailureKind[] = [
	'error',
	'error-in-production',
	'type-error',
]

/**
 * The failure kinds a name the lot adds can explain at the base (a base run that fails for one of these while the case
 * reads such a name cannot run there): a thrown error, a type error, a missing export.
 */
export const LOT_SYMBOL_KINDS: readonly FailureKind[] = ['error', 'type-error', 'missing-export']

/**
 * The entries of a `node_modules` folder a tool writes its caches into (Vite's `.vite` and `.vite-temp`, `.cache`):
 * never linked into a base copy, so a base run writes its own there.
 */
export const NODE_MODULES_CACHE_ENTRY_PATTERN = /^\.(?:vite|cache)/

/** A revised case whose base run failed on a missing file or path: the base copy lacks what git ignores. */
export const BASE_LACKS_IGNORED_INPUT = 'the base copy lacks a git-ignored input, not a proof'

/** The line printed under a case the base cannot run because the lot adds a name it reads (`{file}`, `{names}`, `{target}`). */
export const BASE_LACKS_LOT_SYMBOL_LINE =
	'  cannot run at base: {file} reads {names} of {target}, which the lot adds'

/** What the line names for a namespace read or a side-effect import of a target the base lacks. */
export const LOT_SYMBOL_ALL_NAMES = 'its exports'

/**
 * Appended after `; ` to the refusal of a case the base cannot judge (a load failure on a module the lot adds, a
 * missing input, a name the lot adds that the case reads): a covered case whose entry is a file or glob entry, or a case
 * that ran green with no entry, in a lot. `{lot}` the lot id, `{case}` the case id as tdd prints it.
 */
export const BASE_CANNOT_JUDGE_ROUTE =
	'the base cannot run it: in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {case} <reason>, then tdd red records it revised'

/**
 * The line after the case lines when the one base run of a red run's covered cases fails as a whole: `{count}` the cases,
 * `{reason}` the run's reason, `{commands}` one `dialecte tdd red <file>` per covered file, joined with `; `.
 */
export const COVERED_BASE_RUN_REFUSED =
	'base run: {count} covered case(s) refused together ({reason}); run them by file: {commands}'

/** A pytest base run refused: the lot's interpreter imports the package from the lot's tree. */
export const INSTALLED_EDITABLE =
	"the package is installed editable: a base run would import the lot's code"

/** A revised case the base run did not run (skipped there, or not found): the base proves nothing of it. */
export const DID_NOT_RUN_ON_BASE = 'did not run on the base: the revision proves nothing'

/** A revised case that failed on the base without an error to classify: no red. */
export const FAILED_ON_BASE_WITHOUT_ERROR = 'failed on the base without an error'

/** The tree entry a base run's copy links to the package's `node_modules`: never a file of the base. */
export const NODE_MODULES_FOLDER = 'node_modules'

/** The folders a walk of a tree outside git leaves out: installed packages, a repository's own folder, built output. */
export const TREE_SKIPPED_FOLDERS: readonly string[] = [NODE_MODULES_FOLDER, '.git', 'dist']

/** The probe of a package's vitest projects, next to the cli's entry (built) or next to this file (sources). */
export const PROBE_FILE_NAMES = ['tdd-vitest-projects.js', 'tdd-vitest-projects.ts'] as const

/** A changed test file mocking a module that a project sharing modules between files runs: refused. */
export const MODULE_MOCK_REFUSAL =
	'mocks a module ({call}, line {line}) in the {project} project, which shares modules between files: CI loads the module before the mock - test it without a module mock, or move the file to a project that isolates files'

/** The receipt reason of a case or file refused for a module mock in a project sharing modules between files. */
export const MODULE_MOCK_REASON = 'module mock'

/** The environment every vitest run of tdd adds (and the probe of its projects): CI's, without colours. */
export const VITEST_RUN_ENVIRONMENT: Readonly<Record<string, string>> = {
	CI: 'true',
	FORCE_COLOR: '0',
	NO_COLOR: '1',
}

/** The environment variable naming the probe's input file (`VitestProbeInput`). */
export const PROBE_INPUT_VARIABLE = 'DIALECTE_TDD_PROBE_INPUT'

/** Where the vitest package of an installation sits, relative to the folder holding its `node_modules`. */
export const VITEST_PACKAGE_PATH = ['node_modules', 'vitest'] as const

/** The operators that end a shell command, longest first: a command reads up to the next one. */
export const SHELL_COMMAND_OPERATORS = ['&&', '||', '\n', ';', '|', '&'] as const

/**
 * Shell builtins and plain tools a CI command may run (`tee` copies output): none runs vitest (`cd` is read on its
 * own: only `cd .` stays here).
 */
export const SHELL_BUILTINS: readonly string[] = [
	'tee',
	'echo',
	'printf',
	'export',
	'set',
	'unset',
	'true',
	'false',
	'exit',
	':',
	'test',
	'[',
]

/** npm commands of a workflow step that install the package: they run no vitest of the package. */
export const NPM_INSTALL_COMMANDS: readonly string[] = ['ci', 'install', 'i']

/** npm options that point a command at another package's scripts. */
export const NPM_OTHER_PACKAGE_FLAGS: readonly string[] = ['-w', '--workspace', '--prefix']

/** The npm subcommands that run the script they name: `run <name>`, `run-script <name>`. */
export const NPM_RUN_SUBCOMMANDS: readonly string[] = ['run', 'run-script']

/** The npm subcommands that run the `test` script. */
export const NPM_TEST_SUBCOMMANDS: readonly string[] = ['test', 't']

/** The script `npm test` runs. */
export const NPM_TEST_SCRIPT = 'test'

/** The words that start the package's vitest in a CI command. */
export const VITEST_EXECUTABLES: readonly string[] = [
	'vitest',
	'node_modules/.bin/vitest',
	'./node_modules/.bin/vitest',
]

/** vitest subcommands that run no test: a `--project` of theirs selects nothing CI runs. */
export const VITEST_NON_RUN_SUBCOMMANDS: readonly string[] = ['list', 'bench', 'init']

/** vitest subcommands that run tests: the words after them are the run's. */
export const VITEST_RUN_SUBCOMMANDS: readonly string[] = ['run', 'watch', 'dev', 'related']

/** vitest options that point a run at another config than the package's own (the one probed). */
export const VITEST_OTHER_CONFIG_FLAGS: readonly string[] = [
	'--config',
	'-c',
	'--root',
	'-r',
	'--dir',
]

/** The option of a vitest run naming a project. */
export const VITEST_PROJECT_FLAG = '--project'

/** Why the reader of CI's vitest projects answers every project. */
export const CI_PROJECTS_REASONS = {
	noWorkflow: 'no {path}',
	yaml: '{path} does not parse as YAML: {message}',
	notAWorkflow: '{path} holds no jobs',
	uses: '{path} uses {uses}, which is not read',
	workingDirectory: '{path} runs in working-directory {directory}, which is not read',
	noVitestRun: '{path} runs no vitest project',
	expansion: '{command} names its project through {word}, which is not read',
	fileFilter: '{command} filters its files ({word}), which is not read',
	sharing: '{command} sets how its files share modules ({flag}), which is not read',
	otherPackage: '{command} runs another package ({flag})',
	otherConfig: '{command} runs another config than the package one ({flag})',
	noProject: '{command} names no project',
	unreadScript: '{script} ({command}) is not read',
	unreadStep: '{path} runs {command}, which is not read',
	noScript: '{command} runs no script of the package',
	otherManager: '{command}: {manager} runs are not read',
} as const

/** The source of CI's projects read through npm scripts (the workflow alone: its path). */
export const CI_PROJECTS_SOURCE_WITH_SCRIPTS = '{path} through its npm scripts {scripts}'

/** The lines a tdd command prints before its run: which projects it runs its vitest files in. */
export const VITEST_SELECTION_NOTES = {
	projects: 'vitest projects: {names} (as {source} runs them)',
	all: 'vitest projects: all ({reason})',
	outside: "not in CI's projects: {file}",
} as const

/** A CI project name the package's config does not resolve: the run fails, naming it. */
export const UNDECLARED_CI_PROJECT =
	'tdd: CI runs vitest --project {name} ({source}), which this config does not declare'

/** A head CI project name the base copy's config lacks: the base run fails, naming it. */
export const BASE_LACKS_CI_PROJECT =
	'the base config declares no vitest project {name} (CI runs it at the head; base {base})'

/** No package vitest binary: its projects cannot be probed, every project runs. */
export const NO_VITEST_TO_PROBE =
	'no node_modules/.bin/vitest beside a vitest package: its projects are not read'

/** vitest's utility binding, global or imported from `vitest`: `vi.mock(...)` mocks a module. */
export const VITEST_VI_BINDING = 'vi'

/** A leading `NAME=value` of a shell command: an assignment, read past. */
export const SHELL_ASSIGNMENT_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*=/

/** The vitest pools that run each file in its own VM context: a file never sees another file's modules. */
export const VITEST_VM_POOLS: readonly string[] = ['vmForks', 'vmThreads']

/** The command that changes the shell's folder, and the folders that keep it in the package. */
export const SHELL_CD_COMMAND = 'cd'
export const SAME_FOLDERS: readonly string[] = ['.', './']

/** A `uses:` or path naming a file of the repository itself. */
export const LOCAL_PATH_PREFIX = './'

/** `node -e '...'` / `--eval` / `-p`: inline code, no test run. */
export const NODE_COMMAND = 'node'
export const NODE_EVAL_FLAGS: readonly string[] = ['-e', '--eval', '-p']

/** Package managers whose runs the reader does not follow. */
export const OTHER_PACKAGE_MANAGERS: readonly string[] = ['pnpm', 'yarn']

/** npm, npx and their words the reader follows. */
export const NPM_COMMAND = 'npm'
export const NPX_COMMAND = 'npx'
export const NPM_EXEC_SUBCOMMAND = 'exec'
export const ARGUMENTS_SEPARATOR = '--'

/** `npx playwright install`: installs browsers, runs no test. */
export const PLAYWRIGHT_INSTALL: readonly string[] = ['playwright', 'install']

/**
 * vitest options taking their value as the next word: that word is no file filter. The run options of vitest 4.1.12
 * that name an argument (`<x>` or `[x]`), with their shorthands (`-r -c -u -t`), as its own table lists them
 * (`cliOptionsConfig` in `vitest/dist/chunks/cac.*.js`, printed by `vitest --help --expand-help`); `--minWorkers`
 * stays for older vitest. A boolean option is not here: it takes no value.
 */
export const VITEST_VALUE_FLAGS: readonly string[] = [
	'--project',
	'-t',
	'--testNamePattern',
	'--shard',
	'--reporter',
	'--outputFile',
	'--retry',
	'--pool',
	'--environment',
	'--maxWorkers',
	'--minWorkers',
	'--bail',
	'--testTimeout',
	'--hookTimeout',
	'--mode',
	'--exclude',
	'--browser',
	'--browser.name',
	'--sequence.seed',
	'--coverage.reporter',
	'--root',
	'-r',
	'--config',
	'-c',
	'--update',
	'-u',
	'--dir',
	'--api',
	'--api.port',
	'--api.host',
	'--silent',
	'--coverage.provider',
	'--coverage.include',
	'--coverage.exclude',
	'--coverage.reportsDirectory',
	'--coverage.thresholds.autoUpdate',
	'--coverage.thresholds.lines',
	'--coverage.thresholds.functions',
	'--coverage.thresholds.branches',
	'--coverage.thresholds.statements',
	'--coverage.ignoreClassMethods',
	'--coverage.processingConcurrency',
	'--coverage.customProviderModule',
	'--coverage.watermarks.statements',
	'--coverage.watermarks.lines',
	'--coverage.watermarks.branches',
	'--coverage.watermarks.functions',
	'--coverage.changed',
	'--coverage.htmlDir',
	'--browser.api',
	'--browser.api.port',
	'--browser.api.host',
	'--browser.detailsPanelPosition',
	'--browser.connectTimeout',
	'--browser.trace',
	'--browser.locators',
	'--execArgv',
	'--vmMemoryLimit',
	'--changed',
	'--sequence',
	'--sequence.hooks',
	'--sequence.setupFiles',
	'--inspect',
	'--inspectBrk',
	'--retry.count',
	'--retry.delay',
	'--retry.condition',
	'--diff',
	'--diff.aAnnotation',
	'--diff.aIndicator',
	'--diff.bAnnotation',
	'--diff.bIndicator',
	'--diff.commonIndicator',
	'--diff.contextLines',
	'--diff.emptyFirstOrLastLinePlaceholder',
	'--diff.maxDepth',
	'--diff.truncateThreshold',
	'--diff.truncateAnnotation',
	'--typecheck.checker',
	'--typecheck.tsconfig',
	'--typecheck.spawnTimeout',
	'--slowTestThreshold',
	'--teardownTimeout',
	'--maxConcurrency',
	'--expect.poll.interval',
	'--expect.poll.timeout',
	'--attachmentsDir',
	'--configLoader',
	'--mergeReports',
	'--listTags',
	'--tagsFilter',
	'--experimental',
	'--experimental.importDurations.print',
	'--experimental.importDurations.limit',
	'--experimental.importDurations.thresholds.warn',
	'--experimental.importDurations.thresholds.danger',
	'--experimental.vcsProvider',
]

/**
 * vitest options that take no value: a following `true` or `false` is theirs (`--coverage.enabled true`), any other
 * word is not. The run options of vitest 4.1.12 with no argument, in their long camel spelling only (no shorthand such as `-w`): in its dashed
 * spelling (`--pass-with-no-tests`) vitest's parser does not know the option as a boolean and takes the next word, a
 * `--no-x` word takes nothing; neither is read as a boolean here.
 */
export const VITEST_BOOLEAN_FLAGS: readonly string[] = [
	'--watch',
	'--ui',
	'--open',
	'--api.strictPort',
	'--api.allowExec',
	'--api.allowWrite',
	'--hideSkippedTests',
	'--coverage',
	'--coverage.enabled',
	'--coverage.clean',
	'--coverage.cleanOnRerun',
	'--coverage.reportOnFailure',
	'--coverage.allowExternal',
	'--coverage.skipFull',
	'--coverage.thresholds.100',
	'--coverage.thresholds.perFile',
	'--coverage.excludeAfterRemap',
	'--isolate',
	'--globals',
	'--dom',
	'--browser.enabled',
	'--browser.headless',
	'--browser.api.strictPort',
	'--browser.api.allowExec',
	'--browser.api.allowWrite',
	'--browser.isolate',
	'--browser.ui',
	'--browser.fileParallelism',
	'--browser.trackUnhandledErrors',
	'--browser.locators.exact',
	'--fileParallelism',
	'--passWithNoTests',
	'--logHeapUsage',
	'--detectAsyncLeaks',
	'--allowOnly',
	'--dangerouslyIgnoreUnhandledErrors',
	'--sequence.shuffle',
	'--sequence.shuffle.files',
	'--sequence.shuffle.tests',
	'--sequence.concurrent',
	'--diff.expand',
	'--diff.includeChangeCounts',
	'--diff.omitAnnotationLines',
	'--diff.printBasicPrototype',
	'--expandSnapshotDiff',
	'--disableConsoleIntercept',
	'--typecheck',
	'--typecheck.enabled',
	'--typecheck.only',
	'--typecheck.allowJs',
	'--typecheck.ignoreSourceErrors',
	'--cache',
	'--expect',
	'--expect.requireAssertions',
	'--expect.poll',
	'--printConsoleTrace',
	'--includeTaskLocation',
	'--run',
	'--clearScreen',
	'--standalone',
	'--clearCache',
	'--strictTags',
	'--experimental.fsModuleCache',
	'--experimental.importDurations',
	'--experimental.importDurations.failOnDanger',
	'--experimental.importDurations.thresholds',
	'--experimental.viteModuleRunner',
	'--experimental.nodeLoader',
	'--experimental.preParse',
]

/** The words a boolean vitest option takes as its value. */
export const VITEST_BOOLEAN_VALUES: readonly string[] = ['true', 'false']

/** The prefix of a long vitest option. */
export const VITEST_LONG_FLAG_PREFIX = '--'

/** A dashed segment of a long option, which its camel spelling turns into a capital. */
export const VITEST_DASHED_SEGMENT_PATTERN = /-([a-z])/g

/** The character that opens a shell expansion (`$VAR`, `${{ ... }}`, `$(...)`): its value is not read. */
export const SHELL_EXPANSION_MARK = '$'

/** The characters a backslash escapes inside double quotes (POSIX). */
export const DOUBLE_QUOTE_ESCAPES = '\\"$`\n'

/** The vitest `vi` methods that mock a module. */
export const MODULE_MOCK_METHODS: readonly string[] = ['mock', 'doMock']

/** How long the probe of a package's vitest projects may take: past it, stopped, the run fails naming it. */
export const PROBE_TIMEOUT_MS = 60_000

/** The npx fallback: the projects are not read, so a file's module mock is not checked. */
export const MODULE_MOCK_UNCHECKED =
	'module mock refusal skipped: no node_modules/.bin/vitest to read the projects from'

/** A shell redirection word (`>`, `>>`, `<`, `2>`, `&>`, `2>&1`): its operator, then a target attached or next. */
export const SHELL_REDIRECTION_PATTERN = /^(?:\d*|&)(?:>>?|<)(?:&\d+|&-)?/

/** A redirection that duplicates a stream (`2>&1`): no target word follows it. */
export const SHELL_DUPLICATION_PATTERN = /&(?:\d+|-)$/

/** The progress step of a probe of the vitest projects run outside a test run's step. */
export const VITEST_PROJECTS_STEP = 'vitest projects'

/** A probe that answered no projects: its failure named as the probe's, never the test run's. */
export const PROBE_FAILURE = 'tdd: the probe of the vitest projects of {root}: {failure}'

/** Step actions that set the job up and run no test: any other `uses:` may run vitest. Matched by name, any ref. */
export const STEP_SETUP_ACTIONS: readonly string[] = [
	'actions/checkout',
	'actions/setup-node',
	'actions/setup-python',
	'actions/cache',
	'actions/upload-artifact',
	'actions/download-artifact',
]

/** The separator of an action's name and its ref (`actions/checkout@v6`). */
export const ACTION_REF_SEPARATOR = '@'

/** vitest options that change how a run's files share modules: the probed isolation no longer holds. */
export const VITEST_SHARING_FLAGS: readonly string[] = [
	'--no-isolate',
	'--isolate=false',
	'--browser.isolate=false',
	'--no-browser.isolate',
]

/** vitest's pool option: any pool chosen on the command line overrides the config's. */
export const VITEST_POOL_FLAG = '--pool'

/** vitest's own export of `vi` under its other name (`import { vitest } from 'vitest'`). */
export const VITEST_VITEST_BINDING = 'vitest'

/** The global object: `globalThis.vi` is vitest's global `vi`. */
export const GLOBAL_THIS = 'globalThis'

/** The probe wrote no report: the failure it is named with. */
export const PROBE_NO_REPORT = 'it wrote no report'

/** vitest could not resolve the projects of the package. */
export const PROBE_UNRESOLVED = 'tdd: vitest could not resolve the projects of {root}: {reason}'

/** The vitest of the package lacks an API the probe calls: its version and the API named. */
export const PROBE_MISSING_API =
	'vitest {version} has no {api}: the probe of the vitest projects expects vitest 4 ({api})'

/** The vitest APIs the probe calls, named in its refusal when the package's vitest lacks one. */
export const VITEST_PROBE_APIS = {
	nodeEntry: 'vitest/node export',
	createVitest: 'createVitest',
	projects: 'Vitest.projects',
	matchesTestGlob: 'TestProject.matchesTestGlob',
} as const

/** The export of the vitest package the probe imports. */
export const VITEST_NODE_EXPORT = './node'

/** A vitest package whose manifest names no version. */
export const VITEST_VERSION_UNKNOWN = '(version unknown)'

// --- the evidence of an accept and of a revision (design LEH-SKW A1, A2) ---

/** The verdict a ran-green case gets on the lot base when it passes there: the behaviour existed. */
export const PASSES_ON_LOT_BASE = 'it ran green and passes on the lot base: existing behaviour'

/**
 * The refusals that record a case passing on the lot base at its case hash, the evidence `base` of an accept (A1 row
 * 3): a ran-green case's base verdict, and a revised case passing on the base too.
 */
export const BASE_PASS_REFUSALS: readonly string[] = [PASSES_ON_LOT_BASE, PASSES_ON_BASE_TOO]

/** The verdict a ran-green case gets on the lot base when it fails there on an assertion: written after the code. */
export const WRITTEN_AFTER_CODE = 'it ran green and fails on the lot base: written after the code'

/** The verdict a ran-green case gets when the lot base fails it before its assertion: `{outcome}` how it failed. */
export const BASE_CANNOT_JUDGE = `${PROVES_NOTHING}; the lot base cannot judge it: {outcome}`

/** The floor of the base run's wall-clock bound in milliseconds: a base run is never bounded tighter than this. */
export const BASE_RUN_FLOOR_MS = 120_000

/** How many times the head's own run time the base run may take, above the floor. */
export const BASE_RUN_MULTIPLE = 5

/** The cap of the base run's wall-clock bound in milliseconds: a long head run never makes a loop wait longer. */
export const BASE_RUN_CAP_MS = 1_800_000

/** The name a lot takes in a line of the evidence reader when its caller names none. */
export const UNNAMED_LOT = '<lot>'

/** The evidence reader's lines of a case without evidence (`{case}`, `{at}`, `{lot}`, `{reason}`). */
export const ACCEPT_EVIDENCE_NONE = {
	hasRed:
		'{case} has a red receipt of {at}: it can be proven; an edited test goes back to the test station (lot station {lot} start test-writer --step <n>, lot revised, tdd red)',
	lastRefusal: '{case}: {reason} ({at}); an accept records what tdd saw',
	noRun: '{case}: no tdd red run at this version; run tdd red first',
	fileChanged: '{case}: its test file changed since its evidence; tdd red or tdd green confirms it',
} as const

/** The prefix of an accept's reason, by its evidence: `{at}` the round red's time, `{round}` its round. */
export const ACCEPT_REASON_PREFIXES = {
	base: 'existing behaviour (passes on the lot base): ',
	round: 'red on round-{round} ({at}): ',
} as const

/** What a consumer shows on the line of a case an unverified entry names: `{why}` the reader's. */
export const UNVERIFIED_ACCEPT_LINE = 'accept without evidence: {why}'
export const UNVERIFIED_REVISION_LINE = 'revised without its test station: {why}'

/** The flag a person accept carries wherever it counts: `{who}` the signer. */
export const PERSON_ACCEPT_FLAG = 'accepted by {who} without evidence'

/** Why an entry of the lot file is read unverified (`{start}`, `{end}`, `{at}` times). */
export const UNVERIFIED_WHY = {
	noLotStore: 'no lot store is reachable from this package',
	noAcceptLine: 'the lot store holds no accept line for it',
	caseChanged: 'its evidence is of another version of the case',
	notRead: 'no case of this run has that name',
	retiredRevised: 'retired: revised',
	noRevisionLine: 'the lot store holds no revision line for it',
	startNotInEvents: "no test-writer start at {start} in the lot's events",
	beforeStart: 'the revision ({at}) is before the test-writer start at {start}',
	afterEnd: 'the test-writer run started {start} ended at {end}, before the revision ({at})',
} as const

/** The station that revises tests: the only one a `lot revised` may run in. */
export const REVISING_STATION = 'test-writer'

/** The prefix of an evidence of a round red: `round-<k>`. */
export const ROUND_EVIDENCE_PREFIX = 'round-'

/**
 * The refusal of a named file matching no test file of the change; `{written}` the word as written, `{readAs}` empty
 * or ` (read as <path>)`, `{closest}` the closest changed test files and `{count}` how many changed.
 */
export const TDD_UNMATCHED_NAME =
	'tdd {subcommand}: {written}{readAs} is no test file new or changed since the base - closest: {closest} (of {count} changed)'

/** The same when the change holds no test file. */
export const TDD_UNMATCHED_NAME_NO_CHANGE =
	'tdd {subcommand}: {written}{readAs} is no test file new or changed since the base - no test file changed since the base'

/** The most changed test files an unmatched-name refusal offers. */
export const TDD_UNMATCHED_CLOSEST_LIMIT = 3

/** The refusal of `tdd status` given a test file or a case. */
export const TDD_STATUS_TAKES_NO_WORD =
	'tdd status: takes no test file or case - run tdd status for every case of the change'

/** The production files a base run lays over the base copy when the lot adds them: constants and types files. */
export const OVERLAID_ROLE_PATTERN = /\.(constants|types)\.ts$/

/** The status line's note on a case judged with lot-added files laid over the base; `{files}` the files, comma separated. */
export const OVERLAID_NOTE = 'with {files} laid over the base'

/** The status line's note on the laid-over files that the lot modifies (by additions only); `{files}` the files, comma separated. */
export const OVERLAID_ADDITIVE_NOTE = 'of which {files} modified by additions only'

/**
 * The refusal of a case failing by a red kind that itself reads a name the lot adds to a constants or types file it
 * modifies beyond additions: it may be a false red; `{reads}` each read (`DECLINED_READ`), joined with `; `.
 */
export const OVERLAY_DECLINED_RED =
	'its red on the base may be an undefined read, not a proof: the case reads {reads}, which the base lacks; assert what the production does, with that value written in the test code in place of the name, then run tdd red again'

/** One read of `OVERLAY_DECLINED_RED`: `{name}` the name (or `LOT_SYMBOL_ALL_NAMES`), `{file}` the declined file. */
export const DECLINED_READ = '{name} of {file}'

/** What a run says when the ledger's record lock was not taken in time; `{refusal}` the lock's line naming the holder. */
export const LEDGER_LOCK_REFUSAL = "{refusal}; the run's receipts are not written"

/** Printed once under a red's case lines when a case is refused for a missing export. */
export const MISSING_EXPORT_ROUTE =
	'a value a test asserts is no stub: write the expected text in the test; the implementer adds the constant; a function or class the test imports is a stub, a type is written beside it'
