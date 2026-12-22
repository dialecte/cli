/**
 * `npm run schema:generate` writes the schema type modules of a package; `npm run schema:check` (`--check`) writes
 * nothing and fails naming each fault. `--root <path>` names the package folder (the cli's own when left out).
 */
import { resolve } from 'node:path'

import { GENERATED_FOLDER } from '../../factory/json-schema/json-schema.constants.ts'
import { getArg } from '../config.ts'
import { printLines } from '../print/print.ts'
import { CHECK_FLAG, ROOT_OPTION, SCHEMA_TYPES_LINES } from './schema-check.constants.ts'
import { schemaCheckOf, writeSchemaTypes } from './schema-check.ts'
import { schemaSourceFilesOf } from './shipped-schemas.ts'

const argv = process.argv.slice(2)
const root = resolve(getArg(argv, ROOT_OPTION) ?? resolve(import.meta.dirname, '..', '..', '..'))
const checking = argv.includes(CHECK_FLAG)
if (checking) {
	const check = schemaCheckOf({ root })
	if (check.lines.length) {
		printLines({ stream: 'stderr', lines: check.lines })
		process.exitCode = 1
	} else {
		const count = String(schemaSourceFilesOf({ root }).length)
		printLines({
			stream: 'stdout',
			lines: [
				SCHEMA_TYPES_LINES.fresh.replace('{folder}', GENERATED_FOLDER).replace('{count}', count),
			],
		})
	}
} else {
	const write = writeSchemaTypes({ root })
	if (write.lines.length) {
		printLines({ stream: 'stderr', lines: write.lines })
		process.exitCode = 1
	} else
		printLines({
			stream: 'stdout',
			lines: [
				SCHEMA_TYPES_LINES.written
					.replace('{folder}', GENERATED_FOLDER)
					.replace('{written}', String(write.written.length))
					.replace('{deleted}', String(write.deleted.length)),
			],
		})
}
