import os
MAX = 30
def f(a, flag: bool, b=True, *, kw=False):
    try:
        x()
    except:
        pass
    try:
        x()
    except (Exception, ValueError) as e:
        y = 1
    try:
        x()
    except Exception:
        log(e)
    eval(s)
    subprocess.run(cmd, shell=True)
    f(t=5, 42)
    if a and b and c or d: pass
    g = lambda y: lambda z: lambda w: z

def _unused():
    pass

def _used():
    pass

_used()

@pytest.mark.skip(reason="x")
def test_a():
    time.sleep(1)
    assert x

def test_b():
    if x:
        pytest.skip("no")

@pytest.fixture
def test_data():
    return 1
