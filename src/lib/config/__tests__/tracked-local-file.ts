/** The local file of a settings workspace as git tracks it: committed although a rule ignores it. */
import { git } from '../../../../test/scratch-repository.ts'

import type { SettingsWorkspace } from './settings-workspace.types.ts'

/** Commits `.dialecterc.local` of `workspace` (`add -f`: the default-ignoring workspace's rule does not stop it). */
export function trackLocalFile(workspace: SettingsWorkspace): void {
	git({ root: workspace.root, args: ['add', '-f', '--', '.dialecterc.local'] })
	git({ root: workspace.root, args: ['commit', '-q', '-m', 'the local file'] })
}
