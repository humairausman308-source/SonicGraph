import pytest
from main import parse_python

def test_structures_and_recursion():
    code = """
class A:
    pass
def f(n):
    for i in range(n):
        while i:
            break
    try:
        pass
    except Exception:
        pass
    if n:
        return f(n - 1)
    else:
        return 0
"""
    g = parse_python(code)
    kinds = {n["kind"] for n in g["nodes"].values()}
    assert {"class", "function", "loop", "try", "conditional", "else", "return"} <= kinds
    assert any(e["kind"] == "recursion" for e in g["edges"])

def test_invalid_syntax():
    with pytest.raises(SyntaxError):
        parse_python("def (")