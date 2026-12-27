/** The texts of the declaration fixtures: a package's declaration at its base, and a lot's edit of it. */
export const OFFSET_FILE = 'src/offset.ts'
export const FOLDER_OFFSET_FILE = 'src/test/offset.ts'

export const OFFSET_RIGHT = 'export const OFFSET = 0\n'
export const OFFSET_CHANGED = 'export const OFFSET = 1\n'

/** What the base declares. */
export const BASE_DIALECTE = {
	tdd: { production: ['src/support'] },
	generatedDocs: ['doc/base.md'],
}

/** What a lot declares in its place. */
export const LOT_DIALECTE = {
	tdd: { production: ['src/lot-support'] },
	generatedDocs: ['doc/lot.md'],
}

/** What the repository's root declares, beside a package of its own declaration. */
export const ROOT_DIALECTE = {
	tdd: { production: ['src/root-support'] },
	generatedDocs: ['doc/root.md'],
}

export const BASE_DECLARATION = {
	productionFolders: ['src/support'],
	generatedDocs: ['doc/base.md'],
}

export const LOT_DECLARATION = {
	productionFolders: ['src/lot-support'],
	generatedDocs: ['doc/lot.md'],
}

export const BASE_UNREAD_NOTE =
	/^the declaration at the lot base [0-9a-f]+ does not read \(.+\): this worktree's counts$/

export const API_PAGE =
	'<!-- dialecte-skills:generated api -->\nold\n<!-- /dialecte-skills:generated -->\n'

/** A bug the base holds: `add` throws, which is a stub's error to no reader. */
export const ADD_THROWING =
	"export function add(left: number, right: number): number {\n\tthrow new Error('boom')\n}\n"
