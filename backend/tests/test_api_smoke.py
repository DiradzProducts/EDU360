import os
import sys
import unittest
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["EDU360_TESTING"] = "1"

from fastapi.testclient import TestClient
import main as backend_main
from app.core.database import get_db


class _FakeResult:
    def __init__(self, rows=None):
        self._rows = rows or []

    def scalars(self):
        return self

    def all(self):
        return self._rows

    def first(self):
        return self._rows[0] if self._rows else None


class _FakeAsyncSession:
    async def execute(self, *args, **kwargs):
        return _FakeResult([])

    async def commit(self):
        return None


async def _override_get_db():
    yield _FakeAsyncSession()


class Edu360ApiSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        backend_main.app.dependency_overrides[get_db] = _override_get_db
        cls.client = TestClient(backend_main.app)

    @classmethod
    def tearDownClass(cls):
        backend_main.app.dependency_overrides.clear()

    def test_health_endpoint(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "healthy")

    def test_unauthenticated_admin_triage_blocked(self):
        res = self.client.get("/api/admin/triage")
        self.assertIn(res.status_code, (401, 403))

    def test_teacher_scope_rbac_and_fallback(self):
        res_anon = self.client.get("/api/teacher/me/scope")
        self.assertIn(res_anon.status_code, (401, 403))

        res_home = self.client.get(
            "/api/teacher/me/scope",
            headers={"X-User-Role": "teacher", "X-User-Id": "2"},
        )
        self.assertEqual(res_home.status_code, 200)
        self.assertTrue(res_home.json()["is_homeroom_teacher"])

        res_subj = self.client.get(
            "/api/teacher/me/scope",
            headers={"X-User-Role": "teacher", "X-User-Id": "12"},
        )
        self.assertEqual(res_subj.status_code, 200)
        self.assertFalse(res_subj.json()["is_homeroom_teacher"])

    def test_admin_triage_accessible_to_admin_role(self):
        res = self.client.get(
            "/api/admin/triage",
            headers={"X-User-Role": "admin", "X-User-Id": "1"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)


if __name__ == "__main__":
    unittest.main()
