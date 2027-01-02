import type { PackageJson } from '../lib/package-json.types.ts'

/** The verb of a person line that is judged. */
export type JudgedVerb = 'approve' | 'design-approve'

/** What the form of a line gives: the real folder and the words after the cli's own, or the reason it is refused. */
export type LineForm = { folder: string; words: string[] } | { reason: string }

/** A package.json as `npxRunsTheCli` reads it: with the fields that change what npm runs. */
export type NpxManifest = PackageJson & { workspaces?: unknown; directories?: unknown }
