/** Fake installed `dialecte` and fake `npx` for the cases of the gate's installed cli step. */
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { temporaryFolder } from './scratch-repository.ts'

import { vi } from 'vitest'

/** An executable `#!/bin/sh` file appending `<prefix>$*` as one line to `record`, then exiting `exitCode`. */
function writeRecordingScript(params: {
	path: string
	record: string
	prefix: string
	exitCode: number
}): void {
	writeFileSync(
		params.path,
		`#!/bin/sh\nprintf '%s\\n' "${params.prefix}$*" >> '${params.record}'\nexit ${params.exitCode}\n`,
	)
	chmodSync(params.path, 0o755)
}

/**
 * `root/node_modules/.bin/dialecte` recording its arguments to the returned file; with `manifest`, a symlink to
 * `@dialecte/cli/cli.sh` beside the cli package.json, else the plain script.
 */
export function installFakeDialecte(params: { root: string; manifest: boolean }): string {
	const record = join(temporaryFolder('dialecte-installed-record-'), 'record.txt')
	const bin = join(params.root, 'node_modules', '.bin')
	mkdirSync(bin, { recursive: true })
	if (params.manifest) {
		const packageFolder = join(params.root, 'node_modules', '@dialecte', 'cli')
		mkdirSync(packageFolder, { recursive: true })
		writeFileSync(
			join(packageFolder, 'package.json'),
			'{"name":"@dialecte/cli","version":"9.9.9","bin":{"dialecte":"cli.sh"}}\n',
		)
		writeRecordingScript({ path: join(packageFolder, 'cli.sh'), record, prefix: '', exitCode: 0 })
		symlinkSync('../@dialecte/cli/cli.sh', join(bin, 'dialecte'))
	} else {
		writeRecordingScript({ path: join(bin, 'dialecte'), record, prefix: '', exitCode: 0 })
	}
	return record
}

/** A fake `npx` (it records `npx <arguments>`, exits 1) first on the PATH; returns its record file. */
export function putFakeNpxFirstOnPath(): string {
	const folder = temporaryFolder('dialecte-fake-npx-')
	const record = join(folder, 'record.txt')
	writeRecordingScript({ path: join(folder, 'npx'), record, prefix: 'npx ', exitCode: 1 })
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
	return record
}
