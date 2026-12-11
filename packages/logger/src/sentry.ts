/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { config } from "@statsify/config";
import type { NodeOptions } from "@sentry/node";

type SentryApp<
  Suffix extends string,
  Key = Parameters<typeof config>[0],
> = Key extends `sentry.${infer App}${Suffix}` ? App : never;

const INTERACTION_TOKEN = /(?<=\/(?:interactions|webhooks)\/\d+\/)[^/?]+/;

const redactInteractionToken = (url: string) => url.replace(INTERACTION_TOKEN, "[token]");

export const redactInteractionTokens: Pick<NodeOptions, "beforeSendSpan" | "beforeBreadcrumb"> = {
  beforeSendSpan: (span) => {
    for (const key of ["url.full", "url.path"]) {
      const value = span.attributes[key];
      if (typeof value === "string") span.attributes[key] = redactInteractionToken(value);
    }

    return span;
  },
  beforeBreadcrumb: (breadcrumb) => {
    const { data } = breadcrumb;
    if (typeof data?.url === "string") data.url = redactInteractionToken(data.url);
    return breadcrumb;
  },
};

export const sentryOptions = async (app: SentryApp<"Dsn">) => {
  const dsn = (await config(`sentry.${app}Dsn`, { required: false })) ?? process.env.SENTRY_DSN;

  return {
    dsn,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { deny: ["ip", "forwarded"] } },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    tracesSampleRate: dsn
      ? await config(`sentry.${app}TracesSampleRate`, { default: 0.25 })
      : undefined,
    environment: await config("environment"),
  } satisfies NodeOptions;
};

export const profilingOptions = async (app: SentryApp<"ProfileSessionSampleRate">) =>
  ({
    profileSessionSampleRate: await config(`sentry.${app}ProfileSessionSampleRate`, {
      default: 1,
    }),
    profileLifecycle: "trace",
  }) satisfies NodeOptions;

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("redactInteractionToken", () => {
    it("should redact the token from callback and webhook urls", () => {
      expect(
        redactInteractionToken(
          "https://discord.com/api/v10/interactions/123/abc.DEF-ghi/callback?with_response=true"
        )
      ).toBe("https://discord.com/api/v10/interactions/123/[token]/callback?with_response=true");
      expect(redactInteractionToken("/api/v10/webhooks/456/abc.DEF-ghi/messages/@original")).toBe(
        "/api/v10/webhooks/456/[token]/messages/@original"
      );
      expect(redactInteractionToken("/api/v10/channels/789/messages")).toBe(
        "/api/v10/channels/789/messages"
      );
    });
  });
}
