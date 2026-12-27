/** The accepted lot changed after its last `tdd red`, then judged by `gate --hook` and read by `tdd status`. */
import { LOT_DOUBLE_CASE } from './accept-standing-lot.constants.ts'
import { acceptedLot, statusLineOf } from './accept-standing-lot.ts'
import { runHookIn } from './gate-hook.ts'
import { OTHER_STEP_LINE } from './readers-agree-lot.constants.ts'
import { git, writeFiles } from './scratch-repository.ts'

/** What the hook answers from its tdd step on, and the status word of the accepted case, once `files` are staged. */
export async function hookAfterChange(files: Record<string, string>) {
	const lot = await acceptedLot()
	writeFiles({ root: lot.worktree, files })
	git({ root: lot.worktree, args: ['add', '-A'] })
	const result = await runHookIn({ cwd: lot.worktree })
	// in a lot, the scope and design steps run first
	const lines = result.output.split('\n')
	const status = await statusLineOf({ lot, label: LOT_DOUBLE_CASE })
	return {
		exitCode: result.exitCode,
		lines: lines
			.slice(lines.findIndex((line) => /^(ok|FAIL) +tdd /.test(line)))
			.filter((line) => !OTHER_STEP_LINE.test(line)),
		status: status?.status,
	}
}
