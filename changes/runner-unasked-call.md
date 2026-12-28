### Added

- A station run on the agent ends as failed, with its own outcome `unasked-call` and exit 18, when a tool call completed that the agent never asked for. Reads, searches, thoughts and skill loads are exempt. The turn is cancelled at once; what the call did is not undone.
- The agent's own memory is turned off in a station run on the agent and in a `runner judge` session: a station's result must not depend on what one person's agent remembers. The print fallback passes no settings and is unchanged.
- In the frames of `runner attach --json`, a request answered by the runner's rule names its call (`toolCallId`).
- `runner judge` sessions are not watched for such calls: they have no Write, Edit or Bash, and they record and approve nothing.
