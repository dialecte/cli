### Changed

- `dialecte tdd red` now refuses, naming the route, a case that reads through a namespace import (`import * as L`) a name a modified constants or types file lacks on the base, as it already did for a named import, instead of keeping a red the base cannot show. The names read are `L.X`, `L['X']` and destructured names; a namespace passed on whole counts every name the lot's file exports.
