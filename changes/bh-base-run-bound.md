### Fixed

- The base run of `tdd red` (a revised case, a ran-green case judged on the lot base, a moved or carried case) no longer waits forever on a looping test: it is bounded by the longer of 2 minutes and 5 times the red run's own time, never more than 30 minutes for each runner's run. Past the bound its processes are killed and every case of that base run is refused, naming the bound and the way out (bound the test itself with an assertion limit, then run `tdd red` again). Such a refusal is never base evidence for `lot accept`.
