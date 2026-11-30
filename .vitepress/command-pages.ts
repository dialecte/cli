import {
	COMMAND_PAGES_PREFIX,
	COMMAND_PAGES_RULE,
	HTML_COMMENT_START,
	HTML_TOKEN_TYPES,
	README_ANCHOR_PAGES,
	README_LINK_PATTERN,
	V_PRE_CLOSE,
	V_PRE_OPEN,
} from './command-pages.constants.ts'

import type {
	PageEnv,
	PageMarkdownIt,
	PageRuleState,
	PageToken,
	TokenClass,
} from './command-pages.types.ts'

// dialecte-allow argument-mutation: a markdown-it plugin registers its rule on the instance it is given, by contract
/** The markdown-it plugin of the site: v-pre wrapper on every page; placeholders and README links on command pages. */
export function commandPagesPlugin(md: PageMarkdownIt): void {
	md.core.ruler.push(COMMAND_PAGES_RULE, commandPagesRule)
}

// dialecte-allow argument-mutation: a markdown-it core rule hands back its tokens by setting them on the state, by contract
/** The core rule: a block render gets the wrapper, and a command page its placeholders as text and its README links rewritten. */
function commandPagesRule(state: PageRuleState): void {
	if (state.inlineMode) return
	const Token = state.Token
	const pageTokens = isCommandPage({ env: state.env })
		? state.tokens.map((token) => commandPageToken({ Token, token }))
		: state.tokens
	state.tokens = [
		htmlBlock({ Token, content: V_PRE_OPEN }),
		...pageTokens,
		htmlBlock({ Token, content: V_PRE_CLOSE }),
	]
}

/** Whether the rendered page sits under `commands/`, read from the env VitePress passes. */
function isCommandPage({ env }: { env: PageEnv }): boolean {
	const relativePath = relativePathOf({ env })
	return relativePath !== undefined && relativePath.startsWith(COMMAND_PAGES_PREFIX)
}

/** The page path under the source folder, when the env holds one. */
function relativePathOf({ env }: { env: PageEnv }): string | undefined {
	return 'relativePath' in env && typeof env.relativePath === 'string'
		? env.relativePath
		: undefined
}

/** One token of a command page: raw HTML (not a comment) as text, a README link rewritten, an inline token's children likewise. */
function commandPageToken({ Token, token }: { Token: TokenClass; token: PageToken }): PageToken {
	if (isRawHtml({ token })) return copyToken({ Token, token, changes: { type: 'text', tag: '' } })
	if (isReadmeLink({ token }))
		return copyToken({ Token, token, changes: { attrs: rewrittenAttributes({ token }) } })
	if (token.children === null) return token
	const children = token.children.map((child) => commandPageToken({ Token, token: child }))
	return copyToken({ Token, token, changes: { children } })
}

/** Whether a token is raw HTML that is not a comment. */
function isRawHtml({ token }: { token: PageToken }): boolean {
	return (
		HTML_TOKEN_TYPES.has(token.type) && !token.content.trimStart().startsWith(HTML_COMMENT_START)
	)
}

/** Whether a token opens a link to a mapped README section. */
function isReadmeLink({ token }: { token: PageToken }): boolean {
	return token.type === 'link_open' && mappedRoute({ href: hrefOf({ token }) }) !== undefined
}

/** The `href` of a token, when it has one. */
function hrefOf({ token }: { token: PageToken }): string | undefined {
	const attribute = token.attrs?.find(([name]) => name === 'href')
	return attribute === undefined ? undefined : String(attribute[1])
}

/** The site route of a README link's anchor, when the anchor is mapped. */
function mappedRoute({ href }: { href: string | undefined }): string | undefined {
	const anchor = href?.match(README_LINK_PATTERN)?.[1]
	return anchor === undefined ? undefined : README_ANCHOR_PAGES[anchor]
}

/** A link's attributes with its README `href` replaced by the mapped route. */
function rewrittenAttributes({ token }: { token: PageToken }): PageToken['attrs'] {
	return (token.attrs ?? []).map(([name, value]): [string, string | number] =>
		name === 'href' ? [name, mappedRoute({ href: String(value) }) ?? value] : [name, value],
	)
}

/** A new token of the same class, the given fields changed. */
function copyToken({
	Token,
	token,
	changes,
}: {
	Token: TokenClass
	token: PageToken
	changes: Partial<PageToken>
}): PageToken {
	return Object.assign(new Token(token.type, token.tag, token.nesting), token, changes)
}

/** A block of raw HTML. */
function htmlBlock({ Token, content }: { Token: TokenClass; content: string }): PageToken {
	return Object.assign(new Token('html_block', '', 0), { content, block: true })
}
