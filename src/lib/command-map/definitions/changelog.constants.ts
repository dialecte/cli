/** The help definition of `dialecte changelog`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte changelog`: its help entry. */
export const CHANGELOG_DEFINITION = defineCommand({
	name: 'changelog',
	entry: {
		family: 'Check',
		summary:
			'Changelog fragments (changes/<lot>.md): check them, or fold them into CHANGELOG.md for a release',
		usage: [
			'dialecte changelog check [--base <revision>]',
			'dialecte changelog release <x.y.z> [--date YYYY-MM-DD]',
		],
		notes: [
			'a fragment: one changes/<name>.md per lot (a no-entry note changes/<name>.none.md holds why a visible change has none), its entries under the changelog headings ### Added, Changed, Deprecated, Removed, Fixed, Security; a package keeping a changes/ folder edits CHANGELOG.md only in a release (rules: changelog-edit)',
			"check - every fragment readable (a known heading, no loose text, no empty or repeated section, no HTML comment, code fence or HTML block that never closes, and in each block or item a release moves no raw HTML but whole comments and balanced bare tags of an inert element, nor a block that moving the breaking items first would read otherwise; read as CommonMark reads it), the Unreleased part of CHANGELOG.md, then its released sections: none altered against the base branch and where the change left it (rules: released-changelog); --base <revision> judges against that commit alone, the one the change goes onto (the CI check step hands the merge queue's base, or a `pull_request` merge ref's first parent)",
			"release - writes ## [<x.y.z>] - <date> (default today, local) under an emptied ## [Unreleased] (written above the first version when missing): the Unreleased summary and entries first, then each fragment in file name order, section by section, each section's breaking items (a bullet opening with **Breaking, Breaking: or Breaking (types):) first, the blocks read as CommonMark reads them (each item of a - list a block, any other block whole and never reordered) and joined as oxfmt leaves them (a blank line after an item holding a second block and around any other block); deletes the fragments and the no-entry notes; nothing written when a fragment or the Unreleased part cannot be read. A version CHANGELOG.md already holds as its newest section, which the base branch has not released, is folded again: its entries first, then the Unreleased ones and the fragments, its summary kept; no-entry notes count as something to fold",
		],
		exitCodes: [
			'1  a fragment or the Unreleased part cannot be read, a released section is altered (check), the release is refused (no CHANGELOG.md, the version released on the base branch, no base branch to tell, the changelog of the base branch unreadable, not the newest section, nothing (new) to fold), or a fragment could not be deleted',
			'2  usage: no verb, a version that is no x.y.z, a date that is no YYYY-MM-DD; --base names no commit of the repository',
		],
		example: 'dialecte changelog release 0.8.0',
	},
})
