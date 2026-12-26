/** The committed source file a package's generator rewrites whole. */
export const GENERATED_WHOLE_FILE = 'src/x.ts'

/** The committed source file whose first line is written by hand and the rest by the generator. */
export const GENERATED_BLOCK_FILE = 'src/block.ts'

/** A source file no commit holds: the generator makes it when asked. */
export const GENERATED_NEW_FILE = 'src/new.ts'

/** The generator's output for the input `value`: the whole file. */
export function wholeTextOf(value: string): string {
	return `export const x = '${value}'\n`
}

/** The hand-written first line of the block file. */
export const BLOCK_HAND_LINE = 'export const hand = 1\n'

/** The generator's output for the input `value`: the hand line it found, then its own block. */
export function blockTextOf(params: { value: string; hand?: string }): string {
	return `${params.hand ?? BLOCK_HAND_LINE}// generated\nexport const b = '${params.value}'\n`
}

/** The generator's output for the input `value`: the new file. */
export function newTextOf(value: string): string {
	return `export const n = '${value}'\n`
}

/** The message of the commit that holds the generator package. */
export const GENERATOR_COMMIT_MESSAGE = 'generator fixture'

/**
 * The generator script, run with the folder of its inputs: for each input file there it writes its output, and
 * nothing for an input that is absent. A `fail` input makes it exit 1 after writing.
 */
export const GENERATOR_SCRIPT = `const fs = require('node:fs')
const inputs = process.argv[2]
function input(name) {
	const file = inputs + '/' + name
	return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined
}
const whole = input('x')
if (whole !== undefined) fs.writeFileSync('${GENERATED_WHOLE_FILE}', "export const x = '" + whole + "'\\n")
const block = input('block')
if (block !== undefined) {
	const hand = fs.readFileSync('${GENERATED_BLOCK_FILE}', 'utf8').split('\\n')[0]
	fs.writeFileSync('${GENERATED_BLOCK_FILE}', hand + "\\n// generated\\nexport const b = '" + block + "'\\n")
}
const made = input('new')
if (made !== undefined) fs.writeFileSync('${GENERATED_NEW_FILE}', "export const n = '" + made + "'\\n")
if (input('fail') !== undefined) process.exit(1)
`

/** A well-formed tree id git does not hold. */
export const UNHELD_TREE = 'deadbeef'.repeat(5)

/** The steps of the package's `fast` and `full` lists: the check whose generator the gates run. */
export const GENERATOR_STEPS = [{ name: 'schema', run: 'npm run schema:check' }]
