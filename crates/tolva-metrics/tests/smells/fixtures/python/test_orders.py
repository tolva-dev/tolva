import time

import pytest


def test_loads():
    assert load("a") == []


@pytest.mark.skip(reason="slow")
def test_slow():
    time.sleep(2)
    assert True


def test_runs():
    if flaky:
        return
    load("b")


@pytest.fixture
def test_data():
    return {"a": 1}


class TestOrders:
    def test_method(self):
        self.assertEqual(1, 1)

    def test_skips(self):
        self.skipTest("later")
