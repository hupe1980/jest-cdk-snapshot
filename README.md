# jest-cdk-snapshot

[![Build Status](https://github.com/hupe1980/jest-cdk-snapshot/workflows/Build/badge.svg)](https://github.com/hupe1980/jest-cdk-snapshot/workflows/Build/badge.svg)

> Jest and Vitest matcher for CDK CloudFormation snapshots.

## Install

```bash
npm i -D jest-cdk-snapshot
```

Install your test runner separately. Jest, `jest-snapshot`, and Vitest are optional peers. If your package manager does not expose Jest's copy of `jest-snapshot`, install it explicitly at the same version as Jest. Vitest users do not need either Jest package.

This package targets CDK v2. For CDK v1, use v1 of this library.

## Jest

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import 'jest-cdk-snapshot';

test('default setup', () => {
  const stack = new Stack();

  new Bucket(stack, 'Foo');

  expect(stack).toMatchCdkSnapshot();
});
```

## Vitest

Use Vitest `>=4.1.3`. The adapter uses the experimental [`Snapshots.toMatchSnapshot`](https://vitest.dev/guide/snapshot.html#custom-snapshot-matchers) API. CI tests 4.1.3, the latest 4.1 patch, 5.0.0, and the latest stable Vitest release. The peer range allows newer releases, but compatibility is not guaranteed until they pass these checks.

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { expect, test } from 'vitest';
import 'jest-cdk-snapshot/vitest';

test('default setup', () => {
  const stack = new Stack();
  new Bucket(stack, 'Foo');

  expect(stack).toMatchCdkSnapshot();
});
```

Import the adapter in your test or from a Vitest `setupFiles` module. It does not require `globals: true`. For TypeScript, use a module resolution mode that supports package exports, such as `bundler` or `nodenext`.

Both runners support the same matcher options. Vitest writes its own snapshot files and may format them differently from Jest. Run `vitest run -u` to create or update Vitest snapshots explicitly.

## Ignore Assets

```typescript
import * as path from 'path';
import { Stack } from 'aws-cdk-lib';
import { Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';

test('ignore assets', () => {
  const stack = new Stack();
  
  new Function(stack, 'Function', {
    code: Code.fromAsset(path.join(__dirname, 'fixtures', 'lambda')),
    runtime: Runtime.NODEJS_12_X,
    handler: 'index.handler'
  });

  expect(stack).toMatchCdkSnapshot({
    ignoreAssets: true,
  });
});

```

## Ignore CurrentVersions

With this enabled, hash-parts in Lambda's current version and in their references get masked.
So the snapshot test will not fail if the hash changes.
This is handy when you have concurrent pull requests that change hash.

```typescript
import * as path from 'path';
import { Stack } from 'aws-cdk-lib';
import { Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';

test('ignore current version', () => {
  const stack = new Stack();
  
  new Function(stack, 'Function', {
    code: Code.fromAsset(path.join(__dirname, 'fixtures', 'lambda')),
    runtime: Runtime.NODEJS_12_X,
    handler: 'index.handler'
  });

  expect(stack).toMatchCdkSnapshot({
      ignoreCurrentVersion: true,
  });
});
```

## Use YAML as snapshot format

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import 'jest-cdk-snapshot';

test('default setup', () => {
  const stack = new Stack();
  new Bucket(stack, 'Foo');

  expect(stack).toMatchCdkSnapshot({ yaml: true });
});
```

## Show CDK bootstrap versions

CDK v2 includes bootstrap versions in CloudFormation template.
These fields are generally not interesting, so ignored by default.
To include these fields in snapshots, set `ignoreBootstrapVersion: false` explicitly.

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import 'jest-cdk-snapshot';

test('default setup', () => {
  const stack = new Stack();
  new Bucket(stack, 'Foo');

  expect(stack).toMatchCdkSnapshot({ ignoreBootstrapVersion: false });
});
```

## Match only resources of given types/keys

If you only want to test certain parts of your stack, jest-cdk-snapshot offers the possibility to create a subset for specific types. Snapshots are created only for this subset.

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { Topic } from 'aws-cdk-lib/aws-sns';
import 'jest-cdk-snapshot';

test('subsetResourceTypes', () => {
  const stack = new Stack();
  new Bucket(stack, 'Ignore');

  new Topic(stack, 'Topic');

  expect(stack).toMatchCdkSnapshot({
    subsetResourceTypes: ['AWS::SNS::Topic']
  });
});

test('subsetResourceKeys', () => {
  const stack = new Stack();
  new Bucket(stack, 'Ignore');

  new Topic(stack, 'Topic'); // => TopicBFC7AF6E

  expect(stack).toMatchCdkSnapshot({
    subsetResourceKeys: ['TopicBFC7AF6E'],
  });
});
```

### PropertyMatchers

Often there are fields in the stack you want to snapshot which are generated (like Artifact hashes). If you try to snapshot these stacks, they will force the snapshot to fail on every run. For these cases, jest-cdk-snapshot allows providing an asymmetric matcher for any property. These matchers are checked before the snapshot is written or tested, and then saved to the snapshot file instead of the received value. Any given value that is not a matcher will be checked exactly and saved to the snapshot:

```typescript
import { Stack } from 'aws-cdk-lib';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import 'jest-cdk-snapshot';

test('propertyMatchers', () => {
  const stack = new Stack();
  new Bucket(stack, 'Random', {
    websiteIndexDocument: 'test.html',
    bucketName: `random${Math.floor(Math.random() * 20)}name`
  });

  expect(stack).toMatchCdkSnapshot({
    propertyMatchers: {
      Resources: {
        RandomF1C596BC: {
          Properties: {
            BucketName: expect.any(String), // matcher
            WebsiteConfiguration: {
              IndexDocument: 'test.html' // given value
            }
          }
        }
      }
    }
  });
});
```

## Ignore Metadata

With this enabled CloudFormation metadata both on Stack and Resource level will be ignored.
Metadata is often added by Aspects or other libraries.

```typescript
import { Stack } from 'aws-cdk-lib/core';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import 'jest-cdk-snapshot';

test('default setup', () => {
  const stack = new Stack();

  new Bucket(stack, 'Foo');

  expect(stack).toMatchCdkSnapshot({
    ignoreMetadata: true,
  });
});
```

## Ignore Resource Tags

With this enabled, tags on all resources that have tags configured are ignored.
This can be useful in situations where tags contain changing informatione like the commit or a pipeline id.

```typescript
  expect(stack).toMatchCdkSnapshot({
    ignoreTags: true,
  });
```

## Ignore Pipeline Assets

With this enabled, pipeline cdk assets will get predictable paths and publish IDs

```typescript
import { Stack, Stage, Tags } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';
import * as path from 'path';
import 'jest-cdk-snapshot';
import { CodePipeline, CodePipelineSource, ShellStep } from 'aws-cdk-lib/pipelines';

test('pipeline cdk-assets should be ignored', () => {
  const stack = new Stack();

  const pipeline = new CodePipeline(stack, 'CodePipeline', {
    synth: new ShellStep('Synth', {
      input: CodePipelineSource.connection('owner/repo', 'main', {
        connectionArn: 'arn',
      }),
      commands: ['npm install', 'npm run build'],
    }),
  });

  // Add a dummy stage to trigger asset publishing
  class AppStage extends Stage {
    constructor(scope: Construct, id: string) {
      super(scope, id);

      const innerStack = new Stack(this, 'InnerStack');
      new Function(innerStack, 'Function', {
        code: Code.fromAsset(path.join(__dirname, 'fixtures', 'lambda')),
        runtime: Runtime.NODEJS_20_X,
        handler: 'index.handler',
      });
    }
  }

  pipeline.addStage(new AppStage(stack, 'AppStage'));
  expect(stack).toMatchCdkSnapshot({
    ignorePipelineAssets: true,
  });
}); 
```

This will result in:

```json
"build": {
  "commands": [
    "cdk-assets --path \"<assembly-Default-AppStage>\" --verbose publish \"current_account-current_region\""
  ]
}
```

## License

[MIT](LICENSE)
