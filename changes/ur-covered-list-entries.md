### Changed

- `dialecte rules` reads each entry of the covered-modules list as a package path (a leading `./` or a repeated `/` is cleaned) and reports one `unregistered-refusal` error on the list file, line 1, for an entry that names no file of the package (missing, a directory, outside the package, a `..` segment, absolute, empty, a trailing space), naming the entry as written. The valid entries still cover their modules. A change that only deletes a covered module is not judged, and an entry differing only in case passes on a case-insensitive file system and covers nothing there.
