/** A `$key` token of an `.each` / `.for` format: the key is vitest's `[$\w.]+`. */
export const DOLLAR_TOKEN = /\$([$\w.]+)/g

/** What a token renders as in a case title: a single-quoted string with no `'`, backslash or control character. */
export const RENDERED_STRING_SOURCE = "'([^'\\\\\\x00-\\x1f]*)'"

/** A format character that is literal text in a regular expression. */
export const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g
