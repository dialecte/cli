/** The README anchors the command pages link to, each with the site route of the guide section that holds it. */
export const README_ANCHOR_PAGES: Readonly<Record<string, string>> = {
	profiles: '/guide/getting-started#profiles',
	'the-base-branch': '/guide/concepts#the-base-branch',
}

/** The name of the plugin's core rule. */
export const COMMAND_PAGES_RULE = 'command-pages'

/** The folder, under the source folder, of the generated command pages. */
export const COMMAND_PAGES_PREFIX = 'commands/'

/** The block that opens every page: Vue never reads `{{ }}` inside it. */
export const V_PRE_OPEN = '<div v-pre>\n'

/** The block that closes every page. */
export const V_PRE_CLOSE = '</div>\n'

/** The token types markdown-it gives raw HTML. */
export const HTML_TOKEN_TYPES: ReadonlySet<string> = new Set(['html_inline', 'html_block'])

/** How raw HTML that is a comment starts. */
export const HTML_COMMENT_START = '<!--'

/** A link to a README section, as the command pages write it; the group is the anchor. */
export const README_LINK_PATTERN = /^\.\.\/\.\.\/README\.md#(.+)$/
