/** The help definition of `dialecte text`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte text`: its help entry. */
export const TEXT_DEFINITION = defineCommand({
	name: 'text',
	entry: {
		family: 'Maintain',
		summary: 'The human part of a host text, before it is posted',
		usage: ['dialecte text check <file> [--kind change-request|issue|comment|commit]'],
		notes: [
			'the lines before <details: headings What changes, Why, How to check it (then Watch out) for change-request and issue, none for comment and commit; word cap 150 | 200 | 80 | 100, headings and code blocks not counted; a commit subject of 72 at most',
		],
		exitCodes: [],
		example: 'dialecte text check change-request.md',
	},
})
