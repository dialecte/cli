/**
 * `dialecte lot answer <id> <question> "<answer>" [--by <who>] [--json]` (33S section 4, Answers): records the answer
 * once, then prints the wait line as `next` and the lot's status after it (nested as `status` under `--json`). A refusal exits 2; an
 * `onAnswered` hook that throws exits 1, the answer kept.
 */
import { askAnswerHook } from '../lib/knowledge/ask/ask-answer-hook.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { storedLotByRefusal } from '../lib/review-rounds/option-checks.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { registerAnswerHook } from '../lib/store/answer-hooks.ts'
import { recordAnswer } from '../lib/store/answers.ts'
import { lotFailureExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import { waitNextOf } from '../lib/store/lot-next.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import { LOT_JSON_SCHEMA, STORE_REFUSAL } from '../lib/store/store.constants.ts'
import {
	ANSWER_FLAGS,
	ANSWER_LINE,
	ANSWER_VALUE_OPTIONS,
	ANSWER_WORDS,
} from './lot-answer.constants.ts'
import { lotStatusLines, lotStatusOf } from './lot-status.ts'

import type { LotAnswerJson } from '../factory/json-schema/generated/lot-answer.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RecordedAnswer } from '../lib/store/answers.types.ts'
import type { LotAnswerParams } from './lot-answer.types.ts'

// an ask's question answered here records the person's fact (U10): a question without `ask` is left alone
registerAnswerHook({ hook: askAnswerHook })

/**
 * Answers a question of the lot `<id>` names (an index unique across every store), as text or `--json`: exit 0
 * with the status after the answer, 2 for a usage error or a refusal, 1 when a hook threw after the answer was
 * recorded (JSON under `--json`: `{ schema, error, usage, next: null }` for a usage error, `{ schema, error,
 * next: null }` for a refusal or a failure; a success prints the nested `{ schema, recorded, next, also, status }`).
 * The text form prints its lines through the print boundary (a refusal's one-line message escaped whole); JSON
 * carries the text as stored.
 */
export function lotAnswer(params: LotAnswerParams): CommandResult {
	const read = readArguments({
		argv: params.argv,
		valueOptions: ANSWER_VALUE_OPTIONS,
		flags: ANSWER_FLAGS,
	})
	if (typeof read === 'string')
		return lotUsageExit({ reason: read, json: params.argv.includes(JSON_FLAG) })
	const json = read.flags.has('json')
	if (read.words.length !== ANSWER_WORDS)
		return lotUsageExit({
			reason: `lot answer takes <id> <question> "<answer>", not ${read.words.length} words`,
			json,
		})
	const [id, question, answer] = read.words
	const required = requiredLotOf({ argument: id, cwd: params.cwd, mode: 'write' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const by = read.values.get('by')
	const wordRefusal = storedLotByRefusal({ lotFolder, verb: 'answer', by })
	if (wordRefusal) return lotRefusalExit({ lines: [wordRefusal], json })
	let recorded: RecordedAnswer
	try {
		recorded = recordAnswer({
			lotFolder,
			question,
			answer,
			by,
			now: params.now ?? new Date(),
		})
	} catch (error) {
		// one line of the store's own words around the agent's options, answers and by: the boundary escapes it
		// whole, a line feed in them prints as \u{a}; JSON keeps them as stored
		const lines = [(error as Error).message]
		return (error as Error).name === STORE_REFUSAL
			? lotRefusalExit({ lines, json })
			: lotFailureExit({ lines, json })
	}
	const status = lotStatusOf({ lotFolder })
	if (!status) return lotRefusalExit({ lines: [noLotRefusal(id)], json })
	const next = waitNextOf({ name: status.lot, simulated: status.simulated })
	const output: LotAnswerJson = {
		schema: LOT_JSON_SCHEMA,
		recorded: recorded.recorded,
		next,
		also: [],
		status,
	}
	if (json) return { exitCode: 0, output: jsonOf(output, 2) }
	const line = ANSWER_LINE.replace('{question}', recorded.answer.question).replace(
		'{recorded}',
		recorded.recorded,
	)
	return { exitCode: 0, output: textOf([line, ...lotStatusLines({ ...status, next, also: [] })]) }
}
