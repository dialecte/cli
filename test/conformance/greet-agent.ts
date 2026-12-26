/** The agent of the conformance walk: it writes the greeting's test and code, and approves. */
import { writeFiles } from '../scratch-repository.ts'
import {
	GREET_COMMIT_MESSAGE,
	GREET_PERSON,
	GREET_STUB_TEXT,
	GREET_TEST_TEXT,
	GREET_TEXT,
	GREET_VERDICT,
} from './greet-agent.constants.ts'

import type { WalkAgent } from './harness/play-walk.types.ts'

export const greetAgent: WalkAgent = {
	person: GREET_PERSON,
	verdict: GREET_VERDICT,
	commitMessage: GREET_COMMIT_MESSAGE,
	work: workGreetStation,
}

/** The files a station of the walk leaves; the reviewers leave none. */
function workGreetStation(params: { station: string; worktree: string }): void {
	const files: Record<string, Record<string, string>> = {
		'test-writer': { 'src/greet.test.ts': GREET_TEST_TEXT, 'src/greet.ts': GREET_STUB_TEXT },
		implementer: { 'src/greet.ts': GREET_TEXT },
	}
	writeFiles({ root: params.worktree, files: files[params.station] ?? {} })
}
