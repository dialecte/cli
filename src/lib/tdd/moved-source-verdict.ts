import { caseHashOfBody } from './select-cases.ts'

import type {
	HoldsCallParams,
	SourceVerdict,
	SourceVerdictParams,
} from './moved-source-verdict.types.ts'

/** Whether one source of a moved case is carried, skipped or refused. */
export function sourceVerdictOf(params: SourceVerdictParams): SourceVerdict {
	const needsNone = params.targetRevised || params.targetAccepted
	if (!params.red) return !params.caseEntry || needsNone ? 'skip' : 'refuse'
	// the dependency and own-code checks of a same-call red are never bypassed
	if (params.sameCall) return params.kept ? 'carry' : 'refuse'
	return needsNone ? 'skip' : 'refuse'
}

/** Whether the target's test call is the one the red of `from` froze, the target's own title read as the source's. */
export function holdsCallOf(params: HoldsCallParams): boolean {
	const { from, red, target } = params
	// the title is the first argument of the call, a string token of `testCodeTokens`
	const titleStart = target.body.indexOf('( ') + 2
	const writtenTitle = titlesOf(target.name)
		.map(titleTokenOf)
		.find((token) => target.body.startsWith(token, titleStart))
	const retitledBodies =
		writtenTitle === undefined
			? []
			: titlesOf(from.name).map(
					(title) =>
						target.body.slice(0, titleStart) +
						titleTokenOf(title) +
						target.body.slice(titleStart + writtenTitle.length),
				)
	return [target.body, ...retitledBodies].some(
		(body) => caseHashOfBody({ name: from.name, body }) === red.caseHash,
	)
}

/** What a case's own title may be: its name, or what follows any of its ` > `. */
function titlesOf(name: string): string[] {
	const parts = name.split(' > ')
	return parts.map((_part, index) => parts.slice(index).join(' > '))
}

/** A title as `testCodeTokens` writes it, with the comma after it. */
function titleTokenOf(title: string): string {
	return `S${JSON.stringify(title)} ,`
}
