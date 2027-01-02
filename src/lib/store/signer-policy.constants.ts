import type { SignerFormRead, SignerPathOperands, SignerPolicy } from './signer-policy.types.ts'

/**
 * Who may sign each verb form that takes `--by` (SGN-1 D1): a person alone, a person or the orchestrator, a person, the
 * orchestrator or the independent reviewer, or any signer. Keyed by form id: one row per form, read by one validator.
 */
export const SIGNER_POLICY = {
	'ask.answer': 'person',
	'answer.person': 'person',
	accept: 'person',
	gone: 'person',
	voided: 'person',
	'beyond-cap': 'person',
	'risk.raise': 'person',
	'station.skip': 'person',
	'settings.repin': 'person',
	'scope.add': 'person-or-orchestrator',
	approve: 'person-or-orchestrator',
	'design.approve': 'person-or-orchestrator',
	'design.waive': 'person-or-orchestrator',
	unkeep: 'person-or-orchestrator',
	'start.overlap': 'person-or-orchestrator',
	'start.effort-below': 'person-or-orchestrator',
	'risk.below': 'person-or-orchestrator',
	'not-a-lot': 'person-or-orchestrator',
	'plan.mark': 'person-or-orchestrator',
	'decide.fixed': 'person-or-orchestrator',
	verify: 'person-orchestrator-or-independent',
	stop: 'any',
	keep: 'any',
	'scope.drop': 'any',
	choice: 'any',
	brief: 'any',
	'brief.move': 'person-or-orchestrator',
	'answer.caller': 'any',
	'risk.at-or-above': 'any',
	'start.keep': 'any',
} as const satisfies Record<string, SignerPolicy>

/**
 * How a command line reads as a form (SGN-1 D6 (5)): keyed by the command and its verb, the first row whose flag is on
 * the line (or whose word stands at its place) decides; a verb with no row here, or no row that fits, has no form.
 */
export const SIGNER_FORM_READS = {
	'lot approve': [{ form: 'approve' }],
	// a move is known to the verb alone: the words read as a change of text
	'lot brief': [{ form: 'brief' }],
	'lot decide': [{ word: 'fixed', position: 3, form: 'decide.fixed' }],
	'lot design': [
		{ flag: '--approve', form: 'design.approve' },
		{ flag: '--waive', form: 'design.waive' },
	],
	'lot risk': [{ form: 'risk.below' }],
	'lot start': [
		{ flag: '--overlap-ok', form: 'start.overlap' },
		{ flag: '--effort', form: 'start.effort-below' },
	],
	'lot scope': [{ flag: '--add', form: 'scope.add' }],
	'lot settings': [{ flag: '--repin', form: 'settings.repin' }],
	'lot unkeep': [{ form: 'unkeep' }],
	'lot verify': [{ form: 'verify' }],
	'lot accept': [{ form: 'accept' }],
	'lot gone': [{ form: 'gone' }],
	'lot voided': [{ form: 'voided' }],
	'lot snapshot': [{ flag: '--beyond-cap', form: 'beyond-cap' }],
	'lot station': [{ word: 'skip', position: 2, form: 'station.skip' }],
	'plan mark': [{ form: 'plan.mark' }],
	'handover run': [{ flag: '--not-a-lot', form: 'not-a-lot' }],
	'ask answer': [{ form: 'ask.answer' }],
} as const satisfies Record<string, readonly SignerFormRead[]>

/**
 * The operands of the signed verbs that are paths (D1's path rule), keyed by the command and its verb; every other word
 * of a printed line stays as typed.
 */
export const SIGNER_PATH_OPERANDS: Readonly<Record<string, SignerPathOperands>> = {
	'lot accept': { options: { lot: 'lot' } },
	'lot approve': { positional: 'lot' },
	'lot brief': { positional: 'lot', options: { from: 'path' } },
	'lot decide': { positional: 'lot' },
	'lot design': { positional: 'lot', options: { verdict: 'path' } },
	'lot gone': { options: { lot: 'lot' } },
	'lot voided': { options: { lot: 'lot' } },
	'lot risk': { positional: 'lot' },
	'lot scope': { positional: 'lot' },
	'lot settings': { positional: 'lot' },
	'lot snapshot': { positional: 'lot' },
	'lot start': { positional: 'path' },
	'lot station': { positional: 'lot' },
	'lot unkeep': { positional: 'lot' },
	'lot verify': { positional: 'lot' },
	'plan mark': { positional: 'path' },
	'handover run': { positional: 'lot' },
}
