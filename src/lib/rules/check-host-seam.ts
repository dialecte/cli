/**
 * `host-seam`: in the cli package, a breach of the host seam (`src/lib/host/host-seam.ts`) in a judged file is an
 * error, never softened nor silenced; a change to the seam's definition judges the whole tree once.
 */
import { isSourceFilePath } from '../api/source-functions.ts'
import { HOST_FOLDER } from '../host/host-seam.constants.ts'
import { hostSeamFindingsOf, scanHostSeam, seamVendorsOf } from '../host/host-seam.ts'
import { HOST_VENDORS } from '../host/host-vendors.constants.ts'
import { TEST_FILE_PATTERN } from '../tdd/tdd.constants.ts'
import { HOST_SEAM_MESSAGES, HOST_SEAM_RULE_FILE_PREFIX } from './check-host-seam.constants.ts'

import type { HostSeamFinding } from '../host/host-seam.types.ts'
import type { RuleFinding } from './check-code-rules.types.ts'
import type { PackageKind } from './dialecte-change.types.ts'
import type { ImportReading } from './import-reading.types.ts'
import type ts from 'typescript'

/** The host-seam findings of one judged file, reported on `file` as given; none outside the cli package. */
export function hostSeamRuleFindings(params: {
	file: string
	/** The file as a `/` path from the package root: the seam's lines are drawn on it. */
	packageFile: string
	sourceFile: ts.SourceFile
	packageKind: PackageKind | undefined
}): RuleFinding[] {
	if (params.packageKind !== 'cli') return []
	// the vendors are read here, never at module load: this module sits on an import cycle with the rules check
	return hostSeamFindingsOf({
		file: params.packageFile,
		sourceFile: params.sourceFile,
		vendors: seamVendorsOf(HOST_VENDORS),
	}).map(function reportedOnGivenFile(finding) {
		return ruleFindingOf({ ...finding, file: params.file })
	})
}

/**
 * Whether the run judges the whole tree for the seam: in the cli package, when a judged file is one of the seam's
 * definition, a production file of the host folder or a file of the rule itself (tests left out).
 */
export function widensHostSeam(params: {
	packageFiles: readonly string[]
	packageKind: PackageKind | undefined
}): boolean {
	return params.packageKind === 'cli' && params.packageFiles.some(isSeamDefinitionFile)
}

/** The host-seam findings of every seam file of the tree but the files already judged one by one. */
export function widenedHostSeamFindings(params: {
	root: string
	reading: ImportReading
	judged: ReadonlySet<string>
}): RuleFinding[] {
	return scanHostSeam({
		root: params.root,
		vendors: seamVendorsOf(HOST_VENDORS),
		reading: params.reading,
		skip: params.judged,
	}).map(ruleFindingOf)
}

function isSeamDefinitionFile(file: string): boolean {
	if (file.startsWith(`${HOST_FOLDER}/`)) return isSourceFilePath(file)
	return file.startsWith(HOST_SEAM_RULE_FILE_PREFIX) && !TEST_FILE_PATTERN.test(file)
}

function ruleFindingOf(finding: HostSeamFinding): RuleFinding {
	return {
		file: finding.file,
		line: finding.line,
		column: 1,
		rule: 'host-seam',
		severity: 'error',
		message: HOST_SEAM_MESSAGES[finding.kind].replace('{text}', finding.text),
	}
}
