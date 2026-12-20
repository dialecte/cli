import { PERMISSION_OPTION_KINDS } from './runner.constants.ts'

import type { PermissionOptions, PermissionOutcome } from './runner.types.ts'

/**
 * The answer to a permission request for a decision: the first `allow_once` (or `reject_once`) option, never an
 * `*_always` one (R16). An allow without an `allow_once` option is a reject; without a `reject_once` option the
 * answer is `cancelled`, the fail-closed one.
 */
export function permissionOptionOf(params: {
	options: PermissionOptions
	decision: 'allow' | 'reject'
}): PermissionOutcome {
	const { options, decision } = params
	const wanted =
		decision === 'allow' ? PERMISSION_OPTION_KINDS.allowOnce : PERMISSION_OPTION_KINDS.rejectOnce
	const chosen =
		optionOfKind({ options, kind: wanted }) ??
		optionOfKind({ options, kind: PERMISSION_OPTION_KINDS.rejectOnce })
	return chosen === undefined
		? { outcome: 'cancelled' }
		: { outcome: 'selected', optionId: chosen.optionId }
}

/** What an answer decided: the kind of the option it selected, or `cancelled`. */
export function permissionDecisionOf(params: {
	options: PermissionOptions
	outcome: PermissionOutcome
}): 'allow' | 'reject' | 'cancelled' {
	const { options, outcome } = params
	if (outcome.outcome === 'cancelled') return 'cancelled'
	const kind = options.find(function isChosen(option) {
		return option.optionId === outcome.optionId
	})?.kind
	return kind === PERMISSION_OPTION_KINDS.allowOnce ? 'allow' : 'reject'
}

function optionOfKind(params: {
	options: PermissionOptions
	kind: string
}): PermissionOptions[number] | undefined {
	return params.options.find(function isKind(option) {
		return option.kind === params.kind
	})
}
