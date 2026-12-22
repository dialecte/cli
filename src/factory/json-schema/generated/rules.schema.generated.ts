// Generated from rules.schema.json by npm run schema:generate. Do not edit.

/** The answer of rules --json */
export type Rules = {
	files: readonly string[]
	errors: number
	warnings: number
	findings: readonly RulesFinding[]
	allowed?: { readonly [key: string]: number }
	noForbiddenWordsList?: string
	queryInLoopNotRun?: string
	releasedChangelogNotJudged?: string
	dialecteChanges?: readonly RulesDialecteChange[]
	notJudged?: number
	baseLine?: string
	qualityLine?: string
	quality?: {
		base: {
			commit: string
			source: 'lot' | 'base-branch' | 'flag' | 'gate'
			[key: string]: unknown
		}
		examined: readonly string[]
		duplicates: readonly { [key: string]: unknown }[]
		sharedExports: readonly { [key: string]: unknown }[]
		publicApi: {
			kind: unknown
			[key: string]: unknown
		}
		docs: readonly { [key: string]: unknown }[]
		aliasesChanged?: boolean
		[key: string]: unknown
	}
}

export type RulesDialecteChange = {
	file: string
	dialecteChange: boolean
	rule: 'package-source' | 'template' | 'import' | 'own-import' | 'cli' | 'file-kind' | 'none'
}

export type RulesFinding = {
	file: string
	line: number
	column: number
	rule: string
	severity: 'error' | 'warning'
	message: string
}
