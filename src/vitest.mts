import type { Stack } from "aws-cdk-lib";
import { expect, Snapshots } from "vitest";
import { convertStack, type Options } from "./normalize.js";

export type { Options } from "./normalize.js";

declare module "vitest" {
  interface Matchers {
    toMatchCdkSnapshot(options?: Options): void;
  }
}

expect.extend({
  toMatchCdkSnapshot(received: Stack, options: Options = {}) {
    const { propertyMatchers, ...convertOptions } = options;
    const stack = convertStack(received, convertOptions, () =>
      expect.any(Object),
    );

    return propertyMatchers
      ? Snapshots.toMatchSnapshot.call(this, stack, propertyMatchers)
      : Snapshots.toMatchSnapshot.call(this, stack);
  },
});
