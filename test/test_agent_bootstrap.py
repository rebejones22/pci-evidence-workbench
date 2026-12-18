import contextlib
import copy
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("bootstrap", ROOT / "azure" / "portal" / "bootstrap-agents.py")
bootstrap = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bootstrap)
MANIFEST = json.loads((ROOT / "azure" / "portal" / "agent-definitions.json").read_text(encoding="utf-8"))
ENDPOINT = "https://sample.services.ai.azure.com/api/projects/sample"


class FakeFoundry:
    def __init__(self):
        self.agents = {}
        self.calls = []

    def request(self, method, path, payload=None):
        self.calls.append((method, path))
        name = path.split("/")[2]
        if method == "POST":
            version = str(int(self.agents.get(name, {}).get("version", "0")) + 1)
            self.agents[name] = {"version": version, "status": "active", "definition": copy.deepcopy(payload["definition"])}
            return {"version": version}
        if name not in self.agents:
            raise bootstrap.ApiError(404)
        return {"versions": {"latest": copy.deepcopy(self.agents[name])}}


class AgentBootstrapTests(unittest.TestCase):
    def test_creates_four_then_reuses_them_and_versions_only_changed_definitions(self):
        service = FakeFoundry()
        created = bootstrap.ensure_agents(MANIFEST, service.request)
        self.assertEqual(len(created), 4)
        self.assertTrue(all(result["action"] == "created" for result in created))
        service.agents[MANIFEST["agents"][0]["name"]]["definition"].pop("tools")
        service.calls.clear()
        reused = bootstrap.ensure_agents(MANIFEST, service.request)
        self.assertTrue(all(result["action"] == "reused" for result in reused))
        self.assertTrue(all(method == "GET" for method, _ in service.calls))
        changed = copy.deepcopy(MANIFEST)
        changed["agents"][0]["definition"]["instructions"] += "\nAdditional reviewed instruction."
        service.calls.clear()
        updated = bootstrap.ensure_agents(changed, service.request)
        self.assertEqual([result["action"] for result in updated], ["created", "reused", "reused", "reused"])
        self.assertEqual(updated[0]["version"], "2")
        self.assertEqual(sum(method == "POST" for method, _ in service.calls), 1)

    def test_inactive_agent_and_tool_enabled_manifest_fail_before_writes(self):
        service = FakeFoundry()
        bootstrap.ensure_agents(MANIFEST, service.request)
        service.agents[MANIFEST["agents"][0]["name"]]["status"] = "inactive"
        service.calls.clear()
        with self.assertRaisesRegex(RuntimeError, "inactive"):
            bootstrap.ensure_agents(MANIFEST, service.request)
        self.assertTrue(all(method == "GET" for method, _ in service.calls))
        invalid = copy.deepcopy(MANIFEST)
        invalid["agents"][3]["definition"]["tools"] = [{"type": "file_search"}]
        service.calls.clear()
        with self.assertRaisesRegex(ValueError, "tool-enabled"):
            bootstrap.ensure_agents(invalid, service.request)
        self.assertEqual(service.calls, [])

    def test_role_propagation_is_bounded_and_reads_can_retry(self):
        elapsed = [0]
        calls = []

        def wait(seconds):
            elapsed[0] += seconds

        def forbidden(request, timeout):
            calls.append(request.method)
            raise HTTPError(request.full_url, 403, "Forbidden", {}, None)

        api = bootstrap.FoundryApi(ENDPOINT, MANIFEST["apiVersion"], "not-a-real-token",
                                  opener=forbidden, sleep=wait, clock=lambda: elapsed[0])
        with contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(bootstrap.ApiError):
                api.request("POST", "/agents/sample/versions", {})
        self.assertEqual(elapsed[0], 600)
        self.assertEqual(len(calls), 61)

        attempts = [HTTPError(ENDPOINT, 503, "Unavailable", {}, None), io.BytesIO(b'{"ready":true}')]

        def recover(request, timeout):
            result = attempts.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        api = bootstrap.FoundryApi(ENDPOINT, MANIFEST["apiVersion"], "not-a-real-token",
                                  opener=recover, sleep=lambda _: None)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(api.request("GET", "/agents/sample"), {"ready": True})

    def test_explicit_permission_rejection_can_retry_but_ambiguous_writes_cannot(self):
        for error in (HTTPError(ENDPOINT, 503, "Unavailable", {}, None), URLError("connection lost")):
            calls = []

            def fail(request, timeout):
                calls.append(request.method)
                raise error

            api = bootstrap.FoundryApi(ENDPOINT, MANIFEST["apiVersion"], "not-a-real-token", opener=fail)
            with self.assertRaisesRegex(RuntimeError, "unknown"):
                api.request("POST", "/agents/sample/versions", {})
            self.assertEqual(calls, ["POST"])
        attempts = [HTTPError(ENDPOINT, 403, "Forbidden", {}, None), io.BytesIO(b'{"version":"1"}')]

        def recover(request, timeout):
            result = attempts.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        api = bootstrap.FoundryApi(ENDPOINT, MANIFEST["apiVersion"], "not-a-real-token",
                                  opener=recover, sleep=lambda _: None)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(api.request("POST", "/agents/sample/versions", {}), {"version": "1"})

    def test_confirmation_does_not_repeat_a_successful_write(self):
        service = FakeFoundry()
        missing_after_write = [True]

        def delayed(method, path, payload=None):
            if method == "GET" and service.agents and missing_after_write[0]:
                missing_after_write[0] = False
                raise bootstrap.ApiError(404)
            return service.request(method, path, payload)

        results = bootstrap.ensure_agents(MANIFEST, delayed, sleep=lambda _: None)
        self.assertEqual(len(results), 4)
        self.assertEqual(sum(method == "POST" for method, _ in service.calls), 4)
        broken = FakeFoundry()

        def wrong_definition(method, path, payload=None):
            result = broken.request(method, path, payload)
            if method == "POST":
                broken.agents[path.split("/")[2]]["definition"]["instructions"] = "Unexpected remote change"
            return result

        with self.assertRaisesRegex(RuntimeError, "not confirmed active"):
            bootstrap.ensure_agents(MANIFEST, wrong_definition, sleep=lambda _: None)
        self.assertEqual(sum(method == "POST" for method, _ in broken.calls), 1)

    def test_main_outputs_only_verified_versions_without_credentials(self):
        service = FakeFoundry()
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "outputs.json"
            captured = io.StringIO()
            with patch.dict(bootstrap.os.environ, {
                "AGENT_MANIFEST": json.dumps(MANIFEST), "PROJECT_ENDPOINT": ENDPOINT,
                "AZ_SCRIPTS_OUTPUT_PATH": str(output)
            }), patch.object(bootstrap.subprocess, "run", return_value=types.SimpleNamespace(stdout="never-print-this-token\n")), \
                    patch.object(bootstrap, "FoundryApi", return_value=service), contextlib.redirect_stdout(captured):
                bootstrap.main()
            self.assertEqual(len(json.loads(output.read_text())["agents"]), 4)
            self.assertNotIn("never-print-this-token", captured.getvalue() + output.read_text())
            output.unlink()
            with patch.dict(bootstrap.os.environ, {
                "AGENT_MANIFEST": json.dumps(MANIFEST), "PROJECT_ENDPOINT": ENDPOINT,
                "AZ_SCRIPTS_OUTPUT_PATH": str(output)
            }), patch.object(bootstrap.subprocess, "run", return_value=types.SimpleNamespace(stdout="never-print-this-token\n")), \
                    patch.object(bootstrap, "FoundryApi", return_value=service), \
                    patch.object(service, "request", side_effect=bootstrap.ApiError(401)):
                with self.assertRaises(bootstrap.ApiError):
                    bootstrap.main()
            self.assertFalse(output.exists())

    def test_non_foundry_endpoints_and_malformed_write_responses_fail_closed(self):
        for endpoint in ("http://sample.services.ai.azure.com/api/projects/sample",
                         "https://example.test/api/projects/sample", ENDPOINT + "?redirect=example.test"):
            with self.assertRaises(ValueError):
                bootstrap.FoundryApi(endpoint, MANIFEST["apiVersion"], "not-a-real-token")
        api = bootstrap.FoundryApi(ENDPOINT, MANIFEST["apiVersion"], "not-a-real-token",
                                  opener=lambda *_args, **_kwargs: io.BytesIO(b"invalid JSON"))
        with self.assertRaisesRegex(RuntimeError, "no write was retried"):
            api.request("POST", "/agents/sample/versions", {})


if __name__ == "__main__":
    unittest.main()
