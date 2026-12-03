
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const inspector = fileURLToPath(
  new URL("./file-authorization.mjs", import.meta.url)
);

function fingerprint(filename) {
  return createHash("sha256")
    .update(fs.readFileSync(filename))
    .digest("hex");
}

function git(root, ...args) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
  });

  assert.equal(
    result.status,
    0,
    result.stderr || result.error?.message
  );

  return result.stdout.trim();
}

function createFixture(t, operations = [], prepare) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "file-authorization-test-")
  );

  t.after(() => {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    });
  });

  const root = path.join(directory, "repository");
  const hooks = path.join(directory, "empty-hooks");

  fs.mkdirSync(root);
  fs.mkdirSync(hooks);

  git(root, "init", "-b", "main");
  git(root, "config", "user.name", "Inspector Test");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "commit.gpgsign", "false");
  git(root, "config", "core.autocrlf", "false");
  git(root, "config", "core.hooksPath", hooks);

  function write(filename, content) {
    const location = path.join(root, filename);

    fs.mkdirSync(path.dirname(location), {
      recursive: true,
    });

    fs.writeFileSync(location, content);
  }

  function remove(filename) {
    fs.unlinkSync(path.join(root, filename));
  }

  function rename(from, to) {
    fs.renameSync(
      path.join(root, from),
      path.join(root, to)
    );
  }

  write("allowed.txt", "Original allowed content");
  write("protected.txt", "Original protected content");
  write(".gitignore", "ignored/\n");

  git(root, "add", ".");
  git(root, "commit", "-m", "Initial test checkpoint");

  const fixture = {
    root,
    write,
    remove,
    rename,
    git: (...args) => git(root, ...args),
  };

  if (prepare) prepare(fixture);

  const authorization = path.join(
    directory,
    "authorization.json"
  );

  const baseline = path.join(
    directory,
    "baseline.json"
  );

  fs.writeFileSync(
    authorization,
    JSON.stringify({
      patch: "TEST-PATCH",
      operations,
    })
  );

  const authorizationHash = fingerprint(authorization);

  function run(...args) {
    const result = spawnSync(
      process.execPath,
      [inspector, ...args],
      {
        cwd: root,
        encoding: "utf8",
      }
    );

    assert.ifError(result.error);
    assert.equal(result.signal, null);

    return {
      status: result.status,
      output: `${result.stdout}\n${result.stderr}`,
    };
  }

  const captured = run(
    "capture",
    authorization,
    authorizationHash,
    baseline
  );

  assert.equal(captured.status, 0, captured.output);
  assert.match(captured.output, /BASELINE CAPTURED/);

  const baselineHash = fingerprint(baseline);

  return {
    ...fixture,
    authorization,
    baseline,
    baselineHash,

    verify() {
      return run(
        "verify",
        authorization,
        authorizationHash,
        baseline,
        baselineHash
      );
    },

    run,
  };
}

function expectResult(result, status, message) {
  assert.equal(result.status, status, result.output);
  assert.match(result.output, message);
}

test("Accepts an authorized modification", (t) => {
  const f = createFixture(t, [
    { operation: "modify", path: "allowed.txt" },
  ]);

  f.write("allowed.txt", "Approved change");

  expectResult(f.verify(), 0, /AUTHORIZED.*MODIFY/);
});

test("Rejects an unauthorized modification", (t) => {
  const f = createFixture(t);

  f.write("protected.txt", "Unauthorized change");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*MODIFY/);
});

test("Accepts an authorized file creation", (t) => {
  const f = createFixture(t, [
    { operation: "create", path: "new.txt" },
  ]);

  f.write("new.txt", "Approved new file");

  expectResult(f.verify(), 0, /AUTHORIZED.*CREATE/);
});

test("Rejects an unauthorized file creation", (t) => {
  const f = createFixture(t);

  f.write("unexpected.txt", "Unauthorized new file");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*CREATE/);
});

test("Accepts an authorized file deletion", (t) => {
  const f = createFixture(t, [
    { operation: "delete", path: "allowed.txt" },
  ]);

  f.remove("allowed.txt");

  expectResult(f.verify(), 0, /AUTHORIZED.*DELETE/);
});

test("Rejects an unauthorized file deletion", (t) => {
  const f = createFixture(t);

  f.remove("protected.txt");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*DELETE/);
});

