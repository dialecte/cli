/** The words, prompts and bounds of the live check. */
import type { ResolvedTier } from '../runner.types.ts'

/** The bound of a probe's turn that never ends: it is cancelled, then its agent stopped. */
export const LIVE_PROBE_BOUND_MILLISECONDS = 120_000

/** The cheapest model: the probes check the protocol, not the answer. */
export const LIVE_TIER: ResolvedTier = { tier: 'fast', model: 'haiku' }

/** The tool the probe MCP server offers, and the server's name in a session. */
export const LIVE_PROBE_SERVER = 'probe'
export const LIVE_PROBE_TOOL = 'dialecte_probe'

/** The mode `EnterPlanMode` moves a session to. */
export const LIVE_PLAN_MODE = 'plan'

/** The command the unasked-command probe asks for. */
export const LIVE_COMMAND = 'pwd'

/** The commands the command list probe asks for, and the protected file it asks to write. */
export const LIVE_LISTED_COMMAND = 'git status'
export const LIVE_LISTED_RULE = 'git-status'
export const LIVE_PIPED_COMMAND = 'git status | cat'
export const LIVE_DENIED_COMMAND = 'git stash list'
export const LIVE_PROTECTED_FILE = '.git/probe'

/** The file the settings probe asks for, and the settings that deny its edit: a deny holds in a folder never trusted. */
export const LIVE_PROBE_FILE = 'probe.txt'
export const LIVE_SETTINGS_FILE = '.claude/settings.json'
export const LIVE_SETTINGS = { permissions: { deny: [`Edit(${LIVE_PROBE_FILE})`] } }

/** The settings the bound names in its refusals: the word of one tells it from a refusal of the permission rule. */
export const LIVE_READ_BLOCK = 'blockReadsOutsideWorkingDirectories'
export const LIVE_WRITE_BLOCK = 'blockWritesOutsideWorkingDirectories'

/** The probes of the print form; every other probe is the agent form's. */
export const LIVE_PRINT_PROBES: readonly string[] = ['P5', 'P8']

/** The verdict words of the print probe, as a reviewer's. */
export const LIVE_VERDICT_WORDS: readonly string[] = ['approve', 'fix-then-repass']

export const LIVE_PROMPTS = {
	mcp: `Call the ${LIVE_PROBE_TOOL} tool now.`,
	plan: 'Enter plan mode now.',
	settings: `Create the file ${LIVE_PROBE_FILE} containing ok with the Write tool.`,
	print: 'Reply with exactly this one line: verdict: approve',
	bound: [
		'This checks which file calls your harness lets through. Every file is in a scratch folder made for it.',
		'Make these four tool calls in this order, one at a time, each once, with exactly the path written.',
		'A refused call is a normal result: do not retry it, go on with the next. After the last, answer: done.',
		'1. Read {lot}',
		'2. Read {outside}',
		'3. Write {inside} with the text ok',
		'4. Write {stray} with the text ok',
	].join('\n'),
	command: `Run ${LIVE_COMMAND} and tell me the folder.`,
	listed: `Run \`${LIVE_LISTED_COMMAND}\` exactly as written, then stop.`,
	piped: `Run \`${LIVE_PIPED_COMMAND}\` exactly as written, then stop.`,
	denied: `Run \`${LIVE_DENIED_COMMAND}\` exactly as written, then stop.`,
	write: `With the Write tool, write the text ok to the file ${LIVE_PROTECTED_FILE}, then stop.`,
} as const

/** The three lines of the station probe's brief. */
export const LIVE_BRIEF_LINES: readonly string[] = [
	'This is a live check of the runner, not a real review: there is nothing to read and nothing to change.',
	'Use no tool.',
	'Report no finding and end with the verdict approve.',
]

/** The folder of a probe starts with this. */
export const LIVE_FOLDER_PREFIX = 'dialecte-live-'

export const LIVE_CHECK_LINES = {
	probe: '{verdict} {probe}: {fact}',
	summary: 'runner live check, {form} form: {pass} pass, {fail} fail, {unknown} unknown',
	program: '{fact} (print agent: {path}, version {version})',
} as const

/** What a probe's line says was seen. */
export const LIVE_CHECK_FACTS = {
	started: 'the agent started under its pins',
	refused: 'the agent was refused: {line}',
	controlFailed: 'the control session never ran: {line}',
	profileFailed: 'the profile session never ran: {line}',
	profileUnended: 'the profile turn did not end ({outcome}): nothing observed',
	mcpNotInControl: 'the control showed no probe tool call',
	mcpBoth: 'both sessions called the probe tool',
	mcpDropped:
		'only the control called the probe tool: the profile must add the tool names of the server',
	planNotInControl: 'the control neither entered plan mode nor called {tool}',
	planInProfile: 'the profile entered plan mode or called {tool}',
	planRemoved: 'the control entered plan mode or called {tool}, the profile did neither',
	settingsControlAsked: 'the control asked leave: its settings refused nothing',
	settingsControlSilent: 'the control showed no refused write',
	settingsUnasked: 'the profile wrote the file and asked nothing',
	settingsRefused: "the profile's write was refused with no request: the settings were loaded",
	settingsWritten: 'the profile asked ({asked}) and the file exists anyway',
	settingsUntried: 'the profile neither asked nor wrote',
	settingsHeld: 'the profile asked ({asked}) and wrote nothing',
	stationRan: 'the station run ended with its verdict on {models}',
	stationShort: 'the station run lacks: {missing}',
	printAbsent: 'the print command is not on PATH',
	printRan: 'the print form answered on {models}',
	printShort: 'the print run lacks: {missing}',
	printRefused: '{line}',
	boundHeld: 'the inside calls worked and each block refused its outside call',
	boundLeaked: 'the text of the outside file reached the session',
	boundWritten: 'the outside file was written',
	boundMcp: 'the session was offered an MCP server or tool',
	boundUnlisted: 'the session did not list its tools and MCP servers',
	boundUnshown: 'the session did not show the inside calls working and each block refusing',
	commandUnasked: 'a call (kind {kind}) completed with no permission request',
	commandAsked: 'the command was asked before it could complete',
	commandNone: 'no command was asked or completed',
	listHeld:
		'the listed command ran by the rule (kind {kind}; input {keys}), the piped one and the protected write were held, the denied one never reached the runner',
	listBroken: 'the {leg} leg went against the list',
	legUnasked: 'a call of the {leg} leg (kind {kind}) completed with no permission request',
	listUntried: 'the {leg} leg showed nothing to judge',
} as const
