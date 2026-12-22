/** Note: a changed-only step the gate cannot rebase onto the lot base runs as written; its run is never the lot's gate. */
export const UNCOMMITTED_ONLY_NOTE =
	"measured the uncommitted work only (its command takes no base): never the lot's gate"

/** Note: the tdd step of a review throwaway judges its own uncommitted work only. */
export const THROWAWAY_TDD_NOTE =
	"uncommitted work only: a review throwaway; the lot's own worktree measures the lot"
