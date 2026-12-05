import ast
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

class Source(BaseModel):
    code: str = Field(max_length=100_000)

def parse_python(code: str) -> dict:
    if not code.strip():
        raise ValueError("Source is empty.")
    tree = ast.parse(code)
    nodes, edges, diagnostics, functions, calls = {}, [], [], {}, []

    def edge(a, b, kind, label=None):
        edges.append({"id": f"e{len(edges)}", "from": a, "to": b, "kind": kind,
                      "label": label, "isBackEdge": False})

    def add(kind, label, parent, at=None, branch=None):
        if len(nodes) >= 500:
            raise ValueError("Graph exceeds 500 nodes.")
        nid = f"n{len(nodes)}"
        nodes[nid] = {"id": nid, "kind": kind, "label": label[:50], "parentId": parent,
                      "childIds": [], "depth": 0, "siblingIndex": 0, "siblingCount": 1,
                      "metadata": {"layer": 0, "branchCount": 0, "terminal": False,
                                   "unreachable": False, "calls": []}}
        if at is not None and hasattr(at, "lineno"):
            nodes[nid]["sourceLocation"] = {"line": at.lineno, "column": at.col_offset}
        if parent:
            edge(parent, nid, "branch" if branch else "contains", branch)
        return nid

    def walk(n, parent, branch=None):
        nid = None
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            nid = add("function", n.name, parent, n, branch)
            functions.setdefault(n.name, []).append(nid)
        elif isinstance(n, ast.ClassDef):
            nid = add("class", n.name, parent, n, branch)
        elif isinstance(n, ast.If):
            nid = add("conditional", "if " + ast.unparse(n.test), parent, n, branch)
        elif isinstance(n, (ast.For, ast.AsyncFor)):
            nid = add("loop", f"for {ast.unparse(n.target)} in {ast.unparse(n.iter)}", parent, n, branch)
        elif isinstance(n, ast.While):
            nid = add("loop", "while " + ast.unparse(n.test), parent, n, branch)
        elif isinstance(n, ast.Try):
            nid = add("try", "try", parent, n, branch)
        elif isinstance(n, ast.Return):
            nid = add("return", ast.unparse(n), parent, n, branch)
        here = nid or parent
        passed = None if nid else branch

        if isinstance(n, ast.Call):
            f = n.func
            name = f.id if isinstance(f, ast.Name) else getattr(f, "attr", None)
            if name:
                nodes[here]["metadata"]["calls"].append(name)
                is_self = isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id == "self"
                if isinstance(f, ast.Name) or is_self:
                    calls.append((here, name))

        for field, value in ast.iter_fields(n):
            target, label = here, passed
            if isinstance(n, ast.If):
                label = {"body": "true", "orelse": "false"}.get(field)
                is_elif = len(n.orelse) == 1 and isinstance(n.orelse[0], ast.If)
                if field == "orelse" and n.orelse and not is_elif:
                    target, label = add("else", "else", here, n.orelse[0], "false"), None
            elif isinstance(n, ast.Try):
                label = {"body": "try", "handlers": "except", "orelse": "else", "finalbody": "finally"}.get(field)
            for child in value if isinstance(value, list) else [value]:
                if isinstance(child, ast.AST):
                    walk(child, target, label)

    root = add("module", "module", None)
    for statement in tree.body:
        walk(statement, root)

    for source, name in calls:
        targets = functions.get(name, [])
        if len(targets) > 1:
            diagnostics.append(f"Ambiguous call not linked: {name}")
        elif targets:
            current, recursive = source, False
            while current:
                recursive = recursive or current == targets[0]
                current = nodes[current]["parentId"]
            kind = "recursion" if recursive else "call"
            edge(source, targets[0], kind, "recursion" if recursive else "calls")

    return {"nodes": nodes, "edges": edges, "diagnostics": diagnostics}

@app.post("/api/parse/python")
def parse_endpoint(source: Source):
    try:
        return parse_python(source.code)
    except SyntaxError as e:
        raise HTTPException(400, f"Python syntax error on line {e.lineno}: {e.msg}")
    except (ValueError, RecursionError) as e:
        raise HTTPException(400, str(e))