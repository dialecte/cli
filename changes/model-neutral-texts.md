### Fixed

- The change request body lists each review verdict by its station and round only (`- reviewer round 2: approve`), never the vendor or model that gave it.
- `lot land` refuses, before anything is pushed, a commit message line or a `changes/` entry line naming a model of the tier map or a vendor or model recorded on the lot's stations, and the rendered title or body (above the kept part) the same; `lot describe` and `lot approve` refuse to send such a title or body. The refusal names where and the name: whole words, case ignored.
