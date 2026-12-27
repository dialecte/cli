/**
 * The conftests of the scratch pytest packages of the subtest tests. pytest 9 holds the `subtests` fixture; a python
 * with pytest 8 has none, so the conftest defines one, only then, making and logging a report per block as
 * `_pytest/subtests.py` does.
 */

/** A `subtests` fixture for a pytest that has none. */
export const SUBTESTS_CONFTEST_TEXT = [
	'import time',
	'',
	'import pytest',
	'',
	'',
	'class Block:',
	'    def __init__(self, item):',
	'        self.item = item',
	'',
	'    def __enter__(self):',
	'        self.start = time.time()',
	'',
	'    def __exit__(self, kind, error, traceback):',
	'        excinfo = None if error is None else pytest.ExceptionInfo.from_exc_info((kind, error, traceback))',
	'        stop = time.time()',
	'        call = pytest.CallInfo(None, excinfo, self.start, stop, stop - self.start, "call", _ispytest=True)',
	'        report = self.item.ihook.pytest_runtest_makereport(item=self.item, call=call)',
	'        self.item.ihook.pytest_runtest_logreport(report=report)',
	'        return True',
	'',
	'',
	'class Blocks:',
	'    def __init__(self, item):',
	'        self.item = item',
	'',
	'    def test(self):',
	'        return Block(self.item)',
	'',
	'',
	'if not hasattr(pytest, "Subtests"):',
	'',
	'    @pytest.fixture',
	'    def subtests(request):',
	'        return Blocks(request.node)',
	'',
].join('\n')

/** The same, running a case marked `again` a second time, the first attempt's case reports not logged. */
export const RERUN_CONFTEST_TEXT = [
	SUBTESTS_CONFTEST_TEXT,
	'',
	'from _pytest.runner import runtestprotocol',
	'',
	'',
	'@pytest.hookimpl(tryfirst=True)',
	'def pytest_runtest_protocol(item, nextitem):',
	'    if item.get_closest_marker("again") is None:',
	'        return None',
	'    runtestprotocol(item, nextitem=nextitem, log=False)',
	'    runtestprotocol(item, nextitem=nextitem)',
	'    return True',
	'',
].join('\n')
