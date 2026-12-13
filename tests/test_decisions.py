# -*- coding: utf-8 -*-
"""결정기록 번호 — 중복이 없고, 참조가 실제 파일을 가리키는지.

번호가 겹치는 일이 세 번 있었다(002→100, 013~017→014~065, 019~021 두 벌).
여러 사람이 각자 브랜치에서 '다음 빈 번호'를 집으면 상대 것을 볼 수 없어 또 생긴다.
사람이 눈으로 막는 대신 CI 가 막는다.

구간: 기반 001~049 · 출장 050~099 · 홍보 100~149 · 화면 150~199 · 예측·지표 200~249 (CLAUDE.md)
"""
import os, re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from harness import test_name, ok, summary

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEC = os.path.join(ROOT, 'docs', 'decisions')
EXT = ('.md', '.js', '.py', '.html', '.css', '.sh', '.yml')
BANDS = [('기반', 1, 49), ('출장', 50, 99), ('홍보', 100, 149), ('화면', 150, 199), ('예측', 200, 249)]


def _records():
    out = {}
    for fn in sorted(os.listdir(DEC)):
        m = re.match(r'^(\d{3})-(.+)\.md$', fn)
        if m:
            out.setdefault(m.group(1), []).append(fn)
    return out


def _sources():
    for dp, dns, fns in os.walk(ROOT):
        dns[:] = [d for d in dns if d not in ('.git', 'node_modules', '__pycache__', '.github')]
        for fn in fns:
            if fn.endswith(EXT):
                yield os.path.join(dp, fn)


def _checks():
    fails = []
    recs = _records()
    if not recs:
        fails.append('결정기록을 하나도 찾지 못했다 — 경로가 바뀌었나')

    # 1) 번호 중복
    for num, fns in sorted(recs.items()):
        if len(fns) > 1:
            fails.append('번호 %s 가 %d개: %s — 나중에 올린 쪽이 자기 번호를 영역 구간의 빈 번호로 민다'
                         % (num, len(fns), ' · '.join(fns)))

    # 2) 구간 밖
    for num, fns in sorted(recs.items()):
        n = int(num)
        if not any(lo <= n <= hi for _, lo, hi in BANDS):
            fails.append('번호 %s(%s) 가 어느 구간에도 없다 — 구간: %s'
                         % (num, fns[0], ', '.join('%s %03d~%03d' % b for b in BANDS)))

    # 3) 참조가 없는 파일을 가리키는지
    known_files = {fn for fns in recs.values() for fn in fns}
    for path in _sources():
        rel = os.path.relpath(path, ROOT)
        try:
            text = open(path, encoding='utf-8').read()
        except (UnicodeDecodeError, OSError):
            continue
        for m in re.finditer(r'(?:docs/)?decisions/(\d{3})(?!\d)(-[^\s`"\')\]]*\.md)?', text):
            num, name = m.group(1), m.group(2)
            line = text[:m.start()].count('\n') + 1
            if name:
                if (num + name) not in known_files:
                    fails.append('%s:%d — %s 를 가리키는데 그런 파일이 없다' % (rel, line, num + name))
            elif num not in recs:
                fails.append('%s:%d — decisions/%s 를 가리키는데 그 번호의 기록이 없다' % (rel, line, num))
    return fails


def run():
    recs = _records()
    fails = _checks()

    test_name('번호 중복 없음')
    dup = [f for f in fails if '개:' in f]
    ok(not dup, ' / '.join(dup) if dup else '%d개 모두 번호가 하나씩' % len(recs))

    test_name('번호가 영역 구간 안')
    band = [f for f in fails if '구간에도 없다' in f]
    ok(not band, ' / '.join(band) if band else ', '.join('%s %03d~%03d' % b for b in BANDS))

    test_name('참조가 실제 파일을 가리킨다')
    ref = [f for f in fails if f not in dup and f not in band]
    ok(not ref, ('\n        ' + '\n        '.join(ref[:8])) if ref else '끊어진 참조 없음')

    return summary()


if __name__ == '__main__':
    sys.exit(0 if run() else 1)
