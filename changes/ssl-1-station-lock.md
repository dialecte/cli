### Fixed

- `dialecte lot station <id> start|end` now reads the lot, decides and appends under one station lock (`station.lock` in the lot folder), so two calls racing on one lot no longer decide from the same records: they could open two stations of one kind or end one run twice. The second call waits for the first, then answers on what it wrote; after 10 s it is refused, naming the holder, with exit 1 and nothing written. What an end says stays open is read in the same hold.
