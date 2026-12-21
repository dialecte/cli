/** The declared map of the commands: family, summary, usage lines, exit codes and one example each. */
import { VERB_PLACES } from '../cli-floor/verb-places.constants.ts'
import { VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { renamedEntriesOf } from '../review-rounds/review-round-verbs.ts'
import { placesNoteOf } from './verb-places-section.ts'

import type { CommandFamily, CommandMap } from './command-map.types.ts'

/** The families, in the order the help prints them. */
export const COMMAND_FAMILIES: readonly CommandFamily[] = [
	'Discover',
	'Use',
	'Grow',
	'Plan',
	'Check',
	'Hand over',
	'Workspace',
	'Maintain',
]

/** The first line of the global help. */
export const GLOBAL_HELP_TITLE = 'dialecte - the Dialecte cli: discover, use and grow a Dialecte'

/** The lines under the families: where the rest of the help is. */
export const GLOBAL_HELP_FOOTER = [
	'dialecte <command> --help      that command only',
	'dialecte --help --json         every command, verb, flag and exit code',
] as const

/**
 * The flags of the zero-config commands (coverage, bench, narrowing, audit), each with its value: the global
 * notes print them, and a usage line's `[zero-config flags]` stands for them.
 */
export const ZERO_CONFIG_FLAGS = {
	overrides: [
		'--namespace <Name>',
		'--entry <import>',
		'--constants-dir <dir>',
		'--out <dir>',
		'--version <v>',
		'--tsconfig <f>',
	],
	formatting: ['--format-config <path>', '--no-format'],
} as const

/** What a usage line writes in place of the zero-config flags. */
export const ZERO_CONFIG_USAGE = '[zero-config flags]'

/** A flag of a usage line: `--name`, not inside a word. */
export const USAGE_FLAG_PATTERN = /(?<![\w-])--[a-z][a-z0-9-]*/g

/** A verb: a bare lowercase word (`finding`, `no-reuse`), not a placeholder, a file name or a flag. */
export const VERB_SHAPE_PATTERN = /^[a-z][a-z-]*$/

/** What holds for every command, after the footer of the global help. */
export const GLOBAL_HELP_NOTES = [
	'Exit codes: 0 an answer or green, 1 nothing found or a failed check, 2 usage or refused;',
	'a command says when it differs. --help or -h before -- prints that command only, runs nothing.',
	'',
	'Zero-config (coverage, bench, narrowing, audit): namespace = capitalized package name, versions',
	'from src/<version>/definition/; core is benched through a built-in test dialect. Override in the',
	'package.json "dialecte" field or with flags:',
	`  ${ZERO_CONFIG_FLAGS.overrides.join('  ')}`,
	`Generated files are formatted with the package's oxfmt: ${ZERO_CONFIG_FLAGS.formatting.join(' | ')}.`,
	'Env: COVERAGE_CHILD_CAP=N (cap child edges).',
] as const

/** The width the family names are padded to on their line of the global help. */
export const FAMILY_COLUMN_WIDTH = 12

/** The space between the commands of a family's line. */
export const FAMILY_COMMAND_SEPARATOR = '  '

/** The indentation of a section's usage lines, notes, exit codes and example. */
export const SECTION_INDENT = '  '

/** The most columns a note line of a section takes, its indentation included. */
export const NOTE_WIDTH = 100

/** The start of a note about one verb or flag (`run - ...`): its continuation lines hang under the text after it. */
export const NOTE_VERB_PATTERN = /^\S+ - /

/** The headings of a command section. */
export const SECTION_HEADINGS = {
	exitCodes: 'exit codes:',
	example: 'e.g.',
} as const

/** The words every usage line of a command starts with, before the command's name. */
export const USAGE_PREFIX = 'dialecte '

/** Every command, in family order; `record`, `review` and `recap` only say what replaced them. */
export const COMMAND_MAP: CommandMap = {
	api: {
		family: 'Discover',
		summary: 'Find a method by what you need (find), read its contract (show)',
		usage: [
			'dialecte api find "<need>" [--source] [--package <name>] [--limit 5] [--json]',
			'dialecte api show <path> [--package <name>] [--json]',
			'dialecte api show <file>#<name> [--json]',
		],
		notes: [
			'find - the methods whose intents, summary or name match the need, best first',
			'show - signature, summary, intents, routes, declaration, example (info.of, tx.addChild)',
			'--source - also the exported functions of the own package src/ (show src/lib/git.ts#readGit), cached in the git folder',
		],
		exitCodes: [],
		example: 'dialecte api find "add a child element"',
	},
	members: {
		family: 'Discover',
		summary: 'The members of an expression of the live types (doc.query, tx.lifecycle)',
		usage: ['dialecte members <expression> [--package <name>] [--version <v>] [--json]'],
		notes: [
			'one line per member of doc.query, doc.query.reference, tx.lifecycle.extract...; in an app, of the installed dialecte (--package / --version when several)',
		],
		exitCodes: [],
		example: 'dialecte members doc.query',
	},
	schema: {
		family: 'Discover',
		summary: 'What an element may hold and where: parents, children, attributes',
		usage: ['dialecte schema <Tag> [--under <Parent>] [--package <name>] [--json]'],
		notes: [
			'parents, children with how often, attributes, type, documentation; an unknown tag answers the closest',
			'a tag declared several ways is printed per declaration, with the parents holding each; --under <Parent> picks the one that parent holds',
		],
		exitCodes: [],
		example: 'dialecte schema Bay',
	},
	explain: {
		family: 'Discover',
		summary: 'What an error or diagnostic code means, when it is raised, the usual fix',
		usage: ['dialecte explain <code | key> [--package <name>] [--json]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte explain CONCURRENT_TRANSACTION',
	},
	standard: {
		family: 'Discover',
		summary:
			'Index and search the standards kept on this machine (DIALECTE_STANDARD: one folder per standard); the index lives in the cache',
		usage: [
			'dialecte standard index [--standard <id>] [--package <name>] [--rebuild] [--json]',
			'dialecte standard find "<terms>" [--standard <id>] [--package <name>] [--about <Tag>] [--limit <n>] [--json]',
			'dialecte standard show <file id>:<from>-<to> [--json]',
			'dialecte standard eval <gold.jsonl> [--standard <id>] [--package <name>] [--angles] [--packs [--effort low|medium|high]] [--reports <asks folder>] [--json]',
		],
		notes: [
			'the vocabulary - the tags, attributes and enumeration values of the installed dialectes (--package <name>: that one only); index, find and eval print it first',
			'index - builds (or reuses) the index of each standard folder, prints its quality per file',
			'find - the ranked slices of whole lines that hold the terms, then the clauses they refer to [linked]; --about <Tag> adds a tag of the installed dialectes',
			'show - the normalised text of a range of original lines; a file id is <standard id>/<file name without .md>',
			'eval - recall at 5 and 10 of find over a local gold file of { question, about?, expected: [{ file, quote }] } lines; the expected quotes are alternatives; --angles runs each question through the ask ladder (no fact read or written, no ask kept) and scores its merged slices; each gold line may also hold kind (fact | polarity | exception | not-in-text), answer and status',
			'eval --packs - the recall at 5 and 10 of the slices the round-1 readers are given (the ask ladder, no fact read or written, no ask kept, nothing written): reader A in its order, and the A and B slices together (A1, B1, A2, B2, a slice met twice kept once); --effort low|medium|high sets the readers (default medium)',
			'eval --reports - the agreed-wrong rate of recorded asks: the asks of an asks folder whose question equals a gold question are judged by their last answered round (a not-in-text item the readers did not agree not-in-text, an item with an answer they agreed not-in-text, a gold answer starting yes or no and the other verdict, a value its gold answer does not hold: wrong; no rule decides the rest: unjudged); rate = wrong over agreed and wrong, null (printed -) when nothing is judged; runs outside a package, writes nothing',
			'eval --json - schema 1; packs: { readerA: { recallAt5, recallAt10 }, union: { ... } } only with --packs, reports: { agreed, wrong, unjudged, rate } only with --reports',
			'the standard is never copied into a repository: its index is in $XDG_CACHE_HOME/dialecte (else ~/.cache/dialecte)',
			"the card's standard line - a lot's standard.json in state outside (its asks answered outside the documents) warns, and fails at effort high unless the record's confirmed flag is true (a person confirmed every outside answer; lot standard ... outside writes it false): the flag decides, never the note text",
		],
		exitCodes: [
			'1  index: no indexable file · find: nothing matched · show: only blank or dropped lines · eval: no item with an expected quote · a file changed during the build',
			'2  usage · no standard configured · a root or cache inside a git work tree · colliding ids · an unknown standard, file, --package or --about tag · eval: a gold line that is not an item (kind not one of the four), --effort not low, medium or high or without --packs, --packs outside a package with a dialecte installed, a --reports folder that does not exist',
		],
		example: 'dialecte standard find "data object" --limit 5',
	},
	facts: {
		family: 'Discover',
		summary:
			'List, show and forget the facts the agents recorded, kept in the data folder (one ledger per person, never in a repository)',
		usage: [
			'dialecte facts list [--about <Tag>] [--state <state>|all] [--json]',
			'dialecte facts show <id> [--json]',
			'dialecte facts forget <id> --reason <text> [--json]',
		],
		notes: [
			'the ledger is $XDG_DATA_HOME/dialecte/facts (else ~/.local/share/dialecte/facts): one file per fact (F-<n>.json) and its history (F-<n>.history.jsonl); nothing is ever deleted',
			"list - every question's current fact, whatever its state; --state valid | stale | unverifiable | unchecked | forgotten: the current facts in that state now; orphan: the fact files no question points to; all: every fact file, superseded and unreadable ones included; --about <Tag>: the facts about that tag",
			"states - valid; stale (a source moved since: a standard's files, a dialecte's definition); unverifiable (a source cannot be compared now); unchecked (from outside the documents, or a person's answer given without them); forgotten",
			'show - the question, the answer, its source and effort, its state now, its sources, how many pieces of evidence, and its history in order',
			'forget - marks the fact forgotten, its reason in the history (cut at 200 characters); the file is kept; forgetting it again writes nothing',
		],
		exitCodes: [
			'1  show, forget: no fact of that id (the closest ids named) or a fact file that is not readable JSON',
			'2  usage · the ledger inside a git work tree (set XDG_DATA_HOME to a folder outside the repository)',
		],
		example: 'dialecte facts list --state stale',
	},
	ask: {
		family: 'Discover',
		summary:
			'Answer a question about a dialecte: a fact recorded before, the definition, the catalogues and api indexes, else the slices of the standard for readers',
		usage: [
			'dialecte ask "<question>" [--about [<Parent>/]<Tag>[@<attr>] | --code <code> | --method <path>] [--kind <kind>] [--decision] [--package <name>] [--effort low|medium|high] [--lot <id|folder>] [--limit <n>] [--no-facts] [--no-standard] [--person-only] [--json]',
			'dialecte ask pack <ask-id> [--out <dir>] [--outside] [--web] [--lot <id|folder>] [--json]',
			'dialecte ask verdict <ask-id> [<report.json>...] [--missing <letter>]... [--adjudicator] [--lot <id|folder>] [--json]',
			'dialecte ask answer <ask-id> "<answer>" --by <who> [--verdict yes|no|depends|value] [--cite <file id>:<from>-<to> --quote "<quote>"] [--lot <id|folder>] [--json]',
		],
		notes: [
			'the ladder - rung 0 a fact of the same question (reused at its effort or above), rung 1 the definition (a structural question: children, parents, required, values, default, fixed, type, variants, documentation), rung 2 the catalogues (a code) and the api indexes (a method), rung 3 the slices of the standard found from the angles of the question',
			'--about [<Parent>/]<Tag>[@<attr>], --code, --method name the subject; --kind forces the kind; --decision skips rung 1 (a choice the definition does not make)',
			'--decision reads the definition as the boundary of what is valid (boundary: <answer> (definition), never the answer): a stored schema fact is a candidate only; a standard or person fact answers inside it; one naming what the XSD rejects is cut to the boundary (a list) or takes its answer, and a ! conflict: line flags it (standard-vs-xsd, exit 0): the XSD wins, fix it and ask again',
			'an answer from rung 1 or 2 is recorded as a fact in $XDG_DATA_HOME/dialecte/facts at the ask effort; --no-facts reads and records none',
			'an ask is a folder A-<n> holding ask.json (the --json object, schema: 1, with boundary and conflict): with --lot <id|folder> in <lot folder>/asks/ (a store lot by index, name or folder, or a hand-over folder outside every repository), inside a lot worktree in its lot, else in <state home>/dialecte/asks/ (an absolute $XDG_STATE_HOME, else ~/.local/state)',
			'the events (ask.parsed, ask.rung, ask.fact, ask.state, ask.pack, ask.answer) go to the lot events.jsonl, else <state home>/dialecte/asks/events.jsonl; they hold the question length and key hash, never its text; ask.state says conflict: true|false, never what conflicts; ask.pack the round, the readers and skipped; ask.answer rung 6, the reader miss and citeRefused, never the answer or a quote',
			'the documents - the DIALECTE_STANDARD folder whose id matches the dialecte standard name; without one the ask goes to outside readers (--no-standard is refused while documents are readable)',
			'--effort - a lot ask takes the lot effort; elsewhere --effort, else medium',
			'pack - the next round of readers of an ask (the ask folder keeps request.json beside ask.json: what the ask read): rounds/round-<r>/ gets reader-<A|B|C>.md and .json (the slices with their line numbers, the report schema, a nonce each) and pack.json; A reads by rank, B by angle family, C (high) as B without the top slice, each up to 1,500 non-noise lines; a later round gives no slice a reader of the same letter had; pack again on an open round prints the same briefs; --out copies them; --outside [--web] for an ask without documents',
			'verdict - checks the reports of the open round, one report file per reader the round gave (refused ones too; else exit 2, nothing recorded) (each cite inside a slice given to its reader, each quote in its lines, each nonce used once: rounds/round-<r>/used/<nonce>) and writes rounds/round-<r>/verdict.json; reports agree on the verdict, the value and a shared line or clause: low 2 readers 1 round, medium 2 readers 2 rounds, high 3 readers 3 rounds (a verified dissent is another round); nothing verified searches again while something is left, up to 5 rounds; an agreed answer is recorded as a fact (the union of the verified cites, the shortest answer; a --decision ask held inside the boundary); outside readers answer in one round, all agreeing, recorded unchecked by source (model, web) unless the definition says otherwise',
			'the adjudicator - at high, readers that never agree or a polarity conflict go to the adjudicator: ask pack writes rounds/round-<r>/adjudicator.md and .json (the reports with their checks, the union of their cited ranges, a nonce); its report goes through the same checks with ask verdict <id> <report.json> --adjudicator: verified, the fact (rung 5); else a person',
			'answer - the person answers an ask that is not answered, or confirms one the outside readers answered (a person fact superseding the outside one, unchecked while the ask read no documents; <ask>/confirm.json marks it confirmed; a second confirmation refused) (rung 6); --verdict yes|no|depends|value keeps that verdict on the person fact (value: the answer as the value), else it says person; a person fact by <who> (unchecked: true when the ask read no documents, or under --person-only), answer.json in the ask folder; --cite (with --quote) is checked as a reader cite and recorded as a reader miss (given or not to a reader, and the round), a refused cite named (citeRefused) while the answer is still recorded; an ask of a store lot that reaches the person raises one question on the lot (its text <ask-id>: <question>, at most 500 characters, the full text in its details), and lot answer on it records the same person fact; in a hand-over folder or outside a lot the ask answer command is printed',
			"the lot note - after ask, verdict and answer, a lot's standard.json is recomputed from every ask's latest state (consulted; outside when any ask past rung 2 went outside, every ask listed, with confirmed: true and ending (all confirmed) when a person answered or confirmed each outside ask, else (all unchecked)), under <lot folder>/standard.json.lock; a lot whose asks all stopped at rungs 0-2 records nothing; a verdict run holds rounds/round-<r>/verdict.claim while it runs, a second run on that round is refused; ask verdict and ask answer hold <ask>/ask.claim, so one of them records the ask's fact, the other is refused (in progress); a retry after a crash closes the ask on the fact already recorded",
		],
		exitCodes: [
			'1  no rung answers and a person answers next (--person-only) · pack: nothing new to give (the round skipped, the adjudicator or the person next) · verdict: the person next (no agreement, nothing found, the adjudicator refused)',
			'2  usage · an unknown --about tag or attribute (the closest named) · several dialectes without --package · two standard folders of one key · --no-standard with documents · --effort other than the lot effort · a --lot folder inside a repository · pack: an unknown or answered ask, no request.json, a file changed since the ask, --outside on a documents ask or the reverse · verdict: an answered ask, no round open, a closed round, every report of another ask or round or unreadable, --adjudicator on an ask not waiting for it, a round another verdict run holds (nothing recorded) · answer: an unknown or answered ask, no --by, --cite without --quote (nothing recorded)',
			'3  readers answer next: dialecte ask pack <id> (the slices of the documents, or --outside without them) · verdict: another round, or the adjudicator (dialecte ask pack <id> writes its brief)',
		],
		example: 'dialecte ask "children of Bay"',
	},
	run: {
		family: 'Use',
		summary:
			'Run a script against an in-memory project of the installed dialecte; one structured outcome',
		usage: [
			'dialecte run <script.ts> [--in <file>] [--out <file>] [--prepare] [--expect <file>]',
			'dialecte run <script.ts> [--seed <n>] [--now <iso>] [--package <name>] [--timeout <ms>] [--json]',
		],
		notes: [
			"the script's default export gets { project, doc, documentId, dialecte, helpers, utils }; ids seeded",
			'--prepare - stages the first transaction and commits nothing',
			'--expect - checks a JSON array of { tag, where?, under?, count? }',
			"Node 22.18+: .ts scripts run through Node's built-in type stripping",
		],
		exitCodes: ['1  the script failed or an expectation was not met'],
		example: 'dialecte run add-part.ts --in assembly.xml --expect expected.json',
	},
	fixture: {
		family: 'Use',
		summary:
			"The smallest valid XML document holding an element, built by the installed dialecte's engine",
		usage: ['dialecte fixture <Tag> [--under A/B] [--package <name>] [--out <file>] [--json]'],
		notes: [
			'the chain from the root (or --under), required children and attributes, hooks applied; the same bytes every time; an unknown tag answers the closest',
		],
		exitCodes: [],
		example: 'dialecte fixture AAA_1 --package @dialecte/core/test',
	},
	new: {
		family: 'Use',
		summary: 'Scaffold in the house style',
		usage: ['dialecte new verb <namespace> <query|transaction> <name> [--version <v>]'],
		notes: ['verb, types, red test (only: true), barrel export, namespace registration'],
		exitCodes: [],
		example: 'dialecte new verb parts query findPart',
	},
	lot: {
		family: 'Grow',
		summary:
			'A lot: started from a brief into the lot store, its declaration .dialecte/lot.json, and its review rounds in its lot or hand-over folder',
		usage: [
			'dialecte lot start <brief.json> [--effort low|medium|high] [--overlap-ok] [--by <who> --reason <text>] [--dry-run] [--simulate <scenario>] [--json]',
			'dialecte lot start <brief.json> --on <lot> [the options above]',
			'dialecte lot start <brief.json> --keep <why> [the options above]',
			'dialecte lot start <brief.json> --from <lot> [the options above]',
			'dialecte lot status <id> [--json]',
			'dialecte lot forecast [<id>] [--json] [--against <lot>]',
			'dialecte lot risk <id|folder> [--json]',
			'dialecte lot risk <id|folder> --effort low|medium|high [--class high|medium|light] --by <who> [--reason <text>]',
			'dialecte lot wait <id> [--timeout <seconds>] [--json]',
			'dialecte lot answer <id> <question> "<answer>" [--by <who>] [--json]',
			'dialecte lot result <id> [--json]',
			'dialecte lot prime <id> [--json]',
			'dialecte lot session <id> start [--host <agent>] [--json]',
			'dialecte lot renew <id> [--reason <text>] [--force] [--json]',
			'dialecte lot stop <id> --reason <text> [--by <who>] [--json]',
			'dialecte lot scope <id> [--drop <path>]... [--add <path>]... [--overlap-ok] --by <who> --reason <text>',
			'dialecte lot keep <id> --by <who> --reason <why> [--json]',
			'dialecte lot unkeep <id> --by <who> --reason <why> [--json]',
			'dialecte lot station <id> start <station> [--step <n>] [--round <n>] [--attempt <n>] [--agent <name>] [--executor host|command] [--vendor <name>] [--model <name>] [--tier <name>] [--effort <word>] [--session <id>] [--skill <name|path>]... [--skill-asked <name|path>]... [--event <id>] [--reopen <why>] [--json]',
			'dialecte lot station <id> end <station> [--run <run>] [--step <n>] [--round <n>] [--attempt <n>] [--agent <name>] [--vendor <name>] [--model <name>] [--tier <name>] [--effort <word>] [--session <id>] [--skill <name|path>]... [--skill-asked <name|path>]... [--event <id>] [--tokens-in <n>] [--tokens-out <n>] [--tokens-cache-read <n>] [--tokens-cache-write <n>] [--tokens-total <n>] [--money <amount> <currency>] [--duration <seconds>] [--exit <n>] [--verdict <word>] [--suite <name>=<runs>]... [--json]',
			'dialecte lot station <id> --from <file.json> [--json]',
			'dialecte lot exempt <reason>',
			'dialecte lot accept <case> <reason> | lot accept <case> <reason> --by <who> --lot <lot> | lot accept --remove <case>',
			'dialecte lot revised <case|file|glob> <reason> | lot revised --remove <case|file|glob>',
			'dialecte lot gone <file|glob> <reason> | lot gone <case> <reason> --by <who> --lot <lot> | lot gone --remove <file|glob>',
			'dialecte lot moved <case> <case> <reason> | lot moved <file> <file|glob> <reason> | lot moved --remove <from> <to>',
			'dialecte lot mutation <off|changed|audit|gate>',
			'dialecte lot finding <id|folder> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>',
			'dialecte lot decide <id|folder> <finding> <open | fix-to-verify | fixed <round> [note] | accepted <reason> | logged <where>>',
			'dialecte lot snapshot <id|folder> --round <n> [--beyond-cap --by <who> --reason <text>]',
			'dialecte lot choice <id|folder> --by <who> <decision>',
			'dialecte lot standard <id|folder> consulted <note> | not-consulted <reason> | outside <note>',
			'dialecte lot delta <id|folder> --round <n> [--worktree] [--json]',
			'dialecte lot recap <id|folder>',
			'dialecte lot verify <id|folder> --by <who> --note <text>',
			'dialecte lot report <id> [--json]',
			'dialecte lot report --feature <name> [--simulated] [--json]',
			'dialecte lot report --kept [--json]',
			'dialecte lot export <id> <dir> [--json]',
			'dialecte lot brief <id> --from <brief.json> --by <who> --reason <text>',
			'dialecte lot describe <id> [--print] [--json]',
			'dialecte lot review <id> [--no-open] | lot review <id> --comments --round <n>',
			'dialecte lot approve <id> --by <who> [--reason <text>]',
			'dialecte lot design <id> [--from <file> | --from-plan | --approve --by <who> [--reason <text>] [--verdict <file>]... | --waive --by <who> --reason <text>] [--json]',
			'dialecte lot land <id>',
			'dialecte lot close <hand-over name|lot id|index>... [--json]',
			'dialecte lot close --feature <name> [--json]',
			'dialecte lot prune [<id>...] [--feature <name>] [--all] [--yes] [--json]',
		],
		notes: [
			"every verb - the cli floor, read before any verb runs (wait included, help aside): a cli older than the version a repository the invocation reaches asks for runs nothing (exit 2, naming the path it was started by and its real path, both versions and where the floor came from; --json { error, next: null }); the repositories are the current folder's package and those of each lot a word names (an id, an option's value or a word after --: the lot's worktree and repository, never the cli that started it) and of a brief's repository; a package's floor is the cli repository's own version, else the lowest version its @dialecte/cli pin admits (dependencies, devDependencies, optionalDependencies, peerDependencies); a pin with no lower bound (*, x, an empty spec, workspace:*, <2.0.0, an || alternative without one) or no semver range (file:, link:, a path or url, git+, a dist-tag, workspace:^ or workspace:~ with no version after them) asks for the installed cli's version (none installed: no floor); a package in a subfolder that does not ask for the cli takes the floor of the package above it, up to its repository's root; when the working tree's floor refuses, the base branch's tip is read and the cli is refused only below both (a release or pin-bump lot stays landable by the main checkout's cli); the highest floor across the repositories decides; equal or newer runs; a version the cli cannot read for itself is refused whenever a floor exists; the refusal names the fix: npm install in the package's folder and, from a linked worktree, the main checkout's own cli (cd <main> && npx --no-install dialecte <command> …), the same package path kept below the main checkout's top; tdd and handover are guarded by the same floor",
			"streams - every result prints through one writer, standard output for exit 0 and for an answer (a lot's state, wait's and result's exits, a forecast's verdict), standard error for every other exit (a refusal, a failure such as a forecast record that could not be written), so redirecting standard output never hides a refusal; it is written whole after what the process already queued on both streams, the exit code set first; a reader that closes the pipe stops the writing without a crash line, the exit kept",
			'start - checks the brief (every refusal at once, exit 2), claims the next index, publishes the lot folder in <git common folder>/dialecte-lots/, makes the numbered worktree at the base commit with its .dialecte/lot link; --dry-run checks (the store list included), names the lot and the start to run next, writing nothing; exit 1 when the worktree cannot be made (the lot failed, nothing removed, next: lot stop); a link that cannot be made leaves the lot working with a note; every --json exit is JSON, a usage error { error, usage, next: null } included',
			"start - --keep <why> or the brief's keep (one line of at most 200 characters) keeps the lot on purpose from its start: its first keep.jsonl line, signed by --by (orchestrator in any casing recorded orchestrator) or caller, is written with its records before the lot is published (a simulated lot's too; --dry-run names it, keep: <why>, writing nothing), the start line and --json name it (kept: <why>); --keep and a brief keep together, or a keep or its signer holding a forbidden word, a path, a link, a reference or a plan entry id, refuse (exit 2, nothing published); after the start a keep changes through lot keep and lot unkeep only (lot brief refuses a changed keep)",
			"start - --on <lot> starts the lot on another open lot of the same repository (a stack): its branch is cut at that lot's branch tip, its stack.json records the parent only (where it forks is read from git when it lands), and the parent's scope is its base, never an overlap, at the start and at lot scope --add (every other open lot's still is); a parent that is unknown, damaged, not working or ready, of another repository or without its branch is refused before anything is written, before any other fault of the brief; lot status shows a stack line, on <parent> (#<change request>, <state>), the parent read through the one lot reader: merged once its landing is proven (its landed fact, git or the host), else its change request as the host holds it (open, draft, queued, closed, or the host cannot say: <why>), the hand-over card on <parent> (#<change request>) from files only; on <parent> (no change request yet) without one",
			"start - --from <lot> rebuilds a canceled lot (the value is a lot id, not a file): the lot it names, resolved in the brief's repository, must be canceled (a canceled transition or a registry abandoned entry), not simulated and not landed; a failed, working, ready or input-required lot is refused naming lot stop, a lot canceled by its abandoned.json marker only is refused until the run its marker names ends, a committed or landed one is refused (its work is on main), each before any fault of the brief, so a live lot of the same scope is never met as an overlap; then a lot of another repository, a worktree gone, receipts missing, not JSON, of another version or holding no production state, no base of them git can read, or a .dialecte/lot.json that does not read are refused together (exit 2, nothing published); the lot folder gets carry.json ({ schema, from, state, at, ledger, declaration?, receipts }) and carry/ledger.json and carry/lot.json, the source's bytes as read, before it is published; the start line names it (carry from <lot> (<state>): <n> red receipts kept for tdd red), --dry-run names it (would carry from ...) writing nothing, --json adds carry { from, state, receipts }; --from with --simulate is a usage error (exit 2)",
			'start - a met lot that merged on the host but was never closed is settled first: a pushed lot (its landing.json names a change request, or origin holds its branch) read merged by git (its tip in origin/<base>, or a squash read from the tree), else by the host when git cannot tell (origin not fetched), gets its landed.json and no longer holds its scope, printed settled <lot>: merged on <base> at <tip> (<how>); it no longer holds its scope (--json settled[]); a lot with commits on its branch after the landed tip, or uncommitted changes to tracked files in its worktree, still holds, printed ! <lot> merged on <base> at <tip> but <why>: it still holds its scope (--json settleWarnings[]); a dry run or a simulated start writes nothing (would settle <lot>: …); a lot not read merged, never pushed, or that the host cannot read holds as before',
			"start - a scope meeting another open lot goes ahead when that lot's work reads (its forecast against main, run and never written: a new lot has no work, so no conflict can exist), printed shares <met> with <lot> (forecast clean); still refused: a damaged lot or one whose scope cannot be read, a met lock file (exclusive: a lock file is never shared), a forecast that cannot run (forecast unknown: <reason>); after the start the new lot's own forecast is recorded (trigger start); the re-check after the start refuses only what still refuses (a lot that published meanwhile but has no worktree on disk yet has no work: the start goes on)",
			"start - --overlap-ok accepts an overlap the start refuses, for an overlap that names its paths (a lot whose scope cannot be read stays refused; a damaged other lot whose scope reads is accepted, its damage recorded beside the go-ahead); it takes --by <who> --reason <text>, the same go-ahead as an effort below the class; each accepted overlap is a line of the lot folder's overlaps.jsonl (the other lot, the met pairs, who and why), printed by the start and its dry run (! overlaps <lot>: ...) and shown on the card's scope line as a warning; on an overlap the forecast cleared it is recorded all the same, printed --overlap-ok not needed: the forecast cleared <lot>; the re-check after the start refuses a held lot the go-ahead did not name",
			"start - the effort: the risk class of the brief's scope (high when an entry reaches the package's dialecte.risk.high list) sets the default (high, medium or low); on a terminal, without --json or --dry-run, the effort is asked with that default; an effort below the class (from --effort, the brief or the answer) is refused (exit 2, nothing written) without --by <who> --reason <text>, which are recorded on an effort line in risk.jsonl with the class's derived line, the start printing ! effort <e> below risk class <c> (by <who>: <reason>)",
			'--simulate - start a simulated lot that plays one of the scenarios (ready, question, person, two-questions, limit, failure, slow) under wait: no worktree, no branch, no registry entry; it never blocks a real lot',
			"brief - a working or ready real lot takes a new brief whose only changes are its public text (the summary, the issue, the reviewer sections, step titles and behaviours, and each lot's commit message, which titles its change request); any other change is refused naming the field, nothing written; the new brief passes the start's field and public-text checks; it replaces the stored brief and a brief transition records the sha256 of the old and new brief, --by and --reason, the state and position kept; the same brief again answers already, nothing written; a simulated lot is refused; brief.json edited any other way reads as damage",
			"describe - renders the lot's change request from its records through the repository's change-request template (its host's path; with no host known, the first host template the tree holds): the title is the brief's first commit message (changed with lot brief), the body its summary and other commit messages, step titles and behaviours, the changelog fragments the lot adds (every part read from the lot's own base: its fork from the base branch, or for a lot started on another its parent's line, joined with the base branch when it merged it, so a lot on an open parent lists its own work only), tests.json (a part of another tree reads stale), review.jsonl (findings and how each closed, the verdicts by reviewer kind, never a name; a row value its writer never writes refused), the risk class and effort, the overlaps it accepted (the other lot by its index, and why), the issue it closes, and the author's checklist ticked from the records; a missing record reads not recorded; a lot that changes package.json's version is refused when its title does not name the new version (read at the lot's own fork point: a lot started on an open release lot sets none), naming lot brief; the record text is checked first (a reference, a forbidden word, a plan entry id, a link or a path outside the tree refused, naming the word and the record); the open change request (landing.json's, else the branch's newest) is edited only when its title or body reads otherwise, a person's part after the kept marker kept (a body without that heading holding a person's text refused, never dropped); a damaged lot refused; --print prints and sends nothing; no change request yet prints the text and names lot land; --json { title, body, changeRequest, head, sent }",
			'describe - a worktree holding a change not committed (the shapes `lot land` refuses: staged, unstaged or untracked, a rename as its two paths) is refused first (exit 1), --print too, before the records are read: the line names the sorted paths and the way out, nothing sent',
			"describe - the brief's sections (the lot's reviewer sections, a heading and its markdown text each) render verbatim on every render of lot describe, lot land and lot approve: at the template's reviewer-sections marker, else just before the kept part, under headings at the level of the template heading above; a heading equal to a template heading, or a text line equal to the line the kept part starts at, refused; every send reads the change request again just before the host call, renders over that body and appends the hashes of the lines it sends above the kept heading to <lot folder>/sent-body.jsonl (per change request, never rewritten; a line that does not parse (a torn append) skipped wherever it sits; a row of another schema refuses, naming the file to remove) before the host call; a body holding above the kept heading a line neither recorded there nor in the new render is refused, nothing sent, naming its first three lines and their count (record them in the brief's sections or the record they belong to, move them under the kept heading, or remove them); a task box there reads unticked (the records decide it); a body no record covers is checked by its headings at the template's level and its unclosed blocks; a send refused after lot land's push says the head is pushed and the body not updated (or, just opened, its lines not recorded), and lot land again sends it; one refused after lot approve recorded its approval says it is not queued, and lot approve again queues it; the second read refuses a change request no longer open; describe resolves its lot as a writing verb, as a reader with --print",
			'describe - a title or body above the kept part naming a tier-map model or a recorded vendor or model is refused, as is an events file that cannot be read, nothing sent',
			"review - the private half of the lot's review: the lot's state and branch, its change request (landing.json's) with the head it is at, the head the lot landed and the worktree's HEAD, its checks (one line, ci <state> on <head12>: run <ids> · <n> checks[ · failing <names>][ · pending <names>]), the brief's goal and steps (title, spec, behaviours), tests.json's tdd counts and gate run (a tests.json that does not read, or holds a field no writer writes, prints tests: tests.json cannot be read: <why>), decisions.md, every finding of the ledger with its text and state, the standard line, and what lot approve would refuse, every reason it gives, read by the same reader (or the approve command when it would approve); it writes only the checks it reads, to the lot folder's ci.jsonl (one line per read, pending and failing reads too; a refused host read writes nothing); then opens the change request's changed files in the browser (--no-open names the page only; an opener that fails is named, never an exit); a lot without a landing prints its private half and names lot land <id>, the host never asked; a landing that stopped before its change request was recorded (landing.json with a head and no number) names lot land <lot> again",
			"review --comments - the change request's line comments come back as findings of round <n> in the lot's findings ledger: a thread's first comment only (replies discuss it), each once (pulled-comments.jsonl records the comment and its finding; a second pull answers already), its severity from a leading blocking:, should-fix: or nit: (dropped from the text, kept when it is all the comment says), else should-fix, at its path:line (the path alone for a comment on the file), its lines joined into one; review.jsonl written again; private points stay off the change request: lot finding records them",
			"approve - a person's approval of the lot's change request: refused (exit 1, nothing approved, nothing queued) unless the lot is at work, the change request landing.json names is open at the head the lot landed and the worktree is at that head too (an unpushed commit refuses), its checks ran on that head and are green (a check run again counts by its newest run; a failing or pending check, or none yet, refuses), the lot's tests.json holds no failing test and reads (as lot land holds it) and no finding but a nit is open (open, or a fix still to verify), and its text renders over the live body, and a lot reopened after it landed has been reviewed again (refused, before the host is asked, while the lot reads reopened, until lot land lands it again; then when no approving reviewer round at or after the reopen round exists; then when the tree moved since that round and no lot verify or later round covers it); the checks it reads are written to the lot folder's ci.jsonl first, before its approval line and on a refusal too (a refused host read writes nothing), so a refusal after the read keeps that ci.jsonl line and approves nothing; a lot not at work, without a landing, or whose change request the host cannot find (or refuses to read) is refused before the read, nothing written; a closed change request is read, its checks kept in ci.jsonl, then refused; every reason is named at once (the text checked once a stacked lot's route stands; a checks read the host refuses named alone), for a lot at work the same reasons lot review's approve line prints; then appends { schema, at, by, reason?, number, head } to the lot folder's approvals.jsonl, which review.jsonl shows as a person's approve verdict with that head (a change request text rendered on another head, after a later commit or a rebase, leaves it out; the body names it by kind only, never the name; the orchestrator in any casing and spacing is recorded as orchestrator), renders the change request's text again from the records, makes a draft ready and queues it (the host's auto-merge or queue; a lot started with --on whose change request still merges into its parent's branch queues as a stack up to it through the host's stack merge, and only on a host with stacks once the parent's change request, read by the parent's branch, is queued (auto-merge on or in the host's queue), refused otherwise, nothing approved or queued (the checks read kept in ci.jsonl): approve the parent first, or land it again once the parent merged); the only verb that queues, lot land never does; a queue the host refuses after the up-front queue-kind check keeps the approval (exit 1) and the same approval run again answers already approved, writing nothing, and queues; --by orchestrator (in any casing and spacing) approves the cli's own lots only (the package named @dialecte/cli), every other package waits for a person (exit 2); a forbidden word in --by or --reason, or a --by holding what a public record never holds, refused (exit 2) before the host is asked; a lot without a landing names lot land <id>; the queued line names the queue the host answers for the change request's base (queued (<the host's word for its queue>)), nothing when the read is refused or the lot is stacked; a lot queued alone whose host offers neither auto-merge nor a queue is refused, nothing approved, sent or queued (the checks read kept in ci.jsonl), naming what to turn on (the queue kind read once, before the approval; a refused read refuses nothing); a landing that stopped before its change request was recorded (landing.json with a head and no number) names lot land <lot> again",
			"approve - a worktree holding a change not committed is refused first (exit 1), after the lot's state and before the host is asked or anything is recorded: the same check and line as `lot land`; `lot review` gives that one reason alone",
			'approve - a title or body above the kept part naming a tier-map model or a recorded vendor or model is refused, as is an events file that cannot be read, nothing sent',
			"design - a lot's design (design before code): --from <file> records it by the sha256 of its bytes, appending { schema, at, kind: recorded, file, hash, from } to the lot folder's design.jsonl and keeping its copy as design/<hash>.md (the copy rules once the source is gone); a file missing, empty, not UTF-8 or under a scratch root, the system's temporary folder, /tmp or /private/tmp (wiped there) is refused (exit 2), nothing written, and a file outside every git work tree is recorded (plans live there); without a worktree the lot is read at the base recorded at its start, a ! line saying so; --from-plan records the spec of the plan entry the lot carries out, refused when another lot or fix entry of its block names the same spec (write this lot's own design) or the lot carries out no entry with a spec; --approve --by <who> [--reason <text>] appends an approval of the last recorded hash with the need it was given against, refused when nothing is recorded or the source exists with other bytes (record it again), then unless a saved review passes exactly that hash: the reviews are the *.md files directly in the recorded file's folder (links followed; one unreadable, empty, not UTF-8 or under a scratch or temporary folder skipped; the design itself and a file of its hash left out) plus each --verdict <file> (repeatable, added to the folder, which is read whenever it exists; one unreadable, empty, not UTF-8, under a scratch or temporary folder, naming another hash or holding no Verdict: line refused), each read once; a review names a hash by a line Design: <12 to 64 hex characters> (a prefix of the sha256) and says its verdict on its Verdict: lines (READY, alone or before notes, a stop or a dash; NOT READY; anything else unrecognized): lines that disagree read unrecognized, a READY from quoted lines only reads none, lines inside a code fence (CommonMark: closed only by a run of the same character at least as long) are never read, quote, heading and list markers are stripped before the key, and a fence left open reads unrecognized; the approval needs a READY review naming the hash and none naming it with another verdict (a READY of an earlier recorded hash never carries over: a review of the new bytes is needed), every refusal at once (exit 2, nothing written): no review naming it (the folder, the hash, the two lines to save, --verdict and --waive named, then ! a READY review of an earlier revision and ! a review naming it without a Verdict: line), each review that does not pass it (its own line for lines that disagree and for an open fence), the folder gone with nothing named, more reviews than one line holds; the approved line records reviews: [{ name, hash }] and each review passing it is copied whole as design-reviews/<sha256>.md from the bytes checked, before the line; a review edited after the approval changes nothing; --waive --by <who> --reason <text> appends a waiver with the current need, refused on a lot that needs no design and has none recorded; both refused from the lot's own worktree or its review throwaway (approve from the main checkout), and on a --by or --reason holding a forbidden word or a --by holding what a public record never holds (exit 2); the orchestrator in any casing is recorded as orchestrator; a lot no longer at work is refused (exit 1); without an option it prints design <state>[ by <kind>][ · <reasons>], while not approved the verdict line of the folder's reviews (verdict READY in <names>, verdict missing: ... with its ! hints, verdict <verdict> in <name> for each review that does not pass, or the folder gone), and the next command; --from prints the same verdict line after recording; --json { required, reasons, state, by, uncovered, verdict } (by the kind, never a name; verdict { state: ready|missing|blocked, files } while not approved, else null)",
			'design - the need, computed by every reader and never stored: required when a scope entry (or a path) lies in a dialecte.risk.high area or is broader than one, or the lot carries out a plan entry of kind lot; an approval or a waiver holds only for the need it was given against (a reason of a new kind or glob reads unapproved or missing again); a recorded design gates the lot whatever its need, and a covering waiver lets it go on whatever its need; states approved, waived, unapproved (shown not approved), stale (shown stale since its approval: the source edited after its approval), missing, not-required (shown not required); lot start and its dry run print design required (<reasons>) or design not required, lot forecast and lot status the state line, the hand-over card a design line (passed or a warning, never failed), review.jsonl a design row and the change request body Design: <state> by <kind>',
			"design - the gate: while a lot's required design is missing, unapproved or stale, tdd red in its own worktree refuses (exit 2, nothing run), gate --hook's design step fails a commit of the lot's branch, from any worktree, holding a production path (after the scope step, before every other, whatever dialecte.gate.hook declares; a refused design recorded in the lot's events; a commit of tests or docs only passes; a first or merge commit and a review throwaway on <lot branch>-round-<n> skip it; a branch no lot names gives no line), lot land refuses after its rebase (nothing pushed), handover write refuses a store lot (nothing written), lot approve and lot review name design <state> and its route among their reasons and the card's design line, read at the card's worktree, fails (handover run refuses); each reads the shared areas of the lot base its run resolved, through git, over the scope, the change's paths since that base and the staged or landed ones; a refusing path without the lot's worktree refuses; lot land records the base's shared areas again after its rebase",
			"land - a lot started with --on lands as a stack: its change request is based on the parent's branch, its body's depends-on part names the parent's change request (a parent without one is refused: land it first); the host's stacks are probed once: with them, the change request is linked on the parent's; without, a note says why; it is never queued (lot approve queues it); before each landing it is rebased onto the parent branch's newest tip (the local branch or origin's) when it does not hold it, from its fork point (git merge-base --fork-point: only its own commits move, whatever the parent's amend or rebase; a lot that merged the base branch forks at the join of the lines it holds, a commit no ref names, so the base's commits are never its own, and lines that do not merge clean refuse, naming the ways out, except a merged parent's landed tip the lot holds against the base, where the base's content wins; a parent that may have landed though git alone cannot prove it refuses naming how to record its landing); once the parent merged (its landing state: a merge, a squash read offline, or its change request merged; never the registry's committed alone, which a hand-over run writes before anything reaches the base), the parent's landed fact is recorded and the child is rebased with git rebase --onto origin/<base> <fork point>, only its own commits moved, and its change request retargeted to the base when the host did not; when the host already rewrote its branch on origin (a native stack), it follows that rewrite (local commits beyond its last push rebased onto it, that head the lease); a conflict names its files, the rebase undone, nothing pushed, exit 2",
			"land - a worktree holding a change not committed (staged, unstaged or untracked, as git status lists it: each untracked file on its own, a rename as its two paths, a file outside the lot's scope too; an ignored file and the lot declaration are not listed) is refused first (exit 1), before any other check or write (a stale landed fact is not moved aside, a lot already merged is not read, a branch the worktree is not on is not checked): the line names the sorted paths and the way out (commit them through the hook, or remove them, then lot land again), nothing written or pushed",
			'land - a worktree git cannot read (a folder that is no checkout any more) is refused with its own line, the uncommitted changes unknown, nothing pushed; `lot describe` and `lot approve` run the same check',
			"land - the lot lands through its change request: its committed HEAD, rebased onto origin/<base> when behind (a conflict undone and named, nothing pushed), pushed with a lease, its title and body rendered from the lot's records through the repository's change-request template (its host's path) on the rebased head before the push (as lot describe renders them; records that do not render, or a base branch origin does not hold, push nothing), its change request opened with them as a draft or reused (edited when its title or body reads otherwise, a person's part after the kept marker kept), never queued: CI runs on every push and lot approve, a person's step, queues it; a reused change request queued or ready whose head to push no person approved (approvals.jsonl) is taken back out of the queue before the push (the host's auto-merge turned off; a draft again), since an approval is for one head: a rebase that only moves the sha takes it out too, and every landing checks, so one stopped after its push heals on the next (a refusal there pushes nothing); --draft, from when lot land queued, is refused (exit 2) naming the change; the landing (number, url, branch, pushed tip) recorded in <lot folder>/landing.json (a lot reopened since it landed then gets a ready transition appended, so it reads ready again); a lot already merged (its change request merged, or its tip or its work in origin/<base>: a squash read offline) is committed: its landed fact written in <lot folder>/landed.json, its hand-over entry committed, the commits made since named (they land in a new lot), the close line printed (for a lot kept on purpose, its keep and its lot unkeep instead: no line names lot close, and the line after an opened change request asks to land it again once merged), nothing pushed; a branch with no commit beyond origin's base is refused before any push; the committed HEAD is forecast against origin/<base> just fetched (git merge-tree, before any entry, rebase or push): a conflict refuses naming its files and ranges, a forecast that cannot run refuses (fails closed), a lot on an open parent is not compared; the lot's forecast against every other open lot is recorded (trigger land) and each pair it does not clear printed (! <lot>: <why>), for information only; the pushed head is kept in landing.json at once, so a change request the host refused to open does not make the next push one outside lot land, and its line says the branch is pushed and lot land <lot> again finishes the landing; the repository's host, which never prompts",
			"land - before anything is written (after the committed-entry check, before the stack rebase, the forecast and any entry), the lot's committed work (its lot base to HEAD) must lie inside its effective scope, as gate --hook's scope step holds it: a path outside refuses (exit 1) naming every such path and the lot scope <lot> --add ... --by lot-session to run, no entry, no rebase, nothing pushed, no change request; a lot base that cannot be read refuses",
			"land - then, still before anything is written, the lot's tests.json is held: a failing test on record refuses (exit 1, no entry, no rebase, nothing pushed, no change request) whatever tree it was seen on, naming each failing key and its cases, the gate mode and head that saw it, this tree or another, and the run that clears it (dialecte gate --<mode>, or --release; --release alone for a failure no file names; dialecte tdd green for a red tdd case); a tests.json that does not read, or holds a field its writers never write so, refuses the same way (fails closed); a pass of another tree, or no tests.json, lands as before (CI tests the pushed head); the failures are the gate part's ledger: a failure stays until a newer gate run ran its key, or a passed step selecting every test covers its project, and nothing in that run failed it, or a whole-suite pass (every test step selecting every test and skipping no file: gate --full, or gate --release whose scoped steps select against the empty tree); a run that tested nothing, an older run, a run reused from a record older than the failure and a commit hook's run change nothing; a test file the committed HEAD no longer holds stops counting",
			"land - between the scope hold and the tests.json hold, the lot's commits since its lot base: a trailer, an author or a committer naming a coding-agent host (its signatures in the host table), or a forbidden word or reference in a message, refuses (exit 1, no entry, no rebase, nothing pushed) naming the commit, the field and the value, with the way to reword it",
			"land - the lot's commit messages, then its `changes/` entries, are held before the tests.json hold (after the commit-trailer hold), and the rendered title and body above the kept part after the entry and the rebase, before the push: a tier-map model or a vendor or model recorded on the lot's stations refuses (exit 1, nothing pushed), naming where and the name; an events file that cannot be read refuses the same way",
			"status - the state derived from the lot records (working, input-required, ready, committed, canceled, failed), the worktree and link checks (a closed lot whose worktree is gone reads removed, no warning; an open one's reads worktree missing), and the exact next command (and an also: line); a working, input-required or ready lot adds, right after the station line, a session line (session: <n> steps, <r> review rounds (renew at <s> / <r>) · tokens <n/a|total>, or the due and renew-recorded forms; none for a closed or failed lot, which reads session null) in its own slot (the five lines stay five, plus this one) and --json adds session { started, steps, rounds, stations, tokens, budget, due, renew, running } (null when no line); a working real lot adds a station line (station <what> · round <r>/<cap> · effort <level>), the next station walked from its station events and checks (step events, else the worktree's tdd ledger and gate records), its next is that station's command and also keeps the manual line, which lot start prints as its next too; the manual line depends on the repository's landing flow: lot land <name> in a CI-first repository, handover write in any other; a CI-first lot's stations close with gate --fast and an independent review, both after the last edit and in either order, then lot land <name> (station lot land (<why>)), never gate --full nor contrib; a ready lot landed through its change request then names, first match: the design's route while its design does not stand (read as lot approve reads it), commit through the hook then land on a change not committed (tracked or untracked, even beside a head that moved), lot land <name> when the worktree is off the landed head, start a test-writer (an implementer for a production-only fix) with --reopen on a failing ci.jsonl read of that head, naming the failing checks, lot review <name> --no-open when none is green or failing yet, lot approve <name> --by <who> when green and not approved at that head, else lot land <name>; a ready CI-first lot whose landing stopped before its change request was recorded names lot land <name>; --json adds station and rounds (review, cap, beyondCap, independent) and effort { level, source, riskClass, below } (source risk-line for an effort recorded by lot risk; an effort below its risk class adds a ! effort <e> below risk class <c> line, ending (by <who>: <reason>) or (no go-ahead recorded)); --json adds forecast { main, pairs }: the newest main line of forecast.jsonl and, per other open lot, the newer of its own line against that lot and that lot's line against it (files only); a lot whose records do not hold reads damaged with its reason and next: lot stop (exit 6); a lot git reads merged (its tip or its work in origin/<base>, a squash included) shows committed, nothing written; --json adds reopened { at, reason, number, head, round } while a lot reads reopened (absent otherwise), and the state line then ends (reopened: <why>); --json adds kept: { reason, by, at } for a lot kept on purpose ({ unreadable: <n> } or { unreadableFile: <code> } for a keep.jsonl that cannot be trusted, read kept), else null, the text unchanged; a ready landing lot kept on purpose names no lot close in also; writes nothing; exit 2 for an unknown or ambiguous id",
			"prime - the brief of a fresh driving session, read-only: the lot's state, worktree and branch, the station the walk names with its attempt, next and also, the open questions and findings, the effective scope, what the last session did (the last 40 entries), the session line (steps and review rounds driven, renew due), a warning when the worktree changed since the last station or check handed it over (or cannot be read), the lot folder files to read, and the command to run then (lot session <id> start; while a station runs, its end command); --json is the same as a document; exit 0 for any lot whose records hold, 2 for a usage error or an unknown id, 6 for a damaged lot",
			"session - `lot session <id> start [--host <agent>] [--json]` records the start of a driving session: one lot.session-started event (by cli) naming the hosts, `--host <agent>` alone (an agent of the host table), else the hosts detected from the process markers of the environment (none when none is set; a starter that is not the session itself, such as an orchestrator or a runner, passes --host, since detection reads its own process); the same start with no event since and the same hosts answers already started, nothing written; prints the line (<lot> session started <at> (host <hosts|unknown>) · budget <s> steps / <r> review rounds) then next: the lot status next; --json { lot, session: { at, hosts }, written, next } under lot-session.schema.json; refused at once (exit 2, nothing written) for usage, a damaged lot, a committed, canceled or failed lot, an unknown host, and a station of the lot running (it names the open station, its run and the end command to run from the lot's worktree: a session starts between stations); exit 1 when the event cannot be written; runs anywhere",
			"renew - `lot renew <id> [--reason <text>] [--force] [--json]` records that the driving session is due to renew, from the lot's worktree: one lot.renew-due event { reason, due, steps, rounds, forced, partial, running }, reason the --reason text (one line, at most 200 characters) else budget; due by steps or review rounds at the budget, or earlier with --reason; the renewal already recorded in this session answers already recorded, nothing written; prints <lot> renew due (<reason>) · <s> step(s), <r> review round(s) then next: lot prime <id>; --json { lot, renew, written, next } under lot-renew.schema.json; refused at once (exit 2, nothing written) for usage, a damaged lot, a closed lot, not due and no --reason, a bad --reason, and, unless --force, a station of the lot running (its end command) or a worktree changed since the last station or check handed it over (or one that cannot be read); --force records the renewal over those two, marking forced and partial; exit 1 when the event cannot be written",
			"forecast - the conflict forecast of a lot's work (its worktree's HEAD plus its uncommitted work, as one snapshot commit made on a copy of its index with a fixed identity and date; the worktree's index, refs and files never written, ignored files left out) against main (origin/<base> as last fetched, never fetched here) and against every other open lot of its store, each by git merge-tree --write-tree, without a checkout: clean, conflict (each path with its kind, content with the line ranges between the markers), exclusive (every conflicted path a lock file) or unknown with its reason (git older than 2.38, a damaged lot, worktree of <lot> missing, <ref> does not resolve, snapshot of <lot> failed, merge-tree failed, forecast of <lot> over 20 s: each git step is limited to 20 seconds); each line also lists the files both sides changed (shares); a path that conflicts against main for either lot is shown once, on the main line; the verdict is the worst line (unknown > conflict > exclusive > clean); default lot: the one whose worktree holds the current folder; --against <lot> compares with main and that lot only; appends the run to the lot folder's forecast.jsonl (one line per comparison, one write, each line at most 4,096 bytes: 10 shared paths, 10 conflict paths, 3 ranges per path, the rest counted in moreShared and more) and a forecast event (its trigger: start, scope, gate, forecast or land, the verbs that record a run); a pair whose lots both change a lock file reads exclusive even when it merges clean; a gate --fast or --full run in a lot's worktree forecasts the lot as its last step and prints forecast: <verdict> with one ! <against>: <why> line per comparison it does not clear (a warning only: the gate's verdict and exit never change); the card shows a conflicts line on a conflict or an unknown, a pair seen from either lot (the newer line wins), and its scope line names each open lot it shares entries with (forecast <verdict>, <age>); --json { lot, verdict, lines }; exit 0 clean, 1 a conflict or an exclusive path (or the run could not be written), 3 unknown, 2 usage, an unknown id, a damaged, closed or simulated lot, or --against the lot itself or a lot of another store; a clean forecast does not promise a semantic merge, three lots landing together, or work not written yet; an other open lot that was pushed and that git reads merged on origin/<base>, never closed, is not compared: ! <lot>: merged on <base> at <tip>, not settled yet: it holds nothing (lot close <lot> settles it), the host never asked, nothing written",
			"risk - reads the lot folder's (or hand-over folder's) risk.jsonl and the worktree's diff against the lot's base, writing nothing: the risk class derived now with its reasons (high: a changed file in the package's dialecte.risk.high list, the base's and the worktree's together, an added destructive call or git argument on a line that is not a comment alone, a runtime package (one with an exports map) whose API index changed or whose export source changed against the base without its index; light: docs, a version bump, or at most 40 changed lines in at most 3 files; medium otherwise; a declared reason reads <file>: declared [<glob>]), the effort recorded, the cap of review rounds, a ! line when the effort is below the class, ending (by <who>: <reason>) or (no go-ahead recorded); a derivation that cannot run (no commit to compare to) falls back to the last derived line, else class unknown, and ends with ! risk class not derived: <reason>, exit 0; --json the same as one object, under a versioned JSON schema (lot-risk.schema.json, version 1); exit 2 for usage, an unknown id or a damaged store lot (lot risk: <name> damaged: <reason>)",
			'risk --effort - appends one effort line { schema, kind: effort, at, effort, class?, by, reason? } to risk.jsonl (the last line wins); the same effort, class and reason as the last line answers already, nothing written; an effort below the class needs --reason; a derivation that cannot run compares against the last derived line, or nothing, and records; --by is required; --json is refused here; refused (exit 2, nothing written) for usage, below without --reason, a forbidden word, a damaged store lot, or a lot that is committed, canceled or failed; exit 1 when the line cannot be written',
			"risk --effort - an effort raising the cap of review rounds is a person's signature in a store lot's folder (from the main checkout of the lot's repository, never an orchestrator, a lot session or a station); a lowering is not",
			'wait - returns the status as soon as the lot needs someone (exit 0 ready or committed, 1 failed or canceled, 3 input-required, 4 a limit) or --timeout is reached (5); a damaged lot at once (6); a real lot is read every second and nothing written, a simulated lot is played to its next blocking point, and answered at once when nothing is left to play (5 while it works)',
			'answer - records the answer to an open question once (the same answer again: already); a person question needs --by <who>; a damaged lot takes none (exit 2); runs the onAnswered hooks; next: lot wait',
			'result - never blocks, writes nothing: a ready or committed lot gives its hand-over (card, show and run lines), worktree, branch and answered questions; failed or canceled the last reason (exit 1); input-required the open questions (3); working exit 5; damaged exit 6',
			'stop - ends the lot: refused once committed; a pending hand-over is abandoned first (refused while its run is in progress), then a canceled transition with the reason and --by (caller without it); already canceled exits 0 writing nothing; moves no worktree and deletes nothing; a damaged lot has its folder moved to <git common folder>/dialecte-lots-aside/ with a stopped.json (refused while a live run marker holds it), its index kept claimed; a damaged lot kept on purpose is refused, nothing moved, naming its lot unkeep first; a kept lot stopped stays kept (canceled and kept: its items stay)',
			"scope - changes a started lot's scope on the record, its brief left as published; --by and --reason are required on every call; --drop removes scope entries (an entry, or a folder and the entries inside it), --add widens the scope (a path inside a held entry is recorded as its own entry; only an equal entry answers already holds, nothing written, exit 0); --drop and --add may come in one call to narrow a folder to files: one append, the drop line first; a drop is refused for a path that is no entry or lies inside a wider one, a worktree that cannot be read, a drop leaving the lot no scope, or a file the lot changed in its worktree or committed since its lot base inside a dropped entry that no entry left covers (an equal entry, a literal folder holding it, or a glob matching it; the call's adds count), or a lot base that cannot be read; an add is refused when a path is no valid scope entry, or when it meets another open lot's scope and that lot still holds it: the lot's work is forecast against it (trigger scope, recorded only once the add stands) and a clean pair adds with no overlap record; a forecast conflict (its files and ranges), a met lock file, a forecast that cannot run, or a damaged or unreadable lot refuse, unless --overlap-ok accepts an overlap that names its paths (a damaged lot whose scope reads too, its damage recorded) (recorded in overlaps.jsonl before the add with the other lot, the met pairs, --by and --reason, undone with a taken-back add; a lot whose scope cannot be read stays refused; --overlap-ok without --add is refused); a call whose lines would pass the line limit is refused; an add a lot started or widened meanwhile meets is taken back by an undo line, the entries a drop of the same call removed put back (exit 2), a take-back that would pass the line limit refusing the call first (exit 2), a take-back that cannot be written exiting 1 naming the paths and that lot; each change is one line of scope-changes.jsonl ({ schema, at, op, paths, by?, reason? }) and a scope.changed event; the effective scope (the brief's with the changes) is what the overlap guard, lot status and the card read; a damaged, simulated, committed, canceled or failed lot, a forbidden word and a change line that does not read are refused (exit 2), nothing written; a line that cannot be written exits 1; an added path meeting a lot that merged on the host but was never closed settles that lot first, as lot start does (settled <lot>: …), and the add goes on",
			"keep - keeps a lot's items on purpose (its worktree, review throwaways and branches stay after it is committed or canceled): appends { schema, at, op: keep, by, reason } to the lot folder's keep.jsonl and a keep.changed event, in any state, damaged included; --by and --reason required, one line each, the reason at most 200 characters, orchestrator in any casing recorded orchestrator; a forbidden word, a path, a link, a reference or a plan entry id refused (exit 2, nothing written); the reason it is kept with already answers kept already, nothing written (another reason appends: the history stays); a keep.jsonl with a line that does not read, or that cannot be read, is refused naming it (repair it by hand); an event that cannot be written is one printed line, never an exit; prints <name> kept by decision: <why>; --json { lot, kept, written, next }; a keep never changes the lot's state, its scope's hold or any guard",
			"unkeep - releases a kept lot: appends { schema, at, op: unkeep, by, reason } and a keep.changed event, under the rules of keep; refused (exit 2, nothing written) from the lot's own worktree or one of its review throwaways (-round-<n>, -verify): a lot's own session cannot release what a person kept; a lot not kept answers not kept, nothing written; prints <name> no longer kept and, for a committed or canceled lot whose worktree or branch is left, next: lot prune <name>",
			"station - appends one station event (by: host) to the lot's events.jsonl, never rewriting a line: start answers its run and the end command (a review station's names --verdict <word>); end pairs with --run, else with the one open start of its station, step, round and attempt (several: refused), else repeats the last such end carrying a cost field with the same fields (already, nothing written), else is recorded alone (started: null); --event <id> again answers the first event (already) or is refused when its fields differ; start is refused on a committed, canceled or failed lot, end is accepted in every state, but an end of reviewer or independent-reviewer without --verdict (and without a non-zero --exit) is refused (exit 2, nothing written), naming the words the walk reads: approve or fix-then-repass, or failed or limit to run it again; a simulated lot writes simulated: true; text fields refuse control, line-break and direction characters, vendor, model, tier, effort and session at most 80 characters, step, round and attempt 1-999, tokens, runs and duration non-negative, at most 50 skills (hash: sha256 of the path or of the synced <folder>/<name>/SKILL.md, else null), a verdict of approve, back, fix-then-repass, fixed, disagreed, answered, failed, limit; a line over 4,096 bytes is refused; --from takes the same fields plus phase (start|end) as one JSON object, unknown keys refused, every fault at once; --json { recorded: new|already, run, next }",
			'--by - one line, not empty, checked before the lot is read (answer and stop)',
			"station start reviewer|fixer|adjudicator - --round <n> is required and checked (exit 2, nothing written): the current round (a reviewer the highest snapshot round, a fixer or adjudicator the highest reviewed round after a completed reviewer run of it), not run already (a failed or limit run restarts), an adjudicator only after the fixer's disagreement, within the cap or its go-ahead (the independent review's rounds allowed, and one reopen round per reopen); a repeated --event answers its first event; an end is refused only for a review station's missing verdict",
			"station start - refused (exit 2, nothing written) while an edit station of the lot (test-writer, implementer, fixer) is open, the walk's running start: the line names it and its end, dialecte lot station <lot> end <station> --run <run>; the lot state's refusals, a round refusal and a repeated --event answer come first; an end is refused only for a review station's missing verdict",
			"station start test-writer|implementer|fixer - refused (exit 2, nothing written) while uncommitted files the station writes (test code; production; a fixer both; markdown outside test code is free; deletions are not counted) changed after the last station end (its stateTree against the tree now): the lines name that end, each file with its kind and the route (undo each change, start again, make the change inside the station); a lot with no end yet, an end without stateTree, a tree git no longer holds or a read that fails is not checked; the open edit station's refusal comes first",
			"station start test-writer|implementer --reopen - <why> (one line, at most 200 characters) with --step <n> reopens a lot that landed through its change request and reads ready: a transition reopen (state working, placed at that step, copying the landing's number, url, head and time and the reopen round, the highest snapshot round plus one) is written before the start, the change request approved at its head is first taken back out of the queue (a draft again; one nothing can merge is left as it is), a lot merged by git is refused (exit 2, dialecte lot close), a lot with no landed change request, not ready, a step out of range, a station that reopens nothing or a start of a ready lot without --reopen is refused (exit 2, nothing written); a start with --reopen on a lot reopened already records the start alone; the host refusing the queue step refuses the start (exit 1, nothing written); a reopen that cannot be recorded refuses it (exit 1, nothing started); the lot reads working until lot land lands it again, which appends a ready transition after landing.json",
			"station end - while an edit station's start stays open after the end (the walk's running start), a line names it and its end; --json open { station, run, at, end }, or openWarning when it could not be read",
			"--by orchestrator - refused (exit 2, nothing run) for every verb that signs, run from a lot's workplace (its own worktree, a -round-<n> or -verify throwaway beside it), whichever --by of the line names it, in any casing and spacing: a lot signs --by lot-session; the orchestrator signs from the main checkout",
			'<id> - an index (171 = 0171), a full name, a lot folder or .dialecte/lot; a write verb needs an index unique across every store of the store list, a word naming an existing folder is that folder',
			'exempt|accept|revised|gone|moved|mutation - write .dialecte/lot.json at the package root (tab JSON), keeping the rest; gone <case> --by writes the lot store, not the lot file',
			'moved - a case of the lot moved by a split or a rename of its file or describe after its red (its own title is part of its test call): two cases, or a file (never a glob) and the file or glob its cases moved to under the same names, several files into one each with its entry; tdd red carries the red (flag moved) when the test call and the test code it reads are as that red froze them and it does not pass on the base production, else refuses',
			'accept - a case is <file>::<name>',
			"accept - needs engine evidence for the case at its hash now, the first of: a round red (round-<k>), passing on the lot base (tdd red's base verdict, its reason written existing behaviour (passes on the lot base): <reason>), a person on a case with no red receipt (--by <who> --lot <lot>, from the main checkout of the lot's repository; never an orchestrator, a lot session or a station); a case with a red receipt is refused: it can be proven, and an edited test goes back to the test station (lot station <lot> start test-writer, lot revised, tdd red); without evidence, outside the lot's worktree, or signed elsewhere: refused, nothing written; the evidence is appended to the lot store's accepts.jsonl, and an entry without its store line (or whose case changed) is shown and never counted by tdd red, green, status, the gate, the commit hook and the card",
			"accept --by - a person's accept never counts for a case with a red receipt: refused (exit 2, nothing written), naming the case's route: none when it is proven, tdd green for a red at this version, else putting the test file back, or the test station's lot revised then tdd red (an edit that makes it fail when it passes on the base too)",
			"gone <case> --by - a person retires the red receipts of a case that left its test file (run from the main checkout of the lot's repository; never an orchestrator, a lot session or a station): every receipt of the case written up to now is skipped (retired), so tdd green owes it no verdict, nothing carries it, and a same-named case put back starts without proof; refused (exit 2, nothing written) when the case holds no red receipt in the lot, its newest red is retired already, or the case is still in its test file (put it right instead); the retirement is appended to the lot store's retirements.jsonl, never removed, and a gone <case> without --by is refused, naming the line a person runs",
			'revised - a file or a glob covers every case of its files',
			"revised - only in the lot's worktree while a test-writer station of the lot runs (lot station <lot> start test-writer): else refused naming the running station, nothing written; the revision is appended to the lot store's revisions.jsonl, and an entry without its store line or its station run is shown and never counted",
			'--remove - drops the accept, revised, gone or moved entry written exactly so (a list left empty leaves the file); an entry its list does not hold is refused, naming the closest ones, nothing written',
			'mutation - absent: changed when the diff touches the declared scope, off otherwise; gate = changed that the hand-over waits for',
			'finding - appends R<n>-<k> open to <folder>/findings-ledger.md (made when absent)',
			'finding - a round above the cap without its go-ahead is refused (exit 2, nothing written), but a round of the independent review (one past the last snapshot round per independent pass) and the reopen round of each reopen',
			"decide - rewrites that finding's state cell, every other byte kept",
			"decide - fixed <n> names a snapshot round of the folder or one of the independent rounds after the last one: else refused (exit 2) naming the rounds; a ledger row naming no such round is flagged fixed <n> (no such round) on the card's review line",
			"snapshot - from anywhere, copies what git status lists in the lot's own worktree (a plain hand-over folder: the work tree it runs in; a lot with no worktree, or whose worktree is no work tree, refused naming it, nothing written) to round-<n>/, the deletions to round-<n>.deleted, HEAD to round-<n>.base, { schema, at, stateHash } to round-<n>.state; the folder is a lot folder or stays outside every repository; -- ends the options; a snapshot of a store lot is refused (exit 2, nothing written: no round files, no risk line, no go-ahead row) while an edit station of the lot is open, naming its end line, dialecte lot station <lot> end <station> --run <run>, checked after the round-taken and worktree refusals and before the risk derivation and the cap; the risk class is derived again from the diff first and appended to risk.jsonl as a derived line only when the snapshot goes ahead, a refused snapshot writing nothing (a derivation that cannot run prints ! risk class not derived: <reason> and appends nothing); the cap of review rounds is the rounds of the higher of the effort's class and the class derived now (else the last derived line's) (low or light 1, medium 2, high 3; the effort is the last line of lot risk --effort, else the lot's; a class above the effort prints ! risk class now <class> (<reason>): cap <cap>); with no effort recorded the cap is 1 and a later round is refused (exit 2) naming dialecte lot risk <folder> --effort low|medium|high --by <who>; a round above the cap of an effort is refused (exit 2), naming what set the cap ((effort <e>), or (effort <e>, risk class <c>) when a class raised it), unless it is the reopen round of a reopen (one per reopen, allowed above the cap) or --beyond-cap --by <who> --reason <text> gives the go-ahead, written to decisions.md as round <n> beyond the cap of <cap>: <reason> before the snapshot (once: a retry finds it); --beyond-cap within the cap, --by or --reason without it, and --by or --reason holding a forbidden word are refused (exit 2), nothing written",
			'choice - appends | decision | who | yyyy-mm-dd | to <folder>/decisions.md (made when absent)',
			'choice - a decision the go-ahead reader would read as a beyond-cap go-ahead is refused (exit 2): lot snapshot --beyond-cap writes it',
			"snapshot --beyond-cap - --by is a person's signature in a store lot's folder: run from the main checkout of the lot's repository, never by an orchestrator, a lot session or a station (exit 2, nothing written)",
			"standard - writes <folder>/standard.json (state, note, time), read by the card's standard line; outside (the lot's asks answered outside the documents, written by ask itself) warns, and fails at effort high unless the record's confirmed flag is true (written by ask once a person confirmed every outside answer; by hand false): the flag decides, never the note text",
			"delta - per file, the diff from round-<n-1>/ to the lot's own worktree now, from anywhere (a plain hand-over folder: the work tree it runs in); --worktree adds a throwaway worktree holding round n-1 and prints its removal command; the reopen round of a reopened lot shows the files changed since the landed head it supersedes, and --worktree is refused for it (exit 1); for a lot kept on purpose it prints kept by decision: <why> (by <who>, <date>): the throwaway stays with the lot instead, and --json carries kept and no removal",
			"recap - the <details> part of a change request from the hand-over's records only; writes nothing",
			"verify - from the main checkout of the lot's repository: appends { schema, at, by, note, state } to <folder>/verify.jsonl in one write, state the state hash of the lot's own worktree (a plain hand-over folder: the work tree it runs in); a lot with no worktree (a simulated lot) or whose worktree is no work tree is refused naming it, nothing written; a change of the tree after the last round-<n>/ snapshot is a late fix: the card warns and handover run refuses it (exit 2) until a verify covers the current state (one later change needs a new verify); a snapshot with no round-<n>.state (an older cli) is not checked; no snapshot yet (nothing is late), --by or --note missing, blank or not one line, or holding a forbidden word are refused (exit 2), nothing written",
			"report - reads files only (no git, no process, nothing written): the lot's stations, tokens, money, time, suites per station by time, heavy steps, folders and review rounds from its events.jsonl, transitions, ledger and cards.log; a number nobody reported is unknown, never 0, and a step family whose runs may be unrecorded reads unknown with the reason; --feature lists every lot of that feature in every store (simulated ones counted apart, listed by --simulated; a lot whose folder is gone is read from its cards.log line), a kept lot marked kept; next: the lot's own next command, for a committed or canceled lot kept on purpose whose worktree or branch is left lot unkeep (prune would keep everything); a kept lot adds a kept line and kept in --json",
			'report --kept - every lot kept on purpose of every store of the list and of the folder it runs from, real, simulated and damaged, each read once and filtered on its keep first: <name>  <state>  kept since <date> by <who>: <why>  · worktree present|gone|unknown · branch present|gone|unknown, sorted by name, then <n> kept lot(s) (no kept lot: exit 0); next lot unkeep; --json { lots: [{ lot, state, kept, worktree, branch, next }] }; an id, --feature or --simulated beside it exits 2',
			"export - copies a lot folder to <dir>/<full name>/ without asks/ (links kept as links, those pointing outside it named), adding the lot's cards.log lines and registry entry; refused for a <dir> inside a git work tree and for an existing <dir>/<full name>; every copied file compared by size and sha256 (events.jsonl as a prefix) before the rename, one more copy on a difference; the source is never written",
			"prune - removes what a committed or canceled lot leaves behind, each item on its own proof: the lots named by id, else the lots of --feature in every store of the list, else every lot of every store (--all), else every lot of the store of the folder it runs from; base branches fetched first; per lot its line (state, landing) and one line per item - its worktree (the same proof as lot close: kept with why), its review throwaways (recorded by a step's throwaway-add, or cut by hand at a commit of the lot with no commit of their own and held by no store lot - its own worktree or branch, or the lot its root .dialecte/lot link names, a lot whose identity does not read included: they go when every changed path is held by a commit, else kept naming the path held nowhere), its branch and its throwaways' branches; a lot kept on purpose (lot start --keep, lot keep) keeps every item, reason kept by decision: <why> (by <who>, <date>), before any proof, damaged or not; an open lot's items are kept, reason lot <name> <state>; a branch is kept while it is the base, the branch the main checkout is on, an open or damaged lot's branch (a lot whose identity does not read holds the branch its registry entry names), the stack parent of an open or damaged lot (its stack.json read without its identity), a pending hand-over's or a stash's, while deleting it would lose a commit (a canceled lot's names its commits and the command to delete it anyway), and goes after its worktree when one checks it out; a lot whose worktree is gone and whose landing is not proven is listed stale with the command to stop it; without --yes the plan only; --yes acts in order (worktrees, throwaways, branches), each proof read again at the move, the lot's keep first (a keep, a damage or a folder gone since the plan keeps the item): a throwaway proved again after its move, a branch deleted at its proved tip only (git update-ref -d), a branch still parked in the trash listed waiting for the trash; a throwaway's --force removal starts only after its second proof, so a file written into it in that moment goes with it; a deleted branch is restorable with git branch <branch> <tip> (its removing line in cards.log holds the tip) until git's garbage collection, its upstream config is not restored; worktrees git refused to delete from the trash for more than ten minutes are listed with their git status and the forced removal, a throwaway its second proof left in the trash with why and the command that moves it back; a git read an item's decision rests on that fails keeps the item (could not read <what>: <git's error>), never reads as empty; ids, --feature and --all exclude each other; exit 1 when an item meant to go was kept (one another run removed since the plan is no failure), 2 for a usage error or an id that names no lot or more than one",
			"close - closes a lot or a hand-over: a hand-over of the registry (by name or index), or a lot (its id, name or index), with no registry entry needed; first the landing of every lot the arguments reach (the lot named, the lot an entry registers, the open lots naming an entry's worktree and branch) is read, with the host asked for every lot it reads (one never pushed by lot land, its branch deleted on origin after the merge, included): merged (its tip on the base, its change request merged - the one landing.json names, else the newest of its branch whose head the branch reached, a change request opened by hand included - or its work contained in origin/<base>, a squash read offline) writes its landed fact in <lot folder>/landed.json, commits its pending entry (a lot with none is closed as the lot itself: no registry entry is made) and every outcome reaching it carries the line landed on <base> at <commit>: <how>, landed in --json; a lot kept on purpose keeps its worktree, reason kept by decision: <why> (by <who>, <date>); a lot named by its id that is open is kept with lot <name> <state>: why (its work not in the base, its change request closed, the commits it holds since part of it landed, or the host's silence); a lot whose branch and worktree are gone reads its landing from the latest card line of its own or of a hand-over on its branch whose entry names its worktree, written since the lot was made; a canceled lot closes, its landing never read; then for each committed or abandoned hand-over, and each committed or canceled lot named by its id: its final record first, the card line in the repository's cards.log (a catch-up one when none exists, for every hand-over of the worktree, read back), then a removing line, then its worktree moved to .worktrees/_trash/ and removed in the background by git worktree remove without --force (git refuses one written into since the check: it stays in .worktrees/_trash/), its node_modules parked in .worktrees/_pool-<repository>-<n>, its caches to their own _trash/ entries, then a removed line (trashed or kept); a commit dropped from its branch (reset or rebased away), held by the branch reflog alone, is named under the closed line: git expires it with that reflog (gc.reflogExpireUnreachable), as it would have with the worktree's; a landed or canceled lot's own lot files (its root .dialecte/lot link naming the lot's folder): the root's .dialecte/lot.json and each package's (the folder of a package.json git tracks, or one the lot deleted), archived in that folder first (lot prune and lot close --feature archive the same way), the root's as lot.json and a package's as lots/<package path>/lot.json, or lot.landed.json beside a lot.json holding other bytes, never over one and read back, kept naming both archives when both hold other bytes; every lot file it counted read again right before the move, one rewritten since keeping the worktree, nothing archived; a lot file is removable only when empty or byte-equal to an archive of its own package path; kept first when a lot holds it: an open, damaged or kept on purpose lot naming it, or the lot its root .dialecte/lot link names (a lot whose identity does not read included, reason lot <name> damaged; a lot folder present in the store but not read, lot <name>: its records do not read; a lot folder gone or moved aside holds nothing), the holding lot first (reason lot <name> <state>, or its kept text), then with why when it is the main checkout, on another branch than the hand-over's, locked, another hand-over of the same worktree is neither committed nor abandoned, a link from outside it points into it, dirty, a landed lot holds commits made since its landing (<n> commit(s) made since its landing: <commits>), its removal would lose a commit (<n> commit(s) its removal would lose: <commits>: a commit only its HEAD or HEAD reflog reaches, that no surviving branch, branch reflog, tag, landed tip or remote-tracking ref holds, nor the same change at the same place (a commit of theirs with the same diff, its hunk line numbers included) - a commit made on a detached HEAD), it holds ignored files its removal would delete that nothing else holds (rebuilt folders, dialecte.rebuiltIgnored folders, the .dialecte/lot link, an empty or archived .dialecte/lot.json and copies byte-equal to the main checkout's go), a process or a mutation run works there, lot close itself runs from inside it, or the processes are not known, or the final record cannot be kept or the lot's commit is not known; the branch never touched; a hand-over already closed, or a lot whose worktree a recorded removal moved, answers <the id given> already closed (<the other id of the same lot>), exit 0 (--json: handover the id given, also the other id), nothing moved (a lot whose worktree is gone with no such removal: nothing to close), its lot's landed fact still recorded when the host proves the merge (its landed line beside already closed); exit 1 when one is kept, 2 when a name or index is neither a hand-over nor a lot (the others are still closed)",
			"close - --feature <name> closes a feature at a pipeline's last step: its lots in every store of the list (simulated ones left out); none answers no lot of the feature, exit 1; a lot of it neither committed nor canceled refuses the whole close, listing each with its state, exit 2, nothing moved; else lot prune's plan without branches, acted at once (removing lines by lot-close): every lot worktree and recorded review throwaway of the feature closed on its own proof, branches untouched and not listed (lot prune removes them); then the rehearsal clones of the machine's scratch roots whose marker names a hand-over folder of a lot of the feature (its lot folder, or the folder of a committed or abandoned entry naming exactly one lot's worktree and branch; two such lots keep it: owner not single: <lots>): a dead one (its pid gone, or running with another start time) that no process works in and no link reaches (links read in this workspace and every workspace of the feature's lots; the processes read first, then the lots and the links, again before the moves, the planned lot's keep read on its folder) moved to the workspace's .worktrees/_trash for its own .worktrees/_scratch, else its scratch root's dialecte-trash, with removing and removed lines (item clone); one alive, whose marker cannot tell (no marker, no pid, no start time, an unreadable one), a process works in, or the processes or links cannot be read, kept and named for dialecte worktree prune; a kept lot keeps every item, clones included, with its kept text, and a lot damaged by the time its clones are read keeps them at the plan with its damaged text; a clone of another hand-over is listed, never moved; --json { open, lots: [{ lot, state, landing, items: [{ item: worktree|throwaway|clone, name, decision, outcome }] }], clones: [{ clone, kept }] }; a lot name beside --feature is a usage error (exit 2); exit 0 when every item of the feature went, 1 when one was kept",
			placesNoteOf({ rows: VERB_PLACES }),
		],
		exitCodes: [
			'1  risk --effort: the line could not be written',
			'2  risk: usage; unknown id; a damaged store lot; --effort below the class without --reason, no --by, a forbidden word, a lot that is committed, canceled or failed',
			'2  start: an effort below the risk class without --by and --reason; --keep with a brief keep',
			"2  keep, unkeep: usage; unknown or ambiguous id; a forbidden word, a path, a link, a reference or a plan entry id; keep.jsonl unreadable; unkeep from the lot's own worktree or one of its review throwaways (-round-<n>, -verify)",
			'2  report --kept: an id, --feature or --simulated beside it',
			'1  station: the event could not be written; a reopen the host refused at the queue step or that could not be recorded',
			'2  station: usage; refused (a field, the lot state, open starts, --event with other fields, over 4,096 bytes, a review end without a verdict; a --reopen refused); --run naming no start',
			'1  report: --feature names no lot',
			'2  report: usage; unknown or ambiguous id',
			'1  export: the check failed twice, nothing left',
			'2  export: usage; refused',
			'3  wait, result: input-required',
			'4  wait: an agent failed or hit a limit, run again',
			'5  wait --timeout, result: still working',
			'6  status, wait, result: the lot is damaged: a person must look',
			'2  every verb: the cli is older than the version a repository the invocation reaches asks for (the cli floor); nothing done',
		],
		example:
			'dialecte lot finding ../handover --round 1 --severity nit --at src/a.ts:3 "a finding"',
	},
	inbox: {
		family: 'Grow',
		summary:
			'What waits on someone across every lot store: health findings, questions for a person, questions for a caller, ready hand-overs, failed lots',
		usage: ['dialecte inbox [--repository <name>] [--simulated] [--json]'],
		notes: [
			'reads every store of the store list and the store of the current folder, and the cli scratch folders of the temporary folder, files only: first one line per health finding, red first (duplicate work, landing time and slow worktree adds of the last 24 hours; stalled runs, idle worktrees and leaked scratch folders as they are now), <✗|!> health  <repository>[  <lot>]  <rule>: <finding>  next: <command>; a red finding waits, an amber one is listed only',
			'then one line per waiting lot (one per open question), grouped person, caller, ready, failed and by index, each with its exact next command; then working <n> · simulated <m>; a lot whose records do not read is a damaged line',
			'--repository - the lots and the health findings of the repository folder of that name only (the basename, exactly), the counts too; the health of no other repository and no scratch folder is read',
			'--simulated - the simulated lots that wait are listed in their groups (they are only counted without it)',
			'--json - { waiting: the status of each waiting lot, working, simulated, damaged, skipped: the stores not read (only when one is), health: the findings (empty when none) }',
		],
		exitCodes: ['1  no lot waits, no lot is damaged and no health finding is red'],
		example: 'dialecte inbox --repository scl',
	},
	health: {
		family: 'Grow',
		summary:
			'What went wrong lately across every lot store: duplicate work, slow landings, stalled runs, idle worktrees and leaked scratch folders',
		usage: ['dialecte health [--since <date|duration>] [--repository <name>] [--json]'],
		notes: [
			'reads every store of the store list and the store of the current folder (each once), and the cli scratch folders of the temporary folder, files only: a header with the red and amber counts, then one block per finding (red first, newest first, idle worktrees and leaked scratch after the runs) with its detail lines and its next command; with no finding, one ok line naming the rules',
			'--since - the window of the duplicate work, landing time and worktree add rules: <n>h, <n>d, a date (its midnight UTC) or a date and time with its zone; default 7d',
			'--repository - the findings of the repository folder of that name only (the basename, exactly); the scratch folders, which belong to no repository, are left out',
			'--json - { since, findings, counts: { red, amber } }',
		],
		exitCodes: ['1  a red finding'],
		example: 'dialecte health --since 24h',
	},
	plan: {
		family: 'Plan',
		summary:
			"What can start now in a plan's lot block, whether the block is valid, a mark on an entry",
		usage: [
			'dialecte plan next <plan.md> [--json] [--all]',
			'dialecte plan check <plan.md> [--json]',
			'dialecte plan mark <plan.md> <id> done --by <who> [--reason <text>]',
			'dialecte plan mark <plan.md> <id> done --landed <sha> --by <who> --reason <text>',
			'dialecte plan mark <plan.md> <id> superseded --by <who> --reason <text> [--replaced-by <id>]...',
		],
		notes: [
			"the block - one fenced ```json dialecte-lots block in the plan, or the file <plan without .md>.lots.json beside it (both or neither: refused); each entry's id, kind (lot, fix, spec, person), dependsOn, scope per repository, heavy steps, brief and match (branch, handover, feature); unknown keys refused, every fault at once",
			'next - proposes only, starts and writes nothing: the state of each entry read from the stores, the hand-over registries and the worktrees of its repositories (files only, no git process: a lot reads committed by its registry entry or its landed fact, landed.json, which lot land, lot close and worktree prune write once its landing is merged), the open lots, the lots that can start in critical-path order (shares:, merge:, unverified, stacks, next command), the held ones with each scope pair met (a ready lot meeting an open lot is proposed with shares: <pair> (<lot>, forecast clean) when the last forecast that lot recorded is known and shows no conflict inside the met entries; it stays held on a met lock file, a conflict inside the met entries, or an open lot with no known forecast; two ready lots that meet are both proposed), the landed lots (lot <name> committed: hand-over committed in <folder>, branch on <target>; until lot close closes that hand-over), person entries without a mark, the spec work, what each entry waits for, the parked ones, the live heavy steps with the load against twice the cores and the available memory against 2 GB (advice only); --all lists the done entries; --json { plan, repositories, counts, entries, proposals, held, landed, specWork, heavy, unknown }',
			'check - the block parses and every repository is a git main checkout (two names for one common folder refused); one line when valid; --json { plan, valid, faults }',
			"mark - a person entry only: appends { plan, id, state: done, by, reason, at } to <state>/dialecte/plans/<sha256 of the plan's real path, 16 hex>.jsonl, once (again: already); per machine; --landed <sha> for a lot or fix entry landed outside the lot store (a lot landed by hand, or stopped after its work landed in another lot): one --landed per repository of the entry (<repository>:<sha>; a bare <sha> for an entry of one repository); origin fetched, each commit must be on origin's base branch of its repository and change a path of the entry's scope there; the mark records { landed: [{ commit, repository }] } and the entry reads done by them (realizedBy kind landed); an entry its records already say done takes none (answered, nothing recorded); a lot or fix entry takes no plain mark, a person entry no --landed",
			'mark superseded - an entry of any kind other entries replaced: appends { plan, id, state: superseded, by, reason, at, replacedBy } (each --replaced-by an id of the block, never the entry itself; replacedBy [] when none is given), once (again: already); --reason required, --landed refused; the entry reads done (realizedBy kind superseded, name the --by), so nothing waits on it; the replacing entries do not take over its dependents (a dependent that needs their work names them in its dependsOn); --all lists it as <id> (superseded by <ids>); an entry its records already say done takes none (answered, nothing recorded)',
		],
		exitCodes: [
			'1  next: no lot or fix can start now (spec work may still be listed)',
			'2  usage; no block or an invalid one (every fault listed); a repository that is not a git checkout; mark: a lot or fix entry without --landed (or without --reason), a person entry with it, a commit not on the base branch of origin, an unknown id; superseded without --reason, with --landed, or a --replaced-by not in the block or the entry itself; --replaced-by with done',
		],
		example: 'dialecte plan next 33-LOT-ENGINE.md',
	},
	gate: {
		family: 'Check',
		summary: "The package's Definition of Done with the real counts",
		usage: [
			'dialecte gate [--fast | --full] [--base <ref>] [--no-reuse] [--declare <path>]... [--json]',
			'dialecte gate --hook [--no-reuse]',
			'dialecte gate --release [--base <ref>] [--no-reuse] [--json]',
		],
		notes: [
			'steps from package.json "dialecte": { "gate", "generatedDocs" } or the defaults; --full then runs npm run type-narrowing when the package has that script and no step runs it (a skip line when it lacks it); refuses while a hand-over script holds the repository',
			"--fast - the default; starts with the worktree's hygiene (nothing staged, no stash on its branch, new files declared)",
			"in a lot's own worktree, --fast and --full end with the lot's conflict forecast against main and every open lot (as lot forecast, recorded with trigger gate): forecast: <verdict>, then one ! <against>: <why> line per comparison it does not clear, said before the notes and the verdict; --json adds forecast { verdict, lines }; a warning only, the gate's verdict and exit never change; none in a review throwaway, none for --release",
			'a failing vitest test step is rerun once, serially, on its failing files: passing there it is flagged flaky in parallel',
			"a test step's record keeps the test keys its runs ran and failed (|<project>| <file>, or the file alone for vitest's default project), its failing cases (<key> > <case path>) and how it chose its tests (all, changed, scoped, or named when its command filters tests by name or tag (-t, --testNamePattern, --tagsFilter): such a step records no ran file, so it clears no key and is no whole-suite pass; a step that skips files (--shard, --exclude, --changed, --related, a file argument, related) clears the keys of the files it ran and is no whole-suite pass); in a lot's own worktree each run (--release included) folds into the gate part of the lot's tests.json, whose ledger keeps a failure open until a newer run ran its key, or a passed step that selects every test covers its project (the step records the project names its command selects), and nothing in that run failed it, or a whole-suite pass (lot land and lot approve refuse while one is open); before its steps a run in a lot's own worktree folds the earlier runs' records first, and refuses (exit 1, nothing run) when that fold cannot be written: it would overwrite the record of its mode; a --fast run in a lot's own worktree then runs each changed-only vitest test step that passed once more on the files the open ledger keys owe (the --changed word removed, those files that HEAD holds appended): a pass clears their keys, a failing owed file fails the step, and no record answers the run while a step would run owed files (scoped steps, --full, --release and --hook run no such pass)",
			"the default lists end with a scoped rules step (dialecte rules); a step whose run starts with the word dialecte, or in the cli's own package with node src/cli.ts, runs as the gate's own cli (its node and entry file, never node_modules/.bin); in the cli's own package so does an npm run <script> step (optionally -- <args>, appended) whose script is one cli self-call command with no pre or post script, while a script that runs another npm script runs as written, its line noting (npm run <script> runs other npm scripts: run as written); a dialecte step's line ends (dialecte <version>); a missing dialecte bin fails that step, never the gate",
			"the --fast, --full and --hook lists gain, after their own steps and in workflow order, each step of the repository's CI check job no listed step already runs (the same npm run <script>, or the same cli words and, when one of them runs the installed cli (npx --no-install dialecte), only another that does too: a listed dialecte rules and the check job's npx --no-install dialecte rules --base both run, the latter as rules (CI)); such an installed step runs the repository's node_modules/.bin/dialecte, never npx nor the gate's own cli, its line noting (dialecte <version>, installed) (unknown when its package.json gives none), and with no such bin it fails naming npm ci, never the gate; in the cli's own package a node src/cli.ts step, or an npm run <script> step whose script is one such call (the same conditions), runs as the cli running the gate, elsewhere as written; such a step's line ends (from CI check), and --release never adds them; a step the gate cannot run (an if on anything but the event, a run of several lines, no run, a run holding an expression, an expression in an env value other than BASE, a check job that calls another repository's workflow or a job of the called workflow that calls a workflow: it calls <uses>) is said under the steps as left to CI: <step> (<why>), a workflow file that is no YAML as CI check job unreadable: <file>; a step whose BASE env is an expression gets the gate's base commit in BASE, for that step alone, and without one (no base branch, no commit yet) is left to CI: <step> (no base commit), never run with an empty BASE",
			'a step running npm run <ns>:check of a package that also has <ns>:generate gets that generator: --fast and --full run the generators after the hygiene and the tdd step, before reading what the run is keyed on, and say generated: <files> (each file whose content they changed, a new one included) or generated: nothing changed; a failing generator fails the gate with its output, no step run; the run is checked and recorded on the regenerated files',
			"--hook runs the generators after its scope, design and tdd steps, before any step is answered or run, and stages nothing; a failing generator fails the commit with its output, no step run; in a CI-first repository the commit must hold the whole working tree, else (a change not staged, an untracked file not ignored) the generator's step fails with <ns>:generate: the commit must hold the working tree: stage <paths>, its check not run; in a repository that lands through a hand-over only the files the generator rewrote fail it: <ns>:generate rewrote <files>: add them to the commit",
			'a green record of the same tree, install and steps answers the steps after a fresh tdd step; --no-reuse runs them',
			'--full and --release hold the machine awake while they run (macOS: caffeinate -i -w <pid>; DIALECTE_KEEP_AWAKE=0 turns it off); a run that spanned a sleep keeps sleptMs on its record and the card says it',
			"--hook - in a commit hook, no test suite (CI runs it on every push): on a commit of a lot's branch, from any worktree, the scope step comes first, whatever dialecte.gate.hook declares: the lot's whole work up to the commit (its lot base against the index tree being committed, both sides of a rename, deletions included) must lie inside its effective scope (the brief's with lot scope's changes; .dialecte/ records left out), else the commit fails naming every path outside and the lot scope <lot> --add ... --by lot-session to run (a path holding a glob character gets no add), no other step run, the failed part in the lot's events; a review throwaway, a committed, canceled, failed or simulated lot, a first commit and a merge in progress skip it; a damaged lot or a lot base that cannot be read fails it; with no base branch it holds the staged change (held against HEAD: no base branch); a branch no lot names gives no line; then the design step; with \"dialecte.gate.hook\" declared, the tdd receipts of the lot first (every new or changed case since the lot base proven red then green, unchanged, accepted or revised, each closed case proven passing at the production as committed: its last run at its test file now passed it there, else listed stale (proven at another production) or refused (its last run refused it), both naming a tdd green run (measured from the lot base), or unproven (no proof receipt: a case moved into a file a red ran before the move) naming a tdd red run; a case skipped as written is never listed; a test file moved with its bytes lists its cases too; a first or merge commit skips it), then the declared steps (the cli: check, then rules on the touched files); without one, every step of --full, a scoped one against the hook base; each step answered by a green record (any mode) of the committed tree and install that ran it as it is now, else run; the running line names the steps it runs",
			'--release - alone: "dialecte.gate.release" (default: the --full steps), every scoped step against the empty tree (--base feeds only the tdd step); records dialecte-gate-release.json; each of its steps answers a hook step of the same step hash (a scoped one at any base: it checked everything); its green record answers a rehearsal, contrib and the card when the list covers full (same name, run, counts and changedOnly for every full step)',
			'scoped steps ("scoped": true) get DIALECTE_GATE_BASE, _TREE, _CHANGED (the changed paths byte for byte, NUL-separated, relative to the repository top as git diff --name-only names them; a declared failing path is relative to the package root) and _SELECTION, where they write { schema: 1, base, tree, changed, selected: [{ id, reasons }], skipped: [{ id, reason }] } (both lists required, reasons non-empty); the base is --base <ref>, else the merge-base with the base branch (the first found: "dialecte.baseBranch", origin/HEAD, main, master; each local, else on origin), else the empty tree; a local base branch holding commits origin\'s lacks: a note naming the count, the base read from origin\'s; select from the working files; without the gate (no DIALECTE_GATE_SELECTION): select everything',
			'a step whose run is npm run <script> the package lacks is not wired: a default step fails a --full or --release run (a --fast one says it and goes on), a declared step fails in every mode; then no step runs, the others read not run: a step of the list is not wired; "dialecte": { "gate": { "skip": { "<default step>": "<reason>" } } } (dialecte.gate.skip) opts a default step out, a warning with its reason',
			'a scoped step: an empty selection exits 0 without starting vitest (nothing selected since <base> (<n> paths changed)); a non-empty one on a counts: "tests" step that runs no test fails; a failed scoped step counting tests is rerun once serially on a test failure (a failed test, a FAIL line, vitest\'s error markers), whatever runs it: the failing files (after -- through npm run), then --no-file-parallelism, and it must select the same ids (one vitest invocation, or --passWithNoTests on each); the selection may declare "failing": [paths relative to the package] the record keeps with the ones the output names; "heavy": true marks a heavy suite, outside the command hash',
		],
		exitCodes: [
			'2  an option the usage lines do not name, or --base / --declare given last without its value: the usage printed (--json: { error, usage, next: null }); no step run',
		],
		example: 'dialecte gate --full',
	},
	tdd: {
		family: 'Check',
		summary:
			'Receipts that each new test failed on an assertion before the code, then passed untouched',
		usage: [
			'dialecte tdd red [<test file>]... [--base <ref>] [--json]',
			'dialecte tdd green [<test file> | <test file>::<case name>]... [--base <ref>]',
			'dialecte tdd status [--base <ref>] [--json] [--flags] | tdd status --legend',
		],
		notes: [
			"floor - the cli floor of lot (see lot's help) guards tdd too, read before any live output opens: a cli older than the package's floor runs nothing (exit 2, the refusal and its fix on standard error; --json { error, next: null }); results print on standard output when they exit 0, on standard error otherwise, after the progress already written",
			"red - every case of the changed test files must fail on an assertion (or a stub's 'not implemented' inside an asserting expect); a passing new case, a missing export, a type or syntax error, a timeout, a .only is refused; the files without a refusal are frozen",
			"green - runs every case of the changed test files and of the test files moved with their bytes; each case it runs must pass whatever its proof, else refused (a refused receipt, exit 1); a case with a red receipt, its test code as frozen, production changed since its red, records a green receipt; a case proven without a red (unchanged, accepted, revised, the base's case of a moved file) records its proof again when its last run is not at this production and its test file now; a case proven without a red that the run did not run (a moved file's skipIf skipped only at this run, a node:test todo reported pending) passes and is recorded again the same way, its line ending skipped at this run; a case skipped as written is not judged; a case with a red receipt that the run gave no verdict in its project (its file failed to load there, it was skipped, or its project does not run the file) is refused at every green that runs its file, naming the case and the project (exit 1, no receipt); the red of a case that left its file, earned by a wrong test form, is retired by a person with lot gone <case> <reason> --by <person> --lot <lot>: green no longer owes it, and a case put back under that name starts without its earlier receipts",
			'status - per case red, green, unchanged, missing receipt, test edited after red, flags; takes no test file or case (exit 2)',
			'uncounted - a red, or a green run proving a case for the first time, taken while production is back at an earlier content (a file put back) is written flagged rollback and never counted: its line carries not counted (production rolled back), the summary says, the run exits 1, the rollback line names the files and the route follows; the case reads as if the receipt were not there (status, the gate, the hand-over card and the commit hook name it as skipped); a green of cases already green is not flagged',
			'paths - a test file or case named on red or green may be written from the package root, from the repository top or absolute: it is read as the package path, a leading ./ reads from the package root (the way out of ambiguous: a top-relative word whose first segment the package root also holds); a path outside the package, ambiguous, empty or the package itself is refused (exit 2, nothing run or recorded); a name matching no test file of the change is refused (exit 1, naming the word, its read form and the closest changed test files)',
			'rollback - tdd red is refused whole (exit 1, one refused entry, no receipt nor freeze) when production is back at a state the lot left after a green, or when a case whose last receipt is green (or kept) now fails, run again alone (passing alone: a (flaky?) line, the run goes on); the guard cases its own run does not cover run in one runner call of their own, and production is read again after it: moved, the run is refused (run tdd red again)',
			'production - each file by its bytes, a link by its target text (never followed); a folder git lists as one entry (a nested repository) refuses tdd red and green (exit 2, on standard error, nothing recorded); the untracked outputs of a skills sync its manifests list in the host folders are not production',
			'placement - tdd red is refused before any run (exit 1, nothing recorded) while the lot adds a source file outside a test folder that imports a test runner module or test code (directly or through another), none of its receipts holding it yet: it names each file and the module that makes it test code, and the move into a test folder; a declared production folder, a setup file and a file production code of the change imports (directly or through another) are not named',
			"accept|revised - an entry of the lot file counts only with its lot store evidence (lot accept, lot revised); one without is shown on its case's line and never counted",
			"base - the change is measured from the lot base: HEAD's fork point from the base branch (the newer of the local branch and origin's), or from an open stack parent's line; a stacked lot that merged the base branch is measured from the join of both lines (the base line says joined with), so the base's commits are not its own; HEAD only when no base branch is found; a green taken before a rebase still counts after it",
			'--base - measure from where HEAD left the ref given instead of the lot base; a base verdict (passes on the lot base, written after the code, passes on the base too) is recorded only when that merge-base is the lot base: elsewhere a case that passes proves nothing',
			'declarations - a gone or moved entry of the lot file naming a path the change leaves unchanged, or one known nowhere (not at the base, not now, not in the receipts), is refused before any run, naming its lot gone --remove or lot moved --remove; a test file deleted on disk is a deleted file, never read; a test file git reports renamed is read at the base at its old path (its untouched cases unchanged), a moved entry may name that old path, a gone entry naming it is refused (a case removed in the rename is gone at the new path), and a file-level moved entry on a pair tdd matches itself is listed not needed, never unused',
			"carried - in a lot started with lot start --from <lot>, a passing case of the change nothing else proves (no receipt but refusals, no accept, revised or moved entry) carries the canceled lot's red when its test call, test file, the test code it depends on and the production slice of that lot's green are byte-identical now: a red flagged carried (that red's flags kept, carried from <lot>: its red of <time>), whose green runs again; else refused not carried from <lot>: <why>, or carried from <lot>, but it passes on the base production; carry.json or a copy of it unreadable or changed since the start refuses the whole red run (exit 2, nothing recorded)",
			'--legend - the tdd terms of the hand-over card',
		],
		exitCodes: [],
		example: 'dialecte tdd green',
	},
	rules: {
		family: 'Check',
		summary: 'Code-rules self-check of the changed files (syntax tree, not greps)',
		usage: [
			'dialecte rules [<files...>] [--no-base] [--json]',
			'dialecte rules --base <ref> [--json]',
		],
		notes: [
			'types / constants in their files, named functions, no await in an argument, object parameters, full words, no standard citation (nor, in a contributor profile, a plan tag, acceptance criterion or ticket number); temporary-root-shared; raw-git-repository on test and test support files (a git clone / git init argument list in a git call, init --bare aside: make the repository through a test helper that gives it an identity; allowable); bare-tmpdir on production files (every temporary folder under one scratch root; allowable); their messages name the cli helpers only in the cli',
			'a contributor: no consumer name nor forbidden word (git config dialecte.forbiddenWords and $XDG_CONFIG_HOME/dialecte/forbidden-words, else ~/.config/dialecte/forbidden-words; whole words, any case); no list: one line, and the check is not run',
			'without files: the changed list a scoped gate step hands (DIALECTE_GATE_CHANGED), else the files changed against HEAD and the new ones; a file it cannot read or parse is an error',
			'quality rules: argument-mutation, query-in-loop, long-function on implementation files; table-branch, without-export-xml, export-without-queries, fixture-builder, plan-tag on test-shaped files; on test-shaped Dialecte changes: xml-splice, xml-replace, transaction-spy, act-repeats-call, act-snapshot, act-format-check, inline-document-long, expected-fixture, fixture-case-comment (warning), test-file-long, fixture-file-long, fixtures-module, fixture-builder an error; in an app only Dialecte-change script files are judged, the others counted in one line (a contributor package is never an app); with the gate base, an error on a line the change did not add is a warning; without a gate base, or with an empty-tree one (as gate --release hands), the order every caller shares: in the worktree of a store lot its lot base read from git (its fork point from the base branch, or from the line of the lot it was started on while that lot is open; never the base recorded at its start, which a rebase leaves behind; with no base branch found, the newest of the commit it recorded at its start, when HEAD holds it, and a release tag descending from that commit, else no base), else the merge-base with the base branch (skipped, for an empty-tree base and for a run without a gate base, when it is the commit of HEAD), else the last release tag <name>@v<version>, else no base and every error kept; a lot base that cannot be read (its stack parent unreadable) is no base, never the merge-base, said in a rules: no base (<why>) line by every run that reads the order: without a gate base, with an empty-tree one, and on the contrib rules row; a run without a gate base prints one line naming it (rules: base <sha> (the lot <name> | the merge-base with <branch> | the merge-base with the base branch | the release tag <tag>), or rules: no base (<why>) when the lot base cannot be read)',
			'changelog-edit (an error), in a package keeping a changes/ folder: CHANGELOG.md edited without the package version bumped; write the entry in changes/<lot>.md (dialecte changelog)',
			'released-changelog (an error, no opt-out), on CHANGELOG.md in every package: a released ## [<version>] section the change altered - lines added, removed or reordered (a run of blank and link reference definition lines holding a definition compares as one blank line: a definition renders nothing), the section removed, or its heading repeated - judged against the base branch and where the change left it (a section main corrected after the branch point, or a release the branch predates, is no finding); the release base a rehearsal hands its hooks (DIALECTE_RELEASE_BASE, to the scoped rules step alone) replaces the base branch; no base branch: one line, not judged (--json: releasedChangelogNotJudged)',
			'unregistered-refusal (an error, no opt-out), on the modules src/lib/engine-exits/covered-modules.json lists: a string or template literal holding two spaced words; move it into a keyed registry or a *_LINES object; each list entry is read as a package path (a leading ./ or a repeated / is cleaned) and must name a file of the package: an entry naming none (missing, a directory, outside the package, a .. segment, absolute, empty, a trailing space) is one error on the list file, line 1, naming the entry as written, the valid entries still covering their modules; limits: a change that only deletes a covered module is not judged (the list entry goes stale and is caught at the next run that judges anything), an entry differing only in case passes on a case-insensitive file system and covers nothing there',
			'--base <ref>: the files changed from the merge-base of <ref> and HEAD to the worktree are judged (deletions left out; uncommitted ones in), that merge-base the base of the softening as a gate base would be; files given with it, or a ref naming no commit, exit 2',
			"base-aware rules (warnings, against the base the run judges the change from: --base; else in a store lot its lot base, a lot with none refused; else outside a lot, in a scoped gate step, the base the gate handed when it is no empty tree (source base-branch when it is the merge-base below, else gate); else the merge-base of HEAD with the upstream base branch (origin/HEAD, main or master, or dialecte.baseBranch, read at origin's copy when there is one), HEAD's own commit included (the uncommitted change); never a release tag): duplicate-read, an added function reading the same element and three or more attributes as an existing one (a named set counts three), or whose name shares two words with an existing function it does not call (generic words such as read, list, file, path or name left out); shared-export-changed, an export imported by a file of another folder (a sub-folder included) newly shared, re-signed (its parameters, return type, or a sibling .types.ts type they name), its body changed, or removed; docs-not-updated, in a contributor library (no bin), a public api.json entry added, re-signed or removed whose doc page (doc/ Markdown or README naming its last two route segments, or its whole route in a code span) the change did not touch; one line names where they stand: quality: since <short> (lot | base-branch | flag | gate), or quality: not run (--no-base | no commit yet | not a git repository), no line without a package.json; no base found (no base branch, a base branch sharing no commit with HEAD, a shallow history, a gate base naming no commit, a lot with no lot base, its why naming a release tag found in its place: never the quality base) exits 2 with rules: no base for the base-aware rules: <why>. Fix: <fix>, the fix fitting the run (a bare run, a scoped gate step or hook, a lot, a shallow clone), nothing judged nor recorded; notes under it: public API: <route> removed: still named by <pages>, ! public API unknown (<why>), aliases changed, when a tsconfig or Vite config changed (the base edges read with the aliases of the tree); a run that judged the whole change writes dialecte-quality.json in the worktree git folder; contrib never runs them",
			'--no-base: skips the base-aware rules and says so (quality: not run (--no-base)); every other rule and the softening base unchanged; with --base, exit 2',
			'--json: dialecteChanges (the verdict of each file), notJudged, baseLine, qualityLine, quality (the base, the examined files, duplicates, sharedExports, publicApi, docs); described by rules.schema.json (schema 1)',
			'opt-out: // dialecte-allow <rule>[, <rule>]: <reason> (15 characters at least) on the line or the line before (for argument-mutation, long-function also in the comments before the function, its doc comment included; for act-repeats-call, act-snapshot, act-format-check inside an act also the line before the act); fixture-file-long: <!-- dialecte-allow fixture-file-long: <reason> --> on the first line of the fixture; invalid-allow, unused-allow; --json counts the findings silenced per rule in allowed',
			'an API index that cannot be read: query-in-loop does not run, one line names the file and why',
			"commit-identity (an error, no opt-out), in a store lot's worktree: each commit since the lot base whose trailer (the last trailer block only), author or committer names a coding-agent host, or whose message holds a forbidden word or reference, on its short sha; outside a lot no commit is read",
			'not judged: an alias of a parameter or of a query (aliases are not followed); query-in-loop is syntactic and one level (a read in a function the loop calls is not seen); a table imported from a sibling file; plan-tag flags round, step or station followed by a number in a title (reword it, or opt out); fixture-builder reads a <word> placeholder in a template string as XML (opt out); act-repeats-call counts a call after an early-return arm that makes the same call as two; a *Query-named binding that is no query, or a run with no readable API index (no core groups), can make a unit of a call chain',
		],
		exitCodes: [
			'1  an error finding',
			'2  --base with files, a --base naming no commit, --base with --no-base, no base for the base-aware rules',
		],
		example: 'dialecte rules src/commands/lot.ts',
	},
	contrib: {
		family: 'Check',
		summary: 'The contributor checks of a dialecte package (profile contributor)',
		usage: ['dialecte contrib [--no-reuse] [--json]'],
		notes: [
			'after gate --full and before handover: rules on the changed files (against the base of the lot, the order the rules step of the gate shares: the lot base of the store lot read from git (its fork point, never the base recorded at its start), else the merge-base with the base branch, as the rules step of the gate takes it, else the last release tag <name>@v<version>, every error kept without any; a rehearsal against the tip its last merge lot merges, else the gate base of the repository at the HEAD of the lots file: an error on a line the base holds is a warning; the base-aware rules are not run there, its note says so: base-aware rules not run here (dialecte rules runs them)), the "dialecte": { "contrib": { "steps" } } (default: npm run doc:build with the generatedDocs restored, npm run type-bench:check), the type-bench step alone handed the base of the change in DIALECTE_CHANGE_BASE (the base of the rules row when it is a commit; a rehearsal hands the tip its last merge lot merges, else the lot base of its repository, and with neither does not run that step), npm run type-narrowing when the package has that script and no step runs it (a skip line when it lacks it), no dependency named by a local folder, the mutation line when a scope is declared',
			"the changelog row (after rules): first the released CHANGELOG.md sections, on every run, changed by the lot or not (a merge brings them): a section altered against the base branch and where the change left it fails the row, naming it (rules: released-changelog); the record is keyed on the base's and the merge-base's CHANGELOG.md, so a release on main runs the row again; then in a package keeping changes/, a change that edits README.md, a page under doc/ or a file the package lists in dialecte.changelog.asking (a folder ends in /; the cli lists its command map) adds a changelog fragment changes/<lot>.md, or a no-entry note changes/<lot>.none.md saying why; else it fails naming the file",
			'a step a green gate --full of this tree and install passed with the same command is not run again; --no-reuse runs every row',
			'a step whose run is npm run <script> the package lacks is not wired: it fails, default or declared; then no row runs, the others read not run: a step of the list is not wired; "dialecte": { "contrib": { "skip": { "<default step>": "<reason>" } } } (dialecte.contrib.skip) opts a default step out, a warning with its reason',
		],
		exitCodes: ['2  refused in a consumer (nothing written)'],
		example: 'dialecte contrib',
	},
	changelog: {
		family: 'Check',
		summary:
			'Changelog fragments (changes/<lot>.md): check them, or fold them into CHANGELOG.md for a release',
		usage: [
			'dialecte changelog check [--base <revision>]',
			'dialecte changelog release <x.y.z> [--date YYYY-MM-DD]',
		],
		notes: [
			'a fragment: one changes/<name>.md per lot (a no-entry note changes/<name>.none.md holds why a visible change has none), its entries under the changelog headings ### Added, Changed, Deprecated, Removed, Fixed, Security; a package keeping a changes/ folder edits CHANGELOG.md only in a release (rules: changelog-edit)',
			"check - every fragment readable (a known heading, no loose text, no empty or repeated section, no HTML comment, code fence or HTML block that never closes, and in each block or item a release moves no raw HTML but whole comments and balanced bare tags of an inert element, nor a block that moving the breaking items first would read otherwise; read as CommonMark reads it), the Unreleased part of CHANGELOG.md, then its released sections: none altered against the base branch and where the change left it (rules: released-changelog); --base <revision> judges against that commit alone, the one the change goes onto (the CI check step hands the merge queue's base, or a `pull_request` merge ref's first parent)",
			"release - writes ## [<x.y.z>] - <date> (default today, local) under an emptied ## [Unreleased] (written above the first version when missing): the Unreleased summary and entries first, then each fragment in file name order, section by section, each section's breaking items (a bullet opening with **Breaking, Breaking: or Breaking (types):) first, the blocks read as CommonMark reads them (each item of a - list a block, any other block whole and never reordered) and joined as oxfmt leaves them (a blank line after an item holding a second block and around any other block); deletes the fragments and the no-entry notes; nothing written when a fragment or the Unreleased part cannot be read. A version CHANGELOG.md already holds as its newest section, which the base branch has not released, is folded again: its entries first, then the Unreleased ones and the fragments, its summary kept; no-entry notes count as something to fold",
		],
		exitCodes: [
			'1  a fragment or the Unreleased part cannot be read, a released section is altered (check), the release is refused (no CHANGELOG.md, the version released on the base branch, no base branch to tell, the changelog of the base branch unreadable, not the newest section, nothing (new) to fold), or a fragment could not be deleted',
			'2  usage: no verb, a version that is no x.y.z, a date that is no YYYY-MM-DD; --base names no commit of the repository',
		],
		example: 'dialecte changelog release 0.8.0',
	},
	ci: {
		family: 'Check',
		summary:
			'The CI files shipped as a template: write them into the package, report drift, run the publish guard',
		usage: ['dialecte ci sync [--dry-run]', 'dialecte ci check', 'dialecte ci publish-decision'],
		notes: [
			'the template: the workflows (ci.yml, publish.yml and their reusables), .github/pull_request_template.md, .nvmrc and changes/.gitkeep; ci.yml selects its jobs from package.json: type-perf with a type-bench:check script (its bench step handed the base the change goes onto in DIALECTE_CHANGE_BASE: the base sha of the merge queue, else HEAD^1, skipped on a dispatch), docs with a doc:build script, the Playwright install with a playwright dependency, the npm run skills:check step of the check job with a skills:check script; the check job always runs rules --base of the cli over the change (the base sha of the merge queue, else HEAD^1, skipped on a dispatch), where --no-verify cannot skip it; a build script is required (publish.yml builds the package)',
			'the repository owns .github/workflows/_test.yml (ci.yml calls it: a workflow_call trigger; a mode input of type string gets pr on a `pull_request` run, full in the merge queue) and every other workflow file the template does not name; they are listed, never written',
			'sync - writes what differs from the template, deletes the retired files (pr.yml, _lint.yml) and the reusables no job of the package calls; an update prints its diff; a second run is in step; --dry-run writes nothing',
			"check - the same comparison, read-only: each drifted file with its diff, then the fix; the template's _check.yml runs it on every `pull_request` run",
			"publish-decision - the publish guard of the push to main (BEFORE, GITHUB_OUTPUT): publish above npm's latest, a pre-release under next, a missing release tag pushed alone, a failed npm query refused",
			'publish.yml keeps its name and its push trigger: npm trusted publishing names the file',
		],
		exitCodes: [
			'1  sync: the own _test.yml is missing or breaks the contract (the managed files are written); check: drift or a broken contract; publish-decision: refused, or BEFORE, GITHUB_OUTPUT, package.json or git failed',
			'2  usage, no package.json, a package.json with no name or no build script',
		],
		example: 'dialecte ci sync --dry-run',
	},
	mutants: {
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
	handover: {
		family: 'Hand over',
		summary: 'The guarded commit-by-lots hand-over a human runs, from a lots file',
		usage: [
			'dialecte handover write <lots.json> [--release] [--target <branch>] [--out <id|folder>] [--rehash] [--json]',
			'dialecte handover show [<name|folder>] [--json]',
			'dialecte handover review <name|index|folder> [--json] [--print]',
			'dialecte handover run [<name|folder>] [--rehearse [--keep] [--full]] [--resume-merge] [--not-a-lot --by <who> --reason <text>]',
			'dialecte handover abandon [<name|folder>]',
			'dialecte handover list [--root <dir>] [--json]',
			'dialecte handover --legend',
		],
		notes: [
			"floor - the cli floor of lot (see lot's help) guards handover too, read before any live output opens: the folders read are the current folder's package and the repositories of the hand-overs and lots files its words name (handover <lots.json> included); a cli older than their floor runs nothing (exit 2, the refusal and its fix on standard error), the repository probe of the card included",
			'write - the hand-over folder (lots.json, snapshot, one-line commit.sh) and its card, registered in <git common dir>/dialecte-handover/<name>.json under the real path of the folder; handover <lots.json> is the same; --out <id> writes into the lot folder, refused (exit 2, nothing written) for a simulated, canceled or failed lot, an open question, a lots file of another worktree or branch; any folder whose hand-over is committed is refused',
			'write --target <branch> - the branch the lots land on, recorded as target in lots.json (default: the base branch resolved at write time); a branch with neither a local nor an origin ref is refused (exit 2, nothing written)',
			'show - the card again, recomputed, nothing written; without an argument the newest of the branch; BLOCKED with a ! line when the target branch moved past the hand-over (merge it first); BLOCKED with a ✗ processes line naming the processes left running in the worktree (no terminal, not under an editor, not named in git config dialecte.personProcesses); BLOCKED with a ✗ merges line when a merge lot not committed yet has no recorded tree, worded as run refuses it',
			"review - opens the hand-over's worktree in a new editor window, started detached (a hand-over holding a merge lot first writes review/lot.diff, the lot's change against head, and opens it too); the editor: git config dialecte.editor in the worktree (its words, no flag added), else the first known editor found on PATH, else code; never $EDITOR; --print prints the command line and starts nothing, --json answers { editor, command, opened }; refused (exit 2) for an unknown hand-over, a worktree that is gone, an editor not found",
			"run - what commit.sh runs: each guard with its time, each lot announced, the hook live, the card; without a folder the one registered hand-over still to run; --rehearse commits in a scratch clone; refuses a canceled lot (exit 2); the lot guard refuses a hand-over folder that is not a lot of the store (exit 2) unless --not-a-lot --by <who> --reason <text> gives the go-ahead, recorded first as a not a store lot: row of its decisions.md (an existing row counts), and always a simulated or damaged lot; a rehearsal prints ! and goes on; holds the machine awake while it runs, and a run that spanned a sleep says so on the DONE card; a run that committed lots archives every non-empty lot file of the worktree (the root's and each tracked package's) in the folder, lots/<package path>/ for a package, lot.landed.json beside a lot.json holding other bytes, and empties it; a run that committed none leaves them as they are; every refusal before the run (usage, nothing or several to run, no store, a canceled, gone, unreadable or abandoned hand-over, a refused go-ahead, an invalid gate config, an abandon that came in between) prints on standard error and nothing on standard output, the header line written only once the checks passed; a run that stops ends with one line on standard error after its lines: handover run: <name> stopped (exit <n>): the hand-over reads <its state now>; the lines on stdout say what ran (--rehearse: the rehearsal of <name> failed (exit <n>); nothing committed)",
			'abandon - marks a hand-over that will not run (abandoned.json) and releases its lock; refuses a lot folder (exit 2): rewrite it with write --rehash --out <full name>, end the lot with lot stop',
			'list - every hand-over folder: repository, worktree, branch, lots, age, state',
			'--legend - every term of the card, what it means, whether to look',
		],
		exitCodes: [
			'2  every verb: an option its usage lines do not name, or a value option given last without its value: the usage printed (--json: { error, usage, next: null } where the verb takes --json); nothing read or written',
			'2  run: the target branch moved past the hand-over (merge it first) or has no ref, a process left running in the worktree or a process list not known, a gate config the cli cannot run, a canceled lot, a hand-over that is not a lot of the store (without --not-a-lot), a simulated or damaged lot, --not-a-lot without --by and --reason (or --by/--reason without it), a forbidden word in --by or --reason; nothing committed',
			'2  write: a --target branch with neither a local nor an origin ref, no base branch found without --target, an --out the lot folder refuses; nothing written',
		],
		example: 'dialecte handover write ../handover/lots.json',
	},
	orchestrate: {
		family: 'Workspace',
		summary: 'The read-only orchestrator state of a workspace',
		usage: [
			'dialecte orchestrate status [--workspace <path>] [--json]',
			'dialecte orchestrate person-lines --queue <file> [--json]',
		],
		notes: [
			'status - reads state.json and log.jsonl below the state home for the selected workspace and prints the render of state.json; a missing, stale or unreadable STATE.md and skipped log lines are notes; nothing is written',
			'--workspace - selects a workspace path (relative to the current folder); the current folder is selected by default',
			'--json - the versioned whole status document { schema, workspace, outcome, state, statusLine, damage, notes }, each damage and note with its code; described by orchestrator-status.schema.json (schema 1)',
			'the state home is $XDG_STATE_HOME when it is absolute, else ~/.local/state; it must be outside the workspace',
			"person-lines - reads the person queue file and lists what still waits on the person, per driver: each open line with its command and whether its verb would take it now (ready, would refuse with the reasons, or not checked for a verb that is not judged), each open question as it is; only approve lines are judged, by the verb's own readers, and nothing is run or written; a damaged line is listed as damage, the rest is still listed",
			'--queue - the queue file (relative to the current folder); required, there is no default',
			'person-lines --json - the versioned document { schema, queue, outcome, open, closed, drivers, damaged }, each entry with its readiness (null for a question); described by person-lines.schema.json (schema 1)',
		],
		exitCodes: [
			'1  status: orchestrator state is missing or damaged (state.json, or a damaged or unreadable log)',
			'0  person-lines: the queue file was read with no damage (a line the verb would refuse is a listing, not a failure)',
			'1  person-lines: the queue file is missing or unreadable, its shape line is missing or unknown, or a line is damaged (everything readable is still listed)',
			'2  no verb or an unknown one, unknown arguments or options, --queue missing, the selected workspace is not a directory, or the state home is inside it or cannot be read',
		],
		example: 'dialecte orchestrate status --workspace . --json',
	},
	worktree: {
		family: 'Workspace',
		summary: 'A worktree ready to work in; prune what a merge left',
		usage: [
			'dialecte worktree add <repository> <branch> [--from <ref>] [--json]',
			'dialecte worktree prune [--root <workspace>] [--yes] [--json]',
			'dialecte worktree prune [--root <workspace>] --reclaim [--dry-run] [--older-than <days>]',
		],
		notes: [
			"add - under the workspace's .worktrees/: hooks folder, the links its file: and link: dependencies need to sibling checkouts, node_modules taken from the pool when an entry matches package-lock.json's lock key, else a near entry (at most 5 packages off) completed by npm install --prefer-offline --no-save, else npm ci, a copy-on-write copy only when npm ci fails (the reason on the card), read against package-lock.json (the npm ci to run when it differs), hygiene baseline",
			"prune - merged worktrees and branches, committed hand-overs, rehearsal clones: the commands with their cd; a worktree whose folder is gone is kept while its HEAD reflog holds work nothing else does (git worktree prune would delete that reflog), and git worktree prune waits while one is kept; a store lot's items (its worktree, its review throwaways <lot worktree>-round-<n> and -verify, its branch and theirs) are never removed here and no landing is read: an open lot's are kept, reason lot <name> <state>, a damaged lot's are held, reason its keep or lot <name> damaged, a lot whose identity.json does not read included: found by its worktree's root .dialecte/lot link and by the registry entry naming its folder (a lot folder gone or moved aside holds nothing); the root link names the lot holding a worktree too, held first, a link alone counting only when its lot holds; a committed or canceled lot kept on purpose holds them as an open lot does, reason kept by decision: <why> (by <who>, <date>); any other committed or canceled lot's are listed lot <name> <state>: its own item, removed by dialecte lot prune <name>; a worktree whose branch's work is not in the base is kept (not landed: its work is not in <base>); a worktree or a branch whose removal would lose a commit is kept with its commits (<n> commit(s) its removal would lose: <commits>; a surviving branch, branch reflog, tag, landed tip or remote-tracking ref holds a commit, or the same change at the same place (a commit with the same diff, its hunk line numbers included); deleting a branch takes its reflog); a worktree a process works in is kept (a process works in it: pid <pid>; processes not known: kept with why); ignored entries are read as lot close reads them: rebuilt folders, .dialecte/ views and copies of the main checkout's files go, anything else keeps the worktree (ignored files git worktree remove would delete: <paths>); a rehearsal clone is decided as lot close --feature decides it: kept while it is a link, it cannot be read (it could not be read (<why>)), its lot (the lot folder its marker names, present in the store, or the lot a committed or abandoned entry of its hand-over names by worktree and branch; owner not single: <lots> when two) is kept on purpose or damaged (its kept text), its run is alive or its pid runs with a start time that cannot be compared (its rehearsal still runs: pid <pid>), its marker cannot tell (no rehearsal marker, or why), the processes are not known, a process works in it (a process works in it: pid <pid>), or a link reaches it; a pid running with another start time is dead; a lot folder gone or moved aside releases its clones; a committed hand-over folder, a scratch folder or a rehearsal hook folder a process works in is kept (a process works in it: pid <pid>; processes not known: kept with why), the processes asked last; --json prints the plan, a worktree on a branch naming branch (kept or not), a clone let go naming owner (the folder of the lot that owned it at the plan, whose keep --yes reads again); --yes runs them after a confirmation on a terminal, and decides every item again first - worktree, branch, hand-over folder, rehearsal clone, scratch and hook folder, pool left-over - by the same rules, on a plan taken again right after the confirmation (processes, links, lots, hand-overs and markers read then, once, before the first move: a change between two moves of one run is not seen, and pool left-overs and clones, read right before their own move until now, are read earlier): an item goes only when that plan removes it with the same command, else, nothing moved, ✗ <name> kept: <why>, ✗ <name>: gone since the plan (its folder or refs/heads/<branch> missing), ✗ <name> kept: not offered now, ✗ <name> kept: removed another way now: <command>, ✗ <branch> kept: its worktree stays (its worktree did not go), ✗ <worktree> kept: git worktree prune would now also unregister <worktrees>, or ✗ <name>: not decided again: <reason> (the hand-overs or the plan could not be read again); an item only that plan offers is never removed nor printed; committed hand-over folders, finished rehearsal clones, scratch folders and pool left-overs (.worktrees/_pool-<repository>-<n> with no pool.json: a park that never finished, unwritten for a while, no process in it) go to the trash like the other items (the workspace's .worktrees/_trash for a clone or a folder in its own .worktrees/_scratch, else the scratch root's dialecte-trash): the plan shows the move (mkdir -p <trash> && mv <folder> <trash>/), --yes makes it; a move that cannot be made is a ✗ line, nothing deleted; the pool entries (with their pool.json) and the trash (.worktrees/_trash/) are counted, never touched",
			"prune --reclaim - every worktree idle for --older-than days (default 2: no write to its index, HEAD or reflog since), not the main checkout, not locked, held by no lot (an open, failed, damaged or kept on purpose lot naming it, or the lot its root .dialecte/lot link names, a lot whose identity does not read included; a lot's review throwaways are reclaimed like any idle worktree), named by no open hand-over, worked in by no process (a process list that cannot be read, the lister failing or throwing, keeps the worktree: the processes are not known), reached by no link: its node_modules parked in the pool when its lock key is the main checkout's and it installs that lock, else sent to .worktrees/_trash/, its code never touched, a -round-<n> review throwaway's too; a node_modules that is a link is never moved; every rule checked again just before each move; one line per worktree, the total (worktrees, files, size) last; --dry-run moves nothing; exit 1 when a worktree is kept because the processes are not known, at the plan (--dry-run too) or before its move; --dry-run or --older-than without --reclaim, or an --older-than that is no positive whole number, exit 2",
		],
		exitCodes: [
			'0  add: the worktree exists, whatever the links and the lockfile say',
			'1  add: a new branch without --from, and the base branch refused (a dialecte.baseBranch set to a branch that exists nowhere, local or on origin, or no base branch found); no worktree made',
			'0  prune: a plan, --json, a --reclaim run or --dry-run with no worktree kept because the processes are not known, every item moved, nothing to remove, or the confirmation declined',
			'1  prune --yes: an item not moved (kept, gone since the plan, not decided again, or its command or move failed)',
			'1  prune --reclaim: a worktree kept because the processes are not known (the lister failed or threw), at the plan (--dry-run too) or before its move; nothing of it moved',
			'2  prune: --yes without a terminal, --dry-run or --older-than without --reclaim, or an --older-than that is not a positive whole number',
		],
		example: 'dialecte worktree add cli feat/my-change',
	},
	doctor: {
		family: 'Workspace',
		summary: 'Installed versions, core API generation, skills in sync, local checkouts',
		usage: [
			'dialecte doctor [--json]',
			'dialecte doctor --brief',
			'dialecte doctor --host [--vendor <name>]',
		],
		notes: [
			'what to fix before trusting what you read',
			'--brief - the session-start form, nothing when in sync, one line per problem',
			"--host - runs every read of the repository's host once, for real, through the cli's own code (the newest merged change request, its checks, its queued state and the queue its base offers, a reference change request's line comments, the stack extension), then the tool versions against the recorded ones and git against its floor; only those lines; network by name; --vendor <name> probes that vendor whatever the origin",
		],
		exitCodes: [
			'1  a warning',
			'0  --brief, always',
			'1  --host: an error (a read refused, a changed answer, git below its floor, no vendor); a warning (nothing to probe, a part not installed, an older tool) never fails',
			'2  --host: usage (--vendor given without a vendor name)',
		],
		example: 'dialecte doctor --brief',
	},
	models: {
		family: 'Workspace',
		summary:
			"Which model each tier (fast, standard, strong, frontier) means for the project's vendor",
		usage: [`dialecte models [--vendor <${VENDOR_IDS.join('|')}>] [--json]`],
		notes: [],
		exitCodes: ['1  an unknown vendor', '2  no vendor known'],
		example: 'dialecte models --vendor openai',
	},
	skills: {
		family: 'Workspace',
		summary: 'Agent skills shipped in skills/<name>/: sync | generate | check | changed',
		usage: [
			'dialecte skills sync [--agent claude,copilot,agents] [--copy] [--from <workspace>] [--contributing | --no-contributing] [--vendor <id>] [--no-session-check] [--agents-file | --no-agents-file]',
			'dialecte skills generate [zero-config flags]',
			'dialecte skills check [--workspace <dir>] [zero-config flags]',
			'dialecte skills changed [--base <ref>]',
		],
		notes: [
			'sync - install the consumer skills of your dependencies (or of local checkouts) for your agents; --contributing adds the contributor skills, remembered until --no-contributing; remembers the model vendor; with the contributor skills, a doctor --brief session-start check in AGENTS.md and the station agents (--no-session-check leaves the check out); a missing AGENTS.md is created only on a yes or with --agents-file, the section is never removed, and --no-agents-file leaves AGENTS.md alone',
			'generate - rewrite the generated blocks (verb map, method index, hook files) from the source',
			'check - fail on a cited API / path / npm script / cli invocation that does not exist, or a stale block',
			'changed - per skill, hand-written change (evals due) or generated blocks only',
		],
		exitCodes: [],
		example: 'dialecte skills sync --agent claude',
	},
	corpus: {
		family: 'Workspace',
		summary: 'The open-licence corpora fetched into a cache, and the licensed ones of config.yml',
		usage: [
			'dialecte corpus fetch [<id>...] [--json]',
			'dialecte corpus list [--json]',
			'dialecte corpus check [--json]',
			'dialecte corpus add <name> --xsd <path> [--instances <folder>]',
		],
		notes: [
			'fetch - the sources of the shipped manifest (every one, or the ids named): each refused without its licence, terms and a known verdict, with an id that names an entry of the cache itself, or with a download not pinned by a sha256; each download (no redirect followed, at most 512 MiB, aborted after 120 s without data) checked against its pin (a kept one in _downloads/ first, so a run without network rebuilds), its archive members kept and stripped (at most 1 GiB inflated), a member outside its folder refusing the source, then exclude, marker, substitute and wrappers; written to <cache>/<id>/ and named in manifest.lock.json once in place; a refused source changes nothing of what it had; one fetch writes a cache at a time (fetch.lock: another running fetch refuses the run); the cache: $DIALECTE_CORPORA_DIR, else corpora/ in the cli cache folder ($XDG_CACHE_HOME/dialecte, else ~/.cache/dialecte); never committed',
			'list - every open source (fetched; stale: from another manifest entry, without a lock entry the cli reads, or a locked file gone; or missing) and every licensed entry of config.yml corpora: (present or missing), with its verdict, entry schemas, instances (a folder and its globs) and instance count; exit 0 whatever is missing; --json (version 1) is the reader for a validation tier',
			'check - a fetched source whose files no longer match its fetch (edited, missing, added) or its manifest entry, and a licensed entry whose files are missing, one line each',
			'add - writes corpora.<name> of the personal config.yml with absolute paths, its comments kept; refused for a name holding a dot or a path that does not exist',
		],
		exitCodes: [
			'0  list: whatever is missing',
			'1  fetch: a source refused; check: a problem named',
			'2  fetch: an unknown source id; add: no --xsd, a name holding a dot, a path that does not exist; a refused config.yml',
		],
		example: 'dialecte corpus list --json',
	},
	bench: {
		family: 'Maintain',
		summary:
			'Measure the type-instantiation cost of the change against its base (tsc --extendedDiagnostics); --check to gate it',
		usage: ['dialecte bench [--check] [--base <ref>] [zero-config flags]'],
		notes: [
			'the head (the working tree) against the base it goes onto, measured fresh: --base <ref> (its merge-base with HEAD), else DIALECTE_CHANGE_BASE (the base CI and contrib hand: a revision read as its commit), else the order rules shares (the lot base of the store lot read from git, else the merge-base with the base branch, HEAD itself on the base branch, else the last release tag <name>@v<version>); nothing is stored, no baseline is written',
			"the base is exported at its commit into a scratch folder (no worktree), its file: siblings linked, its node_modules the head's when they install its lock, else npm ci; both trees are measured with the head's compiler and the head's probe generator, one run per scenario, and the base removed after",
			'tsgo (TypeScript 7+) runs with one checker (--checkers 1), so a file set always gives the same count',
			'each scenario within 5% of its base, a gain, over, new or gone; a row over is explained by a line the change adds to its changelog fragment (- Type cost: <why>) or no-entry note (Type cost: <why>), else --check fails',
			'no base outside CI and outside a lot: the head alone, nothing compared; dialecte bench --base <name>@v<x.y.z> reports the cost since a release',
		],
		exitCodes: [
			'1  --check: a scenario over 5% of its base that no type-cost line of the change explains',
			'2  refused: a base that cannot be read or is no commit, a lot with no base, no base in CI with --check, a head whose node_modules does not install its lock, a head with no version, a base tree that cannot be made or measured, method discovery failing at the head with --check',
		],
		example: 'dialecte bench --check',
	},
	coverage: {
		family: 'Maintain',
		summary:
			'Generate type-coverage probes (surface, valid calls, deep, full method surface with extensions)',
		usage: ['dialecte coverage [zero-config flags] [--format-config <path> | --no-format]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte coverage',
	},
	narrowing: {
		family: 'Maintain',
		summary: 'Gate: assert schema-derived type narrowing still holds (IntelliSense safety net)',
		usage: ['dialecte narrowing [zero-config flags]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte narrowing',
	},
	audit: {
		family: 'Maintain',
		summary: 'Render the public type surface and flag readability issues (C1-C6)',
		usage: ['dialecte audit [zero-config flags] [--format-config <path> | --no-format]'],
		notes: ['writes benchmarks/types/readability-audit.md'],
		exitCodes: [],
		example: 'dialecte audit',
	},
	text: {
		family: 'Maintain',
		summary: 'The human part of a host text, before it is posted',
		usage: ['dialecte text check <file> [--kind change-request|issue|comment|commit]'],
		notes: [
			'the lines before <details: headings What changes, Why, How to check it (then Watch out) for change-request and issue, none for comment and commit; word cap 150 | 200 | 80 | 100, headings and code blocks not counted; a commit subject of 72 at most',
		],
		exitCodes: [],
		example: 'dialecte text check change-request.md',
	},
	// the renamed commands: one key per command of the renamed forms, derived from that table
	...renamedEntriesOf(),
}
