import runRecordSchema from '../records/kinds/judgement-run-1.schema.json' with { type: 'json' }
import answerSchema from './judgement-answer.schema.json' with { type: 'json' }

import type { ModelTierName } from '../../lib/models/model-tiers.types.ts'
import type { RunSide } from './judgement.types.ts'

/** The keys a kind's front matter holds: each is required and no other is read. */
export const JUDGEMENT_KIND_KEYS = ['name', 'description', 'tier', 'side', 'access'] as const

/** The sides a kind can count for; the type makes it name every side and no other. */
export const RUN_SIDES: Readonly<Record<RunSide, true>> = { orchestration: true, lot: true }

/** The tiers a kind can ask for; the type makes it name every tier and no other. */
export const JUDGEMENT_TIERS: Readonly<Record<ModelTierName, true>> = {
	fast: true,
	standard: true,
	strong: true,
	frontier: true,
}

/** A block of a message opens with this: three backticks or more, then its language. */
export const FENCE_OPENING_PATTERN = /^\s*(`{3,})\s*([^\s`]*)/u

/** The line that may close a block: backticks alone. */
export const FENCE_CLOSING_PATTERN = /^\s*(`{3,})\s*$/u

/** The language of the blocks an answer is read from. */
export const ANSWER_LANGUAGE = 'json'

/** A claim's place: a path, a colon, then a line or a range of lines `from-to`. */
export const PLACE_PATTERN = /^([\s\S]+):(\d+)(?:-(\d+))?$/u

/** How many characters of the agent's last message a judgement keeps. */
export const JUDGEMENT_TEXT_LIMIT = 100_000

/** The faults of an answer that no schema can name. */
export const ANSWER_FAULTS = {
	cut: 'the answer is too long and its start was lost: give a shorter one, with shorter claims and notes',
	noJson: 'the answer holds no JSON that can be read: end with one fenced json block',
} as const

/** The kinds of request a judgement can be allowed; of these, the two that look at files. */
export const ALLOWED_KINDS: readonly string[] = ['think', 'read', 'search']
export const LOOK_KINDS: readonly string[] = ['read', 'search']

/** The key of a raw input that makes a request a command, whatever kind it states. */
export const COMMAND_KEY = 'command'

/**
 * The starts of a text that lead outside without being an absolute path: a home folder, a file address, and a
 * brace alternative that is one of those or starts at a root.
 */
export const LEADING_OUTSIDE_PATTERN = /^~|^file:|[{,][\\/~]/iu

/** What splits a text into the steps of a path: both slashes, and the marks of brace alternatives. */
export const STEP_SEPARATOR_PATTERN = /[\\/{},]/u

/** The only access a kind can ask for. */
export const JUDGEMENT_ACCESS = 'read'

/** A kind file: its front matter between two `---` lines, then the prompt. */
export const KIND_FILE_PATTERN = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/u

/** A word in braces in a kind's prompt. */
export const PLACEHOLDER_PATTERN = /\{([a-z]+)\}/gu

/** The placeholders the runner fills. */
export const PLACEHOLDER_NAMES = ['name', 'hash', 'repository', 'text'] as const

/** The placeholder a prompt cannot do without: the judged file goes there. */
export const TEXT_PLACEHOLDER = 'text'

const { enum: CLAIM_RESULTS } = answerSchema.properties.claims.items.properties.result
const QUOTED_RESULTS = CLAIM_RESULTS.map((result) => `"${result}"`)

/** The form every answer takes, appended to each prompt. */
export const ANSWER_FORM = `Answer with one JSON object in a fenced \`json\` block, as the last block of your last message:

\`\`\`json
{
	"claims": [
		{ "line": 1, "claim": "...", "result": "holds", "at": "path:line", "note": "..." }
	]
}
\`\`\`

- "claims": at least one; no other key anywhere;
- "line": the line of the judged file that makes the claim, from 1;
- "claim": what that line says;
- "result": ${QUOTED_RESULTS.slice(0, -1).join(', ')} or ${QUOTED_RESULTS.at(-1)};
- "at": the place you read, as path:line or path:from-to in the repository; leave it out when there is none;
- "note": what the code says; for "not-found" and "absent", where you looked.`

/** The kind of the record of one judgement run, and who writes it: the cli itself, no agent. */
export const RUN_RECORD_KIND = 'judgement-run'
export const RUN_RECORD_AUTHOR = { actor: 'role:runner', via: null } as const

/** The form of a model name a record holds, read from the kind's schema, and the word for any other. */
export const MODEL_NAME_PATTERN = new RegExp(runRecordSchema.$defs.model.pattern, 'u')
export const WITHHELD_MODEL = 'withheld'

/** What the text checks of a run's record answer: its kind is local, so no text of it is meant to be asked. */
export const RUN_RECORD_TEXT_LABEL = 'a text of a run record'

/** The one reason of a writer that threw. */
export const STORE_FAILED_REASON = 'the record store failed'
