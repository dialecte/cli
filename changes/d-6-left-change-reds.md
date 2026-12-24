### Fixed

- A red whose test file left the lot's change (a new file deleted, a file restored to the base's text, a base file deleted, a file renamed with no `lot moved` entry, or a file the package's test globs no longer match) is no longer dropped without a line. The gate's tdd step, `dialecte tdd green`, `tdd status` and the commit hook refuse each such case with a `left-change` line naming both routes: restore the file as its red froze it, record its new name with `lot moved` and run `tdd red`, or a person retires it with `lot gone`. `tdd green` with no test file in the change refuses the same lines instead of only saying no test file is new or changed.
- A `lot moved` entry is read the same way by the gate's note, `tdd green` and `tdd status`: an entry whose source holds a red that nothing carries is no longer called unused (the red is refused with the `lot moved` route), and an entry whose target earned its own red at its current call is `superseded`: no note and no refusal, and `tdd status` and the gate print `superseded  <from>  retired through <to>`.

### Changed

- A lot already holding a red whose file has left its change (an orphan red) fails its next gate with the `left-change` line. The route is `lot gone` (a person retires the red) or restoring the file as the red froze it.
