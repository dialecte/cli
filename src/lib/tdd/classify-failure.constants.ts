/**
 * A matcher whose name, or the first line of whose message, holds this is left undecided: a snapshot or screenshot
 * matcher also answers "no" when no reference exists yet or when the page never settles, which proves nothing about
 * the behaviour. The message counts too, the name being its author's choice.
 */
export const UNDECIDED_MATCHER_PATTERN = /snapshot|screenshot/i
