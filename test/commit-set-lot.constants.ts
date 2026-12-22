/** The three entries of the commit list: `a` (its first file is committed with the lot), `b` (two files), `c`. */
export const ENTRY_A = { paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' }
export const ENTRY_B = { paths: ['src/b1.ts', 'src/b2.ts'], message: 'feat: b' }
export const ENTRY_C = { paths: ['src/c.ts'], message: 'feat: c' }
export const ENTRIES = [ENTRY_A, ENTRY_B, ENTRY_C]

/** The content of every file a row writes. */
export const FILE = 'export const file = 1\n'

/** Every file of the commit list but the one the lot's first commit holds. */
export const WHOLE_FILES = {
	'src/a1.ts': FILE,
	'src/b1.ts': FILE,
	'src/b2.ts': FILE,
	'src/c.ts': FILE,
}
