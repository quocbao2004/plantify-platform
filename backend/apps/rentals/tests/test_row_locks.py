"""Khóa dòng kèm select_related phải ghi rõ of=("self",).

Postgres từ chối FOR UPDATE trên phía có thể rỗng của LEFT JOIN
("FOR UPDATE cannot be applied to the nullable side of an outer join"), còn SQLite
bỏ qua FOR UPDATE nên test khác không bắt được. Test này rà mã nguồn thay cho Postgres.
"""
import re
from pathlib import Path

from django.test import SimpleTestCase

APPS_DIR = Path(__file__).resolve().parents[2]
# select_for_update(...) rồi tới .select_related( trong cùng một chuỗi gọi (có thể xuống dòng).
LOCK_WITH_JOIN = re.compile(r"select_for_update\(([^)]*)\)\s*\.select_related\(")


class RowLockTests(SimpleTestCase):
    def test_locks_with_joins_only_lock_their_own_table(self):
        offenders = []
        for path in APPS_DIR.rglob("*.py"):
            if "tests" in path.parts or "migrations" in path.parts:
                continue
            source = path.read_text(encoding="utf-8")
            for match in LOCK_WITH_JOIN.finditer(source):
                if "of=" not in match.group(1):
                    line = source.count("\n", 0, match.start()) + 1
                    offenders.append(f"{path.relative_to(APPS_DIR)}:{line}")
        self.assertEqual(offenders, [], 'Thêm of=("self",) cho select_for_update kèm select_related')
