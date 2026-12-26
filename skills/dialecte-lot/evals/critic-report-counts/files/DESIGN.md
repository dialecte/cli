# batch-read

## 1. Change

`readBatch` returns the records of a batch in the order of the request.

## 2. Cases

- B-1: an empty request -> an empty result
- B-2: two ids, one unknown -> the known record, then a miss
