/** A markdown-it token, as far as the page plugin builds or reads one. */
export type PageToken = {
	type: string
	tag: string
	content: string
	level: number
	block: boolean
	nesting: -1 | 0 | 1
	attrs: Array<[string, string | number]> | null
	children: PageToken[] | null
	map: [number, number] | null
	markup: string
	info: string
	hidden: boolean
}

/** The render environment, an open object: VitePress sets `relativePath` on it to the page path under the source folder (read it by narrowing). */
export type PageEnv = object

/** The state a core rule receives. */
export type PageRuleState = {
	tokens: PageToken[]
	env: PageEnv
	inlineMode: boolean
	Token: new (type: string, tag: string, nesting: -1 | 0 | 1) => PageToken
}

/** The structural slice of a markdown-it instance the plugin needs: both the cli's markdown-it 15 and VitePress's renderer fit it. */
export type PageMarkdownIt = {
	core: {
		ruler: {
			push: (name: string, rule: (state: PageRuleState) => void) => void
		}
	}
}

/** The token class a rule state carries, to build new tokens with their methods. */
export type TokenClass = PageRuleState['Token']
