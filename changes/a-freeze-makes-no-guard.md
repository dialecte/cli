### Fixed

- Running the same `tdd red` twice gives the same answer: a green case the red left out, because a helper it reads had
  changed, is no longer refused when the same red runs again. At any other production it guards as before, and a helper
  back at the bytes of the case's green now counts as proven.
