### Fixed

- A `tdd red` at production put back exited 1 even when every case it flagged kept an earlier red that still counts, so the lot status said the red was not proved. Such a run now exits 0 and says the earlier red counts; a case with no such red still fails the run.
