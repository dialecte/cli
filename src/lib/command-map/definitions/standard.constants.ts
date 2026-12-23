/** The help definition of `dialecte standard`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte standard`: its help entry. */
export const STANDARD_DEFINITION = defineCommand({
	name: 'standard',
	entry: {
		family: 'Discover',
		summary:
			'Index and search the standards kept on this machine (DIALECTE_STANDARD: one folder per standard); the index lives in the cache',
		usage: [
			'dialecte standard index [--standard <id>] [--package <name>] [--rebuild] [--json]',
			'dialecte standard find "<terms>" [--standard <id>] [--package <name>] [--about <Tag>] [--limit <n>] [--json]',
			'dialecte standard show <file id>:<from>-<to> [--json]',
			'dialecte standard eval <gold.jsonl> [--standard <id>] [--package <name>] [--angles] [--packs [--effort low|medium|high]] [--reports <asks folder>] [--json]',
		],
		notes: [
			'the vocabulary - the tags, attributes and enumeration values of the installed dialectes (--package <name>: that one only); index, find and eval print it first',
			'index - builds (or reuses) the index of each standard folder, prints its quality per file',
			'find - the ranked slices of whole lines that hold the terms, then the clauses they refer to [linked]; --about <Tag> adds a tag of the installed dialectes',
			'show - the normalised text of a range of original lines; a file id is <standard id>/<file name without .md>',
			'eval - recall at 5 and 10 of find over a local gold file of { question, about?, expected: [{ file, quote }] } lines; the expected quotes are alternatives; --angles runs each question through the ask ladder (no fact read or written, no ask kept) and scores its merged slices; each gold line may also hold kind (fact | polarity | exception | not-in-text), answer and status',
			'eval --packs - the recall at 5 and 10 of the slices the round-1 readers are given (the ask ladder, no fact read or written, no ask kept, nothing written): reader A in its order, and the A and B slices together (A1, B1, A2, B2, a slice met twice kept once); --effort low|medium|high sets the readers (default medium)',
			'eval --reports - the agreed-wrong rate of recorded asks: the asks of an asks folder whose question equals a gold question are judged by their last answered round (a not-in-text item the readers did not agree not-in-text, an item with an answer they agreed not-in-text, a gold answer starting yes or no and the other verdict, a value its gold answer does not hold: wrong; no rule decides the rest: unjudged); rate = wrong over agreed and wrong, null (printed -) when nothing is judged; runs outside a package, writes nothing',
			'eval --json - schema 1; packs: { readerA: { recallAt5, recallAt10 }, union: { ... } } only with --packs, reports: { agreed, wrong, unjudged, rate } only with --reports',
			'the standard is never copied into a repository: its index is in $XDG_CACHE_HOME/dialecte (else ~/.cache/dialecte)',
			"the card's standard line - a lot's standard.json in state outside (its asks answered outside the documents) warns, and fails at effort high unless the record's confirmed flag is true (a person confirmed every outside answer; lot standard ... outside writes it false): the flag decides, never the note text",
		],
		exitCodes: [
			'1  index: no indexable file · find: nothing matched · show: only blank or dropped lines · eval: no item with an expected quote · a file changed during the build',
			'2  usage · no standard configured · a root or cache inside a git work tree · colliding ids · an unknown standard, file, --package or --about tag · eval: a gold line that is not an item (kind not one of the four), --effort not low, medium or high or without --packs, --packs outside a package with a dialecte installed, a --reports folder that does not exist',
		],
		example: 'dialecte standard find "data object" --limit 5',
	},
})
