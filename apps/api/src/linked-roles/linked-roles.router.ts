/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { parseCookie, stringifySetCookie } from "cookie";
import { ORPCError } from "@orpc/server";
import { getAuthorizeUrl } from "./discord-oauth.ts";
import { os } from "../orpc.ts";
import { randomBytes } from "node:crypto";

const STATE_COOKIE = "linked_roles_state";
const STATE_COOKIE_MAX_AGE_SECONDS = 300;

const page = (message: string) =>
  new Blob(
    [
      `<html>
  <head>
    <title>Statsify Linked Roles</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #1e1f22;
        color: #f2f3f5;
        font-family: system-ui, sans-serif;
        text-align: center;
      }

      p {
        max-width: 32rem;
        padding: 0 1.5rem;
        font-size: 1.25rem;
        line-height: 1.5;
      }
    </style>
  </head>
  <body>
    <p>${message}</p>
  </body>
</html>`,
    ],
    { type: "text/html; charset=utf-8" }
  );

const PAGES = {
  linked: page("Your Hypixel stats are linked. You can go back to Discord now."),
  unverified: page(
    "Link your Minecraft account with /verify in Discord first, then connect again."
  ),
  failed: page("Linking didn't work. Go back to Discord and try connecting again."),
};

export const linkedRolesRouter = os.linkedRoles.router({
  authorize: os.linkedRoles.authorize.handler(async ({ context }) => {
    if (!context.linkedRolesService.enabled) throw new ORPCError("NOT_FOUND");

    const state = randomBytes(16).toString("base64url");

    return {
      status: 302,
      headers: {
        location: await getAuthorizeUrl(state),
        "set-cookie": stateCookie(state, STATE_COOKIE_MAX_AGE_SECONDS),
      },
    };
  }),

  callback: os.linkedRoles.callback.handler(async ({ input: { query, headers }, context }) => {
    if (!context.linkedRolesService.enabled) throw new ORPCError("NOT_FOUND");

    const { code, state } = query;
    const isExpectedState = !!state && state === parseCookie(headers.cookie ?? "")[STATE_COOKIE];
    const result = code && isExpectedState ? await context.linkedRolesService.link(code) : "failed";

    return {
      headers: { "set-cookie": stateCookie("", 0) },
      body: PAGES[result],
    };
  }),
});

const stateCookie = (value: string, maxAge: number) =>
  stringifySetCookie({
    name: STATE_COOKIE,
    value,
    maxAge,
    path: "/linked-roles",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
  });
