import type { caseEventsOf } from '../../../test/lot-station-workspace.ts'
import type {
	FakeAcpScript,
	FakePrintScript,
} from '../../factory/runner/__tests__/fake-acp-script.types.ts'
import type { fakePrintAgentOf } from '../../factory/runner/__tests__/print-kit.ts'
import type { RunnerDeps } from '../../factory/runner/station/station-run.types.ts'
import type { PrintedRun } from './runner-verb-print.ts'

export type PrintCaseParams = {
	station?: string
	/** The ACP fake's script; a row command that is not on PATH when left out. */
	agent?: Partial<FakeAcpScript>
	print?: FakePrintScript
	/** The print row's command, when it must not be the fake. */
	printCommand?: string
	/** What the print command answers to `--version`, before ` (Claude Code)`; `2.1.347` when left out. */
	printVersion?: string
	flags?: string[]
	deps?: Partial<RunnerDeps>
}

/** A print run started, and what to read of it. */
export type PrintCase = {
	said: Promise<PrintedRun>
	lotName: string
	worktree: string
	events(): ReturnType<typeof caseEventsOf>
	/** How many times the print command was asked its version. */
	versionCalls(): number
	/** The folder of each of those calls. */
	versionFolders(): readonly string[]
	printLog(): ReturnType<ReturnType<typeof fakePrintAgentOf>['log']>
}
