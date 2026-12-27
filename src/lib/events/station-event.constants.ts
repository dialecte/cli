import { AGAIN_VERDICTS } from '../store/next-station.constants.ts'

import type { StationWordRow } from './station-event.types.ts'

/** A station's name: a lowercase letter, then lowercase letters, digits and dashes. */
export const STATION_NAME_PATTERN = /^[a-z][a-z0-9-]*$/

/** The most characters a station's name holds. */
export const STATION_NAME_LIMIT = 60

/** The most characters a free word (`vendor`, `model`, `tier`, `effort`, `session`) holds. */
export const STATION_WORD_LIMIT = 80

/** The highest `step`, `round` or `attempt`; the lowest is 1. */
export const STATION_COUNT_MAX = 999

/** The most skills one event names, seen and asked together. */
export const STATION_SKILL_LIMIT = 50

/** The fields holding one line of free text, of any length. */
export const STATION_TEXT_FIELDS: readonly string[] = ['agent']

/** The fields holding a free word of at most `STATION_WORD_LIMIT` characters. */
export const STATION_WORD_FIELDS: readonly string[] = [
	'vendor',
	'model',
	'tier',
	'effort',
	'session',
]

/** The fields holding an integer 1-999. */
export const STATION_COUNT_FIELDS = ['step', 'round', 'attempt'] as const

/** The cost fields: only an end carries them. */
export const STATION_COST_FIELDS: readonly string[] = [
	'tokens',
	'money',
	'duration',
	'exit',
	'verdict',
	'suites',
]

/** The fields only a start carries. */
export const STATION_START_FIELDS: readonly string[] = ['executor', 'reopen']

/** Who runs a station (33 D20); `host` when not said. */
export const STATION_EXECUTORS: readonly string[] = ['host', 'command']

/** The executor of a start that names none. */
export const DEFAULT_EXECUTOR = 'host'

/** The fixed vocabulary of `verdict`. */
export const STATION_VERDICTS = [
	'approve',
	'back',
	'fix-then-repass',
	'fixed',
	'disagreed',
	'answered',
	'failed',
	'limit',
] as const

/**
 * The one table of the stations placed in a walk: each row holds the words a new end of the station may carry (its
 * own words, then the again words `failed`, `limit`: run the station again, which every row holds) and whether the
 * station judges (its end decides where the walk goes and has no default: it needs a word). A name with no row takes
 * any vocabulary word.
 */
export const STATION_WORDS: Readonly<Record<string, StationWordRow>> = {
	'test-writer': { words: ['approve', 'fixed', 'answered', ...AGAIN_VERDICTS], judges: false },
	implementer: {
		words: ['approve', 'fixed', 'answered', 'back', ...AGAIN_VERDICTS],
		judges: false,
	},
	'implementer-strong': {
		words: ['approve', 'fixed', 'answered', 'back', ...AGAIN_VERDICTS],
		judges: false,
	},
	'test-reviewer': { words: ['approve', 'back', ...AGAIN_VERDICTS], judges: true },
	reviewer: { words: ['approve', 'fix-then-repass', ...AGAIN_VERDICTS], judges: true },
	'independent-reviewer': {
		words: ['approve', 'fix-then-repass', ...AGAIN_VERDICTS],
		judges: true,
	},
	fixer: { words: ['fixed', 'disagreed', ...AGAIN_VERDICTS], judges: false },
	adjudicator: { words: ['answered', ...AGAIN_VERDICTS], judges: false },
}

/** Joins the words of a row in a line. */
export const WORDS_SEPARATOR = '|'

/** A skill the agent read. */
export const SKILL_SEEN = 'seen'

/** A skill the brief asked for. */
export const SKILL_ASKED = 'asked'

/** How a skill was met: seen by the agent, or asked by the brief. */
export const SKILL_HOWS: readonly string[] = [SKILL_SEEN, SKILL_ASKED]

/** The parts of `tokens`, by the flag that gives each. */
export const TOKEN_FLAG_PARTS: Readonly<Record<string, string>> = {
	'tokens-in': 'input',
	'tokens-out': 'output',
	'tokens-cache-read': 'cacheRead',
	'tokens-cache-write': 'cacheWrite',
	'tokens-total': 'total',
}

/** The keys a `--from` skill entry may hold (`hash` is recomputed by the cli). */
export const FROM_SKILL_KEYS: readonly string[] = ['name', 'how', 'hash']

/** The keys of `money`. */
export const MONEY_KEYS: readonly string[] = ['amount', 'currency']

/** The keys a `--from` file may hold: the phase and the station event's host-given fields. */
export const FROM_KEYS: readonly string[] = [
	'phase',
	'run',
	'hostEvent',
	'station',
	...STATION_COUNT_FIELDS,
	...STATION_TEXT_FIELDS,
	...STATION_WORD_FIELDS,
	...STATION_START_FIELDS,
	'skills',
	...STATION_COST_FIELDS,
]

/** The field the cli writes on a start the walk's order accepted (NXT-1 D2): never read from a request. */
export const ORDERED_FIELD = 'ordered'

/** The field the runner writes in process on its station events: never read from a request, a words end or a `--from` file. */
export const RUNNER_FIELD = 'runner'

