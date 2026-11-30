### Fixed

- Appending an orchestrator event whose id is already in `log.jsonl` with the same content (the keys of `facts` in any order, arrays in order) no longer adds a second record: it only renders `STATE.md` again, so a retry after a failed `STATE.md` write is safe. The same id with other content is refused with the new fault code `event-id-conflict` (field `id`), checked after `event-invalid` and before the line limit, writing nothing.
