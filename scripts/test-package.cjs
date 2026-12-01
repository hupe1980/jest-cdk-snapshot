const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "..");
const workspace = mkdtempSync(join(tmpdir(), "cdk-snapshot-package-"));
const npm = process.env.npm_execpath;

function run(script, args, cwd, overrides = {}, expectedExit = 0) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CI: "true", ...overrides },
  });
  assert.ifError(result.error);
  const output = result.stdout + result.stderr;
  assert.equal(
    result.status,
    expectedExit,
    `${script} ${args.join(" ")}\n${output}`,
  );
  return result;
}

const fixture = `
function makeStack() {
  const stack = new Stack(undefined, "SnapshotStack");
  const asset = process.env.TEST_ASSET;
  stack.addMetadata("StackMetadata", asset);
  const resource = new CfnResource(stack, "Function", {
    type: "AWS::Lambda::Function",
    properties: {
      Code: { S3Bucket: "assets", S3Key: asset },
      Description: process.env.TEST_DESCRIPTION,
      Runtime: "nodejs20.x",
    },
  });
  resource.addMetadata("ResourceMetadata", asset);
  return stack;
}

test("JSON with property matchers", () => {
  expect(makeStack()).toMatchCdkSnapshot({
    ignoreAssets: true,
    ignoreMetadata: true,
    propertyMatchers: {
      Resources: { Function: { Properties: { Runtime: expect.stringMatching(/^nodejs/) } } },
    },
  });
});

test("YAML with bootstrap fields", () => {
  expect(makeStack()).toMatchCdkSnapshot({
    yaml: true,
    ignoreAssets: true,
    ignoreMetadata: true,
    ignoreBootstrapVersion: false,
  });
});
`;

function testPackage(tarball, runnerSpec) {
  const runner = runnerSpec.split("@")[0];
  const isVitest = runner === "vitest";
  const consumer = join(workspace, runnerSpec);
  mkdirSync(consumer);
  writeFileSync(join(consumer, "package.json"), '{"private":true}\n');
  run(
    npm,
    [
      "install",
      "--no-audit",
      "--no-fund",
      tarball,
      runnerSpec,
      `aws-cdk-lib@${require("aws-cdk-lib/package.json").version}`,
      `constructs@${require("constructs/package.json").version}`,
      ...(isVitest ? ["@types/node@^22.12.0"] : []),
    ],
    consumer,
  );

  const lock = JSON.parse(
    readFileSync(join(consumer, "package-lock.json"), "utf8"),
  );
  const unexpected = isVitest
    ? /\/node_modules\/(jest|jest-snapshot)$/
    : /\/node_modules\/vitest$/;
  assert.ok(
    !Object.keys(lock.packages).some((path) => unexpected.test(`/${path}`)),
    `${runnerSpec} installed the other runner`,
  );

  const filename = isVitest ? "snapshot.test.mts" : "snapshot.test.js";
  const imports = isVitest
    ? `import { expect, test } from "vitest";
import { Stack, CfnResource } from "aws-cdk-lib";
import "jest-cdk-snapshot/vitest";`
    : `const { Stack, CfnResource } = require("aws-cdk-lib");
require("jest-cdk-snapshot");`;
  writeFileSync(join(consumer, filename), imports + fixture);

  if (isVitest) {
    run(
      join(root, "node_modules/typescript/bin/tsc"),
      [
        "--module",
        "node16",
        "--strict",
        "--skipLibCheck",
        "--noEmit",
        filename,
      ],
      consumer,
    );
  }

  const cli = join(
    consumer,
    "node_modules",
    isVitest ? "vitest/vitest.mjs" : "jest/bin/jest.js",
  );
  const testArgs = isVitest ? ["run", filename] : ["--runInBand", filename];
  const snapshot = join(consumer, "__snapshots__", `${filename}.snap`);
  const original = {
    TEST_ASSET: "old asset hash",
    TEST_DESCRIPTION: "original description",
  };
  const changed = {
    TEST_ASSET: "new asset hash",
    TEST_DESCRIPTION: "changed description",
  };

  run(cli, [...testArgs, "-u"], consumer, original);
  const created = readFileSync(snapshot, "utf8");
  const [json, yaml] = created.split(/exports\[`YAML/);
  assert.match(json, /Any<Object>/);
  assert.match(json, /StringMatching/);
  assert.doesNotMatch(json, /BootstrapVersion/);
  assert.match(yaml, /Any<Object>/);
  assert.match(yaml, /CheckBootstrapVersion/);
  assert.doesNotMatch(
    created,
    /[Ss]tackMetadata|[Rr]esourceMetadata|old asset hash/,
  );

  run(cli, testArgs, consumer, { ...original, TEST_ASSET: changed.TEST_ASSET });
  const mismatch = run(cli, testArgs, consumer, changed, 1);
  assert.match(mismatch.stdout + mismatch.stderr, /changed description/);
  assert.equal(readFileSync(snapshot, "utf8"), created);

  run(cli, [...testArgs, "-u"], consumer, changed);
  const updated = readFileSync(snapshot, "utf8");
  assert.match(updated, /changed description/);
  assert.doesNotMatch(updated, /original description|new asset hash/);
  run(cli, testArgs, consumer, changed);
  const { version } = lock.packages[`node_modules/${runner}`];
  console.log(
    `${runner}@${version}: isolated install, snapshot creation, comparison and update passed`,
  );
}

try {
  const { stdout } = run(
    npm,
    ["pack", "--ignore-scripts", "--json", "--pack-destination", workspace],
    root,
  );
  const tarball = join(workspace, JSON.parse(stdout)[0].filename);
  const runners = process.argv.slice(2);
  for (const runner of runners.length
    ? runners
    : [
        "jest@29.7.0",
        "vitest@4.1.3",
        "vitest@4.1",
        "vitest@5.0.0",
        "vitest@latest",
      ]) {
    testPackage(tarball, runner);
  }
} finally {
  rmSync(workspace, { recursive: true, force: true });
}