/** The field the cli writes on a station event whose check could not be made, holding why: never read from a request. */
export const UNCHECKED_FIELD = 'unchecked'

/** The flags of `lot station`, without the dashes. */
export const STATION_FLAGS: readonly string[] = ['json']

/** The value options of `lot station` read by `readArguments` (`--money` takes two words and is read apart). */
export const STATION_VALUE_OPTIONS: readonly string[] = [
	'from',
	'handoff',
	'run',
	'event',
	...STATION_COUNT_FIELDS,
	...STATION_TEXT_FIELDS,
	...STATION_WORD_FIELDS,
	...STATION_START_FIELDS,
	...Object.keys(TOKEN_FLAG_PARTS),
	'duration',
	'exit',
	'verdict',
]

/** The options of `lot station` that may be given several times. */
export const STATION_REPEATABLE_OPTIONS: readonly string[] = ['skill', 'skill-asked', 'suite']

/** The option that takes two words: `--money <amount> <currency>`. */
export const MONEY_OPTION = '--money'

/** The words `--money` takes after it: the amount, then the currency. */
export const MONEY_ARITY = 2

/** What starts an option: a currency beginning with it is a forgotten currency, not one. */
export const OPTION_PREFIX = '--'

/** A currency: one word, without white space. */
export const ONE_WORD_PATTERN = /^\S+$/

/** A decimal number as a flag gives it: digits, an optional fraction, an optional leading minus. */
export const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/

/** A suite as `--suite` gives it: `<name>=<runs>`. */
export const SUITE_SEPARATOR = '='

/** The usage faults of `lot station` (the words themselves are wrong); `{verb}` the verb of the command. */
export const STATION_USAGE_FAULTS = {
	noLotId: '{verb} takes a lot id: none given',
	moneyNeedsValues: '{option} needs <amount> <currency>',
	moneyValueIsOption: '{option} needs <amount> <currency>: {word} is an option',
	noPhase: '{verb} needs start <station>, end <station> or --from <file.json>',
	notPhase: '{verb}: {phase} is neither start nor end',
	noStation: '{verb} {phase} needs a station',
	oneStation: '{verb} takes one station, not also {extra}',
	fromAlone: '{verb} --from <file.json> takes no other word or option but --json',
} as const

/**
 * The faults of a station event's fields and of its `--from` file; `wordOutsideRow`, `judgingNoWord` and `failedRunWord`
 * are the faults of the station word table, `{again}` the words that run a station again.
 */
export const STATION_FAULTS = {
	fromUnreadable: '{verb}: cannot read {file}: {message}',
	fromNotJson: '{verb}: {file} is no JSON: {message}',
	fromNotObject: '{verb}: {file} holds no JSON object',
	unknownKey: 'unknown key {key}',
	orderedGiven: 'ordered is set by the walk, not by a request',
	runnerGiven: 'runner is written by the runner, not by a request',
	uncheckedGiven: 'unchecked is written by the station checks, not by a request',
	phase: 'phase {phase}: start or end',
	count: '{name} {value}: an integer 1-{max}',
	executor: 'executor {value}: {executors}',
	endField: "{name}: an end field, not a start's",
	startField: "{name}: a start field, not an end's",
	endRun: '{name}: an end names its run: --run <run>',
	wordOutsideRow:
		'verdict {verdict}: not a {station} word; {station} ends with {words}, or {again} to run it again',
	judgingNoWord:
		'verdict: an end of {station} gives --verdict {words}, or {again} to run it again (or --exit <n> alone for a run that failed)',
	failedRunWord:
		'verdict {verdict} with exit {exit}: a run that failed carries no verdict; give --exit {exit} alone, or --verdict <word> with exit 0',
	reportOwnerName: "station {station}: a name the report gives steps ({labels}), not a station's",
	stationName:
		'station {station}: a lowercase letter, then lowercase letters, digits and dashes, at most {limit}',
	notText: '{what} {value}: a text',
	escapedCharacter: '{what} {value}: holds a control, line break or direction character',
	tooLong: '{what} of {length} characters: at most {limit}',
	skillsShape: 'skills {skills}: a list of { name, how }',
	suiteShape: 'suite {word}: <name>=<runs>',
	skillsLimit: '{count} skills: at most {limit}',
	skillShape: 'skill {skill}: { name, how }',
	skillUnknownKey: 'skill: unknown key {key}',
	skillEmptyName: 'skill: an empty name',
	skillHow: 'skill how {how}: {hows}',
	duration: 'duration {value}: a non-negative number of seconds',
	exit: 'exit {value}: an integer',
	verdict: 'verdict {verdict}: one of {verdicts}',
	tokensShape: 'tokens {tokens}: an object of token counts',
	tokensUnknownPart: 'tokens: unknown part {part}',
	tokensPart: 'tokens {part} {value}: a non-negative integer',
	moneyShape: 'money {money}: { amount, currency }',
	moneyUnknownKey: 'money: unknown key {key}',
	moneyAmount: 'money amount {amount}: a non-negative number',
	currency: 'currency {currency}: one word',
	suitesShape: 'suites {suites}: { "<name>": <runs> }',
	suiteEmptyName: 'suite: an empty name',
	suiteRuns: 'suite {name} runs {runs}: a non-negative integer',
} as const