test("Accepts an authorized rename", (t) => {
  const f = createFixture(t, [
    {
      operation: "rename",
      from: "allowed.txt",
      to: "renamed.txt",
    },
  ]);

  f.rename("allowed.txt", "renamed.txt");

  expectResult(f.verify(), 0, /AUTHORIZED.*RENAME/);
});

test("Rejects an unauthorized rename", (t) => {
  const f = createFixture(t);

  f.rename("protected.txt", "renamed.txt");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*RENAME/);
});

test("Rejects a rename to the wrong destination", (t) => {
  const f = createFixture(t, [
    {
      operation: "rename",
      from: "allowed.txt",
      to: "approved.txt",
    },
  ]);

  f.rename("allowed.txt", "unapproved.txt");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*RENAME/);
});

test("Preserves existing unrelated modifications", (t) => {
  const f = createFixture(
    t,
    [{ operation: "modify", path: "allowed.txt" }],
    (fixture) => {
      fixture.write("protected.txt", "Existing change");
    }
  );

  f.write("allowed.txt", "Approved change");

  expectResult(f.verify(), 0, /Violations: 0/);
});

test("Rejects further changes to an already modified file", (t) => {
  const f = createFixture(t, [], (fixture) => {
    fixture.write("protected.txt", "Existing change");
  });

  f.write("protected.txt", "Additional unauthorized change");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*MODIFY/);
});

test("Preserves existing untracked files", (t) => {
  const f = createFixture(t, [], (fixture) => {
    fixture.write("existing.txt", "");
  });

  expectResult(f.verify(), 0, /Detected operations: 0/);
});

test("Rejects deletion of an existing untracked file", (t) => {
  const f = createFixture(t, [], (fixture) => {
    fixture.write("existing.txt", "");
  });

  f.remove("existing.txt");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*DELETE/);
});

test("Rejects deletion when only modification was approved", (t) => {
  const f = createFixture(t, [
    { operation: "modify", path: "allowed.txt" },
  ]);

  f.remove("allowed.txt");

  expectResult(f.verify(), 1, /UNAUTHORIZED.*DELETE/);
});

test("Blocks verification with a missing baseline", (t) => {
  const f = createFixture(t);

  fs.unlinkSync(f.baseline);

  expectResult(f.verify(), 2, /BLOCKED/);
});

test("Blocks verification with a modified baseline", (t) => {
  const f = createFixture(t);

  fs.appendFileSync(f.baseline, "\n");

  expectResult(f.verify(), 2, /fingerprint mismatch/);
});

test("Blocks verification with modified authorization", (t) => {
  const f = createFixture(t);

  fs.appendFileSync(f.authorization, "\n");

  expectResult(f.verify(), 2, /fingerprint mismatch/);
});

test("Blocks invalid authorization", (t) => {
  const f = createFixture(t);

  fs.writeFileSync(
    f.authorization,
    JSON.stringify({
      patch: "TEST-PATCH",
      operations: [
        { operation: "unknown", path: "allowed.txt" },
      ],
    })
  );

  const result = f.run(
    "verify",
    f.authorization,
    fingerprint(f.authorization),
    f.baseline,
    f.baselineHash
  );

  expectResult(result, 2, /Invalid authorized operation/);
});

test("Blocks unexpected branch changes", (t) => {
  const f = createFixture(t);

  f.git("checkout", "-b", "unexpected-branch");

  expectResult(f.verify(), 2, /branch or commit changed/);
});

test("Blocks unexpected commits", (t) => {
  const f = createFixture(t);

  f.git("commit", "--allow-empty", "-m", "Unexpected commit");

  expectResult(f.verify(), 2, /branch or commit changed/);
});

test("Blocks unexpected staged changes", (t) => {
  const f = createFixture(t);

  f.write("protected.txt", "Unauthorized staged change");
  f.git("add", "protected.txt");

  expectResult(f.verify(), 2, /staging or index changes/);
});

test("Preserves existing staged changes", (t) => {
  const f = createFixture(t, [], (fixture) => {
    fixture.write("protected.txt", "Existing staged change");
    fixture.git("add", "protected.txt");
  });

  expectResult(f.verify(), 0, /Detected operations: 0/);
});

test("Respects existing Git ignore boundaries", (t) => {
  const f = createFixture(t);

  f.write("ignored/generated.txt", "Generated content");

  expectResult(f.verify(), 0, /Detected operations: 0/);
});

test("Accepts an unchanged repository", (t) => {
  const f = createFixture(t);

  expectResult(f.verify(), 0, /Detected operations: 0/);
});