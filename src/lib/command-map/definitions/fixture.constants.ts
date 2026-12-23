/** The help definition of `dialecte fixture`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte fixture`: its help entry. */
export const FIXTURE_DEFINITION = defineCommand({
	name: 'fixture',
	entry: {
		family: 'Use',
		summary:
			"The smallest valid XML document holding an element, built by the installed dialecte's engine",
		usage: ['dialecte fixture <Tag> [--under A/B] [--package <name>] [--out <file>] [--json]'],
		notes: [
			'the chain from the root (or --under), required children and attributes, hooks applied; the same bytes every time; an unknown tag answers the closest',
		],
		exitCodes: [],
		example: 'dialecte fixture AAA_1 --package @dialecte/core/test',
	},
})
