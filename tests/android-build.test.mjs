import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const app = readFileSync(new URL("../app.json", import.meta.url), "utf8");
const { android } = JSON.parse(app).expo;
const script = fileURLToPath(
  new URL("../scripts/prepare-android-build.mjs", import.meta.url)
);

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "quoteme-android-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, "app.json"), app);
  const target = join(cwd, android.googleServicesFile);
  const source = join(cwd, "build-environment-file");
  const run = (file = source, platform = "android") =>
    spawnSync(process.execPath, [script], {
      cwd,
      env: { EAS_BUILD_PLATFORM: platform, GOOGLE_SERVICES_JSON: file },
      encoding: "utf8",
    });
  return { source, target, run };
}

function firebase(packageName) {
  return JSON.stringify({
    client: [
      { client_info: { android_client_info: { package_name: packageName } } },
    ],
  });
}

test("Android builds accept a matching Firebase client without replacing a local file", (t) => {
  const { source, target, run } = fixture(t);
  const data = firebase(android.package);
  writeFileSync(source, data);
  assert.equal(run().status, 0);
  assert.equal(readFileSync(target, "utf8"), data);
  assert.equal(run("").status, 0);
  writeFileSync(source, data + "\n");
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(target, "utf8"), data);
});

test("missing, malformed and mismatched Firebase files fail without exposing their contents or path", (t) => {
  const { source, target, run } = fixture(t);
  for (const data of [null, "invalid-json-input", firebase("other.app")]) {
    if (data) writeFileSync(source, data);
    const result = run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Firebase/);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /build-environment-file|invalid-json-input|other\.app/
    );
    assert.equal(existsSync(target), false);
  }
});

test("non-Android builds skip Firebase preparation", (t) => {
  const { target, run } = fixture(t);
  assert.equal(run("", "ios").status, 0);
  assert.equal(existsSync(target), false);
});
