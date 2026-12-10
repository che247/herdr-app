"""Check executable routing without connecting to or modifying live terminals."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


class ScriptEnvironmentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.user = Path(self.temp.name) / "Windows User"
        self.home = self.user / ".config/herdr-app"
        (self.home / "scripts").mkdir(parents=True)
        for name in ("with-herdr", "herdr-env.bash"):
            shutil.copyfile(SCRIPTS / name, self.home / "scripts" / name)
        self.native_core = Path(self.temp.name) / "bin/hc"
        self.app = self.user / "AppData/Local/Programs/herdr-app/herdr-app.exe"
        self.windows_core = self.user / "AppData/Local/Programs/herdr-core/hc.exe"
        for path in (self.native_core, self.app, self.windows_core):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("#!/bin/sh\nexit 0\n")
            path.chmod(0o755)
        self.env = {k: v for k, v in os.environ.items()
                    if k not in ("HERDR_APP_HOME", "HERDR_APP_BIN", "HC_BIN", "WSL_DISTRO_NAME")}
        self.env["PATH"] = str(self.native_core.parent) + ":" + self.env["PATH"]
        self.settings = self.home / "settings.json"

    def configured(self, settings, extra=None):
        self.settings.write_text(json.dumps(settings))
        env = dict(self.env, **(extra or {}))
        result = subprocess.run(
            ["bash", str(self.home / "scripts/with-herdr"), "python3", "-c",
             "import os,json; print(json.dumps({k:os.environ[k] for k in "
             "['HERDR_APP_HOME','HERDR_APP_BIN','HC_BIN']}))"],
            env=env, capture_output=True, text=True, check=True,
        )
        return json.loads(result.stdout)

    def test_native_wsl_with_or_without_wsl_variable(self):
        for extra in ({}, {"WSL_DISTRO_NAME": "rocky9"}):
            with self.subTest(extra=extra):
                result = self.configured({"wsl": "rocky9"}, extra)
                self.assertEqual(result, {
                    "HERDR_APP_HOME": str(self.home),
                    "HERDR_APP_BIN": str(self.app),
                    "HC_BIN": str(self.native_core),
                })

    def test_windows_core_when_native_wsl_disabled(self):
        result = self.configured({})
        self.assertEqual(result["HC_BIN"], str(self.windows_core))

    def test_explicit_binary_overrides_are_preserved(self):
        result = self.configured({"wsl": "rocky9"}, {
            "HC_BIN": str(self.windows_core), "HERDR_APP_BIN": str(self.native_core),
        })
        self.assertEqual(result["HC_BIN"], str(self.windows_core))
        self.assertEqual(result["HERDR_APP_BIN"], str(self.native_core))


if __name__ == "__main__":
    unittest.main()
