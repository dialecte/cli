/** The usage faults of `dialecte runner`; `{verbs}`, `{word}`, `{verb}` and `{usage}` are filled. */
export const RUNNER_USAGE_FAULTS = {
	noVerb: 'runner: give a verb: {verbs}',
	unknownVerb: 'runner: {word} is not a runner verb: {verbs}',
	verbUsage: 'runner {verb} takes {usage}',
} as const

/** The lines `dialecte runner` prints besides its run and watch lines; each `{name}` is filled. */
export const RUNNER_LINES = {
	/** A station as a line names it: its lot, its name, and its step or round. */
	subject: '{lot} {station}{position}',
	step: ' step {step}',
	round: ' round {round}',
	started:
		'runner: {subject} started, run {run}, session {session} on {agentPin} (tier {tier}, model {model})',
	watch: 'runner: watch and answer with dialecte runner attach {session}',
	ended:
		'runner: {subject} ended {verdict}, exit {exit} ({reason}), run {run}: tokens {tokens} ({exactness}), model {model}, {seconds} s',
	noVerdict: 'no verdict',
	exact: 'exact',
	partial: 'partial',
	unsetModel: 'unset',
	/** What the ended line says of a token count or a model the run did not report. */
	unknown: 'unknown',
	refused: 'runner: refused: {line}',
	listLive: '{session} {agent} pid {pid} {subject} run {run}',
	listUnreachable: '{session} {agent} pid {pid} (relay not reachable: {why})',
	listNone: 'runner: no live session',
	listUnreadable: '! runner: {line}',
	attached: 'runner: attached to {session} ({subject}, run {run})',
	cut: 'runner: {count} earlier events cut',
	update: 'update {update}{text}',
	updateText: ': {text}',
	asked: 'permission {request} asked: {title}',
	answered: 'permission {request} {decision} by {by}',
	promptStarted: 'prompt {id} from {from} started',
	promptEnded: 'prompt {id} ended: {reason}',
	notice: 'notice {method}',
	exit: 'exit {code}',
	exitAlone: 'exit',
	sessionEnded: 'runner: session {session} ended: {reason}, exit {exit}',
	queued: 'runner: prompt {id} queued in {session}',
	cancelSent: 'runner: cancel sent to {session}',
	answerSent: 'runner: permission {request} answered {decision}',
	notPending: 'runner: permission {request} is not pending in {session}',
	stopping:
		'runner: stopping {session}: the station ends as stopped, and another client may load the session once it is closed',
	/** What a relay that closed had not yet given: the end of the run to a watcher, the answer to a frame. */
	beforeEnd: 'the run ended: attach again to replay what it holds',
	beforeAnswer: 'its answer',
	unsupportedRequest: 'unsupported request {method}',
	readerDropped: 'runner: a reader of the run failed and was dropped: {reason}',
	/** Said first when a run goes on in the print form, with the refusal that led to it and the print row's id. */
	printNotice:
		'! runner: {line}: running in print form ({id}): shell commands denied, tokens not exact',
	/** The route after a refusal the print form can answer: the agent is not installed or refused at start. */
	printRoute: 'runner: or run again with --fallback print',
	/** Said when the agent asks for its own sign-in and the print form was asked: it shares that sign-in. */
	printSignIn: "runner: the print form shares the agent's sign-in: no fallback",
} as const

/** The flag of `run` alone and the one value it takes. */
export const RUNNER_FALLBACK_FLAG = '--fallback'
export const RUNNER_FALLBACK_PRINT = 'print'

/** The flag every verb takes, and the prefix of any flag. */
export const RUNNER_JSON_FLAG = '--json'
export const RUNNER_FLAG_PREFIX = '--'

/** How many words each verb takes after its name. */
export const RUNNER_VERB_WORDS = {
	run: 1,
	list: 0,
	attach: 1,
	send: 2,
	cancel: 1,
	answer: 3,
	stop: 1,
	judge: 2,
} as const

/** The decisions `answer` takes. */
export const RUNNER_DECISIONS = ['allow', 'reject'] as const

/** How many characters of an update's text a watch line shows. */
export const RUNNER_UPDATE_TEXT_LIMIT = 120
