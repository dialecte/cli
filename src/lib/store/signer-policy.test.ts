/**
 * The signer policy table (SGN-1 D1): every verb form of the command map usage that takes `--by` has one row of
 * `SIGNER_POLICY`, and the one validator reads it, a placeholder signer refused on every form.
 */
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../command-map/command-map.constants.ts'
import {
	SIGNER_FORM_READS,
	SIGNER_PATH_OPERANDS,
	SIGNER_POLICY,
} from './signer-policy.constants.ts'
import { signerFormOf } from './signer-policy.ts'
import { signerRefusalOf } from './signer-rules.ts'

import { describe, expect, it } from 'vitest'

import type { SignerForm, SignerPolicy } from './signer-policy.types.ts'

const PLACEHOLDER = '<your name>'

/** Per command and verb of the usage lines that take `--by`: the forms the verb's flag shapes make, with their policy. */
const FORMS_OF_USAGE: Record<string, Partial<Record<SignerForm, SignerPolicy>>> = {
	'ask answer': { 'ask.answer': 'person' },
	'handover run': { 'not-a-lot': 'person-or-orchestrator' },
	'lot start': {
		'start.overlap': 'person-or-orchestrator',
		'start.effort-below': 'person-or-orchestrator',
		'start.keep': 'any',
	},
	'lot risk': {
		'risk.raise': 'person',
		'risk.below': 'person-or-orchestrator',
		'risk.at-or-above': 'any',
	},
	'lot answer': { 'answer.person': 'person', 'answer.caller': 'any' },
	'lot stop': { stop: 'any' },
	'lot scope': { 'scope.add': 'person-or-orchestrator', 'scope.drop': 'any' },
	'lot keep': { keep: 'any' },
	'lot unkeep': { unkeep: 'person-or-orchestrator' },
	'lot station': { 'station.skip': 'person' },
	'lot accept': { accept: 'person' },
	'lot gone': { gone: 'person' },
	// the cast: the table's key type is the policy's own, which the form joins
	'lot voided': { ['voided' as SignerForm]: 'person' },
	'lot snapshot': { 'beyond-cap': 'person' },
	'lot choice': { choice: 'any' },
	'lot verify': { verify: 'person-orchestrator-or-independent' },
	'lot brief': { brief: 'any', 'brief.move': 'person-or-orchestrator' },
	'lot approve': { approve: 'person-or-orchestrator' },
	'lot design': {
		'design.approve': 'person-or-orchestrator',
		'design.waive': 'person-or-orchestrator',
	},
	'lot decide': { 'decide.fixed': 'person-or-orchestrator' },
	'plan mark': { 'plan.mark': 'person-or-orchestrator' },
	// the cast: the form joins the policy's own type
	'lot settings': { ['settings.repin' as SignerForm]: 'person' },
}

/** Every usage line of the command map that names `--by`. */
const BY_USAGE_LINES: string[] = Object.values(COMMAND_MAP).flatMap(function usageLinesOf(entry) {
	return 'usage' in entry ? entry.usage.filter((line) => line.includes('--by')) : []
})

/** The command and verb a usage line starts with (`lot scope`). */
function verbKeyOf(line: string): string {
	return line.split(' ').slice(1, 3).join(' ')
}

/** The policy each usage-named form is decided to have, over every verb. */
const DECIDED: Partial<Record<string, SignerPolicy>> = Object.assign(
	{},
	...Object.values(FORMS_OF_USAGE),
)

/** One row per usage line (its forms), and one for the whole table (decide.fixed: its --by joins the usage in step 7). */
const ROWS: { title: string; known: boolean; forms: string[] }[] = [
	...BY_USAGE_LINES.map((line) => ({
		title: line,
		known: verbKeyOf(line) in FORMS_OF_USAGE,
		forms: Object.keys(FORMS_OF_USAGE[verbKeyOf(line)] ?? {}),
	})),
	{ title: 'every form the table holds', known: true, forms: Object.keys(SIGNER_POLICY) },
]

describe('the signer policy table', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)(
		'$title -> a mapped verb, a row per form, the policy as decided, a placeholder signer refused by name',
		({ title, known, forms }) => {
			const root = createScratchRepository()

			expect({
				title,
				known,
				rows: forms.map((form) => ({
					form,
					policy: SIGNER_POLICY[form as SignerForm],
					refusal: signerRefusalOf({
						form: form as SignerForm,
						by: PLACEHOLDER,
						cwd: root,
						root,
					}),
				})),
			}).toEqual({
				title,
				known: true,
				rows: forms.map((form) => ({
					form,
					policy: DECIDED[form],
					refusal: expect.stringContaining(PLACEHOLDER),
				})),
			})
		},
	)
})

describe('the void form', () => {
	it('lot voided -> a person signs it, a form of its own, its --lot a lot path', () => {
		const policies: Partial<Record<string, SignerPolicy>> = SIGNER_POLICY
		const reads: Partial<Record<string, unknown>> = SIGNER_FORM_READS

		expect({
			policy: policies.voided,
			reads: reads['lot voided'],
			form: signerFormOf({ command: 'lot', argv: ['voided', 'a.test.ts::a', 'why'] }),
			operands: SIGNER_PATH_OPERANDS['lot voided'],
		}).toEqual({
			policy: 'person',
			reads: [{ form: 'voided' }],
			form: 'voided',
			operands: { options: { lot: 'lot' } },
		})
	})
})

describe('the re-pin form', () => {
	it('lot settings --repin -> a person signs it, a form of its own read from the flag, its lot a path', () => {
		const policies: Partial<Record<string, SignerPolicy>> = SIGNER_POLICY
		const reads: Partial<Record<string, unknown>> = SIGNER_FORM_READS

		expect({
			policy: policies['settings.repin'],
			reads: reads['lot settings'],
			form: signerFormOf({ command: 'lot', argv: ['settings', 'a-lot', '--repin'] }),
			read: signerFormOf({ command: 'lot', argv: ['settings', 'a-lot'] }),
			operands: SIGNER_PATH_OPERANDS['lot settings'],
		}).toEqual({
			policy: 'person',
			reads: [{ flag: '--repin', form: 'settings.repin' }],
			form: 'settings.repin',
			read: undefined,
			operands: { positional: 'lot' },
		})
	})
})
