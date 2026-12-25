import type { NoGitWriter } from './lock-folder-no-git.types.ts'

/** The lot file a removal starts from: one accept entry, and a mutation mode that stays. */
const ACCEPT_AND_MUTATION = '{"accept":[{"case":"a.test.ts::x","reason":"r"}],"mutation":"off"}\n'

/**
 * The lot verbs that write `.dialecte/lot.json` and read no case, each with the files it starts from and the keys it
 * leaves in the declaration.
 */
export const NO_GIT_WRITERS: readonly NoGitWriter[] = [
	{ name: 'lot exempt', files: {}, argv: ['exempt', 'a rename'], declared: ['tdd'] },
	{
		name: 'lot gone <file>',
		files: {},
		argv: ['gone', 'src/old.ts', 'retired'],
		declared: ['gone'],
	},
	{ name: 'lot mutation', files: {}, argv: ['mutation', 'off'], declared: ['mutation'] },
	{
		name: 'lot accept --remove',
		files: { '.dialecte/lot.json': ACCEPT_AND_MUTATION },
		argv: ['accept', '--remove', 'a.test.ts::x'],
		declared: ['mutation'],
	},
]
