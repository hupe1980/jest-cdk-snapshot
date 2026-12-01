import type { Stack } from "aws-cdk-lib";
import { toMatchSnapshot } from "jest-snapshot";
import { convertStack, type Options } from "./normalize";

export type { Options } from "./normalize";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace jest {
    interface Matchers<R> {
      toMatchCdkSnapshot(options?: Options): R;
    }
  }
}

export const toMatchCdkSnapshot = function (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  this: any,
  received: Stack,
  options: Options = {},
) {
  const matcher = toMatchSnapshot.bind(this);
  const { propertyMatchers, ...convertOptions } = options;

  const stack = convertStack(received, convertOptions, () =>
    expect.any(Object),
  );

  return propertyMatchers ? matcher(stack, propertyMatchers) : matcher(stack);
};

if (expect !== undefined) {
  expect.extend({ toMatchCdkSnapshot });
} else {
  console.error(
    "Unable to find Jest's global expect." +
      "\nPlease check you have added jest-cdk-snapshot correctly." +
      "\nSee https://github.com/hupe1980/jest-cdk-snapshot for help.",
  );
}
