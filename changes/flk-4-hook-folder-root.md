### Changed

- `handover run --rehearse` makes its hook's temporary folder (`dlt-hook-<random>`) in `DIALECTE_SCRATCH` when that is an absolute path short enough for a tool's socket under it (at most 56 bytes), else in the machine's short shared temporary folder as before; on Windows it stays the rehearsal folder's `.tmp`.
- `health` and `inbox` read rehearsal hook folders where the rehearsal makes them, and no longer read the shared short folder as a folder of earlier versions: with a short `DIALECTE_SCRATCH` they look only there (and in the system's temporary folder); a hook folder left in the shared short folder under another setting shows again once the variable is unset. `worktree prune` still reads that folder.
