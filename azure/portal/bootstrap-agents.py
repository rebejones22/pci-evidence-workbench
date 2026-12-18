import json
import os
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class ApiError(RuntimeError):
    def __init__(self, status):
        self.status = status
        super().__init__(f"Foundry returned HTTP {status}; inspect the deployment and selected project.")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def matches(actual, expected):
    if isinstance(expected, dict):
        if not isinstance(actual, dict):
            return False
        return all(
            (key == "tools" and value == [] and actual.get(key) is None)
            or (key in actual and matches(actual[key], value))
            for key, value in expected.items()
        )
    return actual == expected


class FoundryApi:
    def __init__(self, endpoint, api_version, token, *, opener=None, sleep=time.sleep, clock=time.monotonic):
        url = urlsplit(endpoint)
        if (url.scheme != "https" or not re.fullmatch(r"[a-z0-9-]+\.services\.ai\.azure\.com", url.hostname or "")
                or not re.fullmatch(r"/api/projects/[a-zA-Z0-9_-]+/?", url.path)
                or url.username or url.password or url.port or url.query or url.fragment):
            raise ValueError("Use a canonical HTTPS Foundry project endpoint in Azure public cloud.")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:-preview)?", api_version):
            raise ValueError("Invalid Foundry API version.")
        self.endpoint = endpoint.rstrip("/")
        self.api_version = api_version
        self.token = token
        self.open = opener or build_opener(NoRedirect()).open
        self.sleep = sleep
        self.clock = clock
        self.deadline = clock() + 600

    def request(self, method, path, payload=None):
        url = f"{self.endpoint}{path}?api-version={self.api_version}"
        request = Request(url, method=method, headers={
            "Authorization": f"Bearer {self.token}", "Content-Type": "application/json"
        }, data=None if payload is None else json.dumps(payload).encode("utf-8"))
        read_retries = 0
        while True:
            try:
                with self.open(request, timeout=30) as response:
                    try:
                        result = json.load(response)
                    except (ValueError, UnicodeError):
                        raise RuntimeError("Foundry returned invalid JSON. A write may have succeeded; no write was retried. Inspect agent versions before redeploying.") from None
                if not isinstance(result, dict):
                    raise RuntimeError("Foundry returned an invalid object; no successful setup was recorded.")
                return result
            except HTTPError as error:
                status = error.code
                error.close()
                if status == 403 and self.clock() + 10 <= self.deadline:
                    print("Waiting for project role propagation (HTTP 403).", flush=True)
                    self.sleep(10)
                    continue
                if method == "GET" and status in (429, 500, 502, 503, 504) and read_retries < 5:
                    read_retries += 1
                    print(f"Retrying a metadata read after HTTP {status}.", flush=True)
                    self.sleep(5)
                    continue
                if method != "GET" and status >= 500:
                    raise RuntimeError("Agent write outcome is unknown after a service error. No write was retried; inspect versions before redeploying.") from None
                raise ApiError(status) from None
            except (URLError, TimeoutError, OSError):
                if method == "GET" and read_retries < 5:
                    read_retries += 1
                    print("Retrying a metadata read after a transport failure.", flush=True)
                    self.sleep(5)
                    continue
                raise RuntimeError("Foundry transport failed. A write outcome may be unknown; no ambiguous write was retried. Inspect agent versions before redeploying.") from None


def ensure_agents(manifest, request, sleep=time.sleep):
    agents = manifest.get("agents")
    if not isinstance(agents, list) or len(agents) != 4:
        raise ValueError("The bootstrap requires exactly four reviewed prompt-agent definitions.")
    names = set()
    for agent in agents:
        if not isinstance(agent, dict):
            raise ValueError("Invalid agent manifest entry; no setup was started.")
        name = agent.get("name", "")
        definition = agent.get("definition", {})
        if (not isinstance(name, str) or not re.fullmatch(r"[a-z][a-z0-9-]{0,62}", name) or name in names
                or not isinstance(definition, dict)
                or definition.get("kind") != "prompt" or definition.get("tools") != []
                or not isinstance(definition.get("instructions"), str) or not definition["instructions"].strip()
                or not isinstance(definition.get("model"), str) or not definition["model"].strip()
                or not isinstance(agent.get("description"), str) or not agent["description"].strip()):
            raise ValueError("Invalid or tool-enabled agent definition; no setup was started.")
        names.add(name)
    results = []
    for agent in agents:
        path = f"/agents/{quote(agent['name'], safe='')}"
        try:
            current = request("GET", path)
        except ApiError as error:
            if error.status != 404:
                raise
            current = None
        if current is not None:
            latest = current.get("versions", {}).get("latest")
            if not isinstance(latest, dict) or latest.get("status") != "active":
                raise RuntimeError(f"{agent['name']} is inactive or has no usable latest version; review it before redeploying.")
            if matches(latest.get("definition"), agent["definition"]):
                version = latest.get("version")
                if not isinstance(version, str) or not re.fullmatch(r"[1-9]\d*", version):
                    raise RuntimeError("Foundry returned an invalid existing agent version.")
                results.append({"name": agent["name"], "version": version, "action": "reused"})
                continue
        created = request("POST", f"{path}/versions", {
            "definition": agent["definition"], "description": agent["description"]
        })
        version = created.get("version")
        if not isinstance(version, str) or not re.fullmatch(r"[1-9]\d*", version):
            raise RuntimeError("Agent creation returned no valid version; inspect the project before retrying.")
        for attempt in range(6):
            try:
                latest = request("GET", path).get("versions", {}).get("latest", {})
            except ApiError as error:
                if error.status != 404:
                    raise
                latest = {}
            if not isinstance(latest, dict):
                raise RuntimeError("Foundry returned an invalid latest version after creation.")
            if latest.get("version") == version and latest.get("status") == "active" and matches(latest.get("definition"), agent["definition"]):
                break
            if attempt == 5:
                raise RuntimeError(f"{agent['name']} was not confirmed active with the requested definition. No extra version was created.")
            sleep(5)
        results.append({"name": agent["name"], "version": version, "action": "created"})
    return results


def main():
    manifest = json.loads(os.environ["AGENT_MANIFEST"])
    try:
        command = subprocess.run(
            ["az", "account", "get-access-token", "--resource", "https://ai.azure.com",
             "--query", "accessToken", "--output", "tsv", "--only-show-errors"],
            check=True, capture_output=True, text=True, timeout=60
        )
    except (subprocess.SubprocessError, OSError):
        raise RuntimeError("Managed identity token acquisition failed; no credentials or agent writes were recorded.") from None
    token = command.stdout.strip()
    if not token:
        raise RuntimeError("Managed identity returned no access token.")
    api = FoundryApi(os.environ["PROJECT_ENDPOINT"], manifest["apiVersion"], token)
    results = ensure_agents(manifest, api.request)
    with open(os.environ["AZ_SCRIPTS_OUTPUT_PATH"], "w", encoding="utf-8") as output:
        json.dump({"agents": results}, output)
    for agent in results:
        print(f"{agent['name']}: version {agent['version']} ({agent['action']}).")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, ValueError, KeyError) as error:
        print(f"Agent setup failed: {error}", file=sys.stderr)
        sys.exit(1)
