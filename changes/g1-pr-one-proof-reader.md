### Fixed

- The commit hook judges a closed case from the case hashes its `tdd` step read, as `tdd status` does, no longer from the test file's bytes: an accepted case no longer fails the commit as `unproven` after a comment or format edit of its test file with no tdd run since. A production edit still makes it `stale`. Status, green, red, the gate, the hook and a lot's carry read a case's proof from one function; no other output changes.
