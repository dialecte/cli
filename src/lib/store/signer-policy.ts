import { commandSurfaceOf } from '../command-map/command-surface.ts'
import { listedEntryOf } from '../command-map/render-help.ts'
import { END_OF_OPTIONS } from '../command-map/verb-options.constants.ts'
import { verbOptionsOf } from '../command-map/verb-options.ts'
import { OPTION_PREFIX } from '../handover/store-lot-guard.constants.ts'
import { SIGNER_FORM_READS } from './signer-policy.constants.ts'
import { BY_OPTION } from './store.constants.ts'

import type { SignerForm, SignerFormRead } from './signer-policy.types.ts'

/** The form a command line signs, read from the verb and the flags of its words; undefined for a verb that has none. */
export function signerFormOf(params: {
	command: string
	argv: readonly string[]
}): SignerForm | undefined {
	const { command, argv } = params
	const reads: Readonly<Record<string, readonly SignerFormRead[]>> = SIGNER_FORM_READS
	const read = reads[`${command} ${argv[0] ?? ''}`]?.find(function fits(candidate) {
		if (candidate.flag !== undefined) return argv.includes(candidate.flag)
		if (candidate.word !== undefined) return argv[candidate.position ?? 0] === candidate.word
		return true
	})
	return read?.form
}

/**
 * Every signer a command line may be read as signing with (fail closed: the verbs read the first `--by`, the last, or
 * their own way): the word after every `--by` and the value of every `--by=<v>`, up to `--`, in one left-to-right walk
 * where a value option of the verb consumes the word after it; each with its place in `argv`. None when the command or
 * its verb takes no `--by`.
 */
export function signerCandidatesOf(params: {
	command: string
	argv: readonly string[]
}): { value: string; index: number; inline: boolean }[] {
	const options = signingOptionsOf(params)
	if (options === undefined) return []
	const candidates: { value: string; index: number; inline: boolean }[] = []
	const { words, offset } = options
	const signer = BY_OPTION
	for (let index = 0; index < words.length; index++) {
		const word = words[index]
		if (word === END_OF_OPTIONS) break
		if (word.startsWith(`${signer}=`))
			candidates.push({ value: word.slice(signer.length + 1), index: index + offset, inline: true })
		else if (word === signer) {
			// the word after is a candidate, and is walked too: a `--by` there is a candidate of its own
			if (index + 1 < words.length)
				candidates.push({ value: words[index + 1], index: index + 1 + offset, inline: false })
		} else if (
			word.startsWith(OPTION_PREFIX) &&
			options.valueOptions.includes(word.slice(OPTION_PREFIX.length))
		)
			index++
	}
	return candidates
}

/**
 * The words after a signing verb and the verb's value options (`verbOptionsOf`); undefined for a command the map does
 * not list or a verb whose usage takes no `--by`.
 */
export function signingOptionsOf(params: {
	command: string
	argv: readonly string[]
}): { words: readonly string[]; offset: number; valueOptions: readonly string[] } | undefined {
	const { command, argv } = params
	const entry = listedEntryOf(command)
	if (entry === undefined) return undefined
	const verb = commandSurfaceOf({ name: command, entry }).verbs.includes(argv[0] ?? '')
		? argv[0]
		: undefined
	const options = verbOptionsOf({ name: command, usage: entry.usage, accepted: [verb] })
	if (![...options.valueOptions, ...options.flags].includes(BY_OPTION.slice(OPTION_PREFIX.length)))
		return undefined
	return {
		words: verb === undefined ? argv : argv.slice(1),
		offset: verb === undefined ? 0 : 1,
		valueOptions: options.valueOptions,
	}
}
