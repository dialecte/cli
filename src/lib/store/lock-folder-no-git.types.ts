/** One lot verb that writes `.dialecte/lot.json` outside git: the files it starts from and the keys it leaves. */
export type NoGitWriter = {
	name: string
	files: Record<string, string>
	argv: string[]
	declared: string[]
}
