#!/usr/bin/env python3
from pathlib import Path
import sys


def schemas(directory):
    return {path.relative_to(directory): path for path in directory.rglob("*.schema.json")}


backend, ms = map(Path, sys.argv[1:])
sources = schemas(backend)
consumers = schemas(ms)
problems = []
if not sources or not consumers:
    problems.append("Os dois repositórios devem fornecer schemas de notificação.")
for name in sorted(sources.keys() - consumers.keys()):
    problems.append(f"Ausente no MS: {name}")
for name in sorted(consumers.keys() - sources.keys()):
    problems.append(f"Ausente no backend: {name}")
for name in sorted(sources.keys() & consumers.keys()):
    if sources[name].read_bytes() != consumers[name].read_bytes():
        problems.append(f"Conteúdo divergente: {name}")
if problems:
    sys.exit("\n".join(problems))
print(f"{len(sources)} schemas iguais nos dois repositórios")
