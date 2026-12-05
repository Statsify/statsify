/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Query,
  Redirect,
  Req,
  Res,
} from "@nestjs/common";
import { LinkedRolesService } from "./linked-roles.service.js";
import { Logger } from "@statsify/logger";
import { exchangeCode, getAuthorizeUrl } from "./discord-oauth.js";
import { randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

const STATE_COOKIE = "linked_roles_state";

const page = (message: string) => `<html>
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
</html>`;

const PAGES = {
  linked: page("Your Hypixel stats are linked. You can go back to Discord now."),
  unverified: page(
    "Link your Minecraft account with /verify in Discord first, then connect again."
  ),
  failed: page("Linking didn't work. Go back to Discord and try connecting again."),
};

// The Developer Portal's Linked Roles Verification URL points here
@Controller("/linked-roles")
export class LinkedRolesController {
  private readonly logger = new Logger("LinkedRolesController");

  private readonly linkedRolesService: LinkedRolesService;

  constructor(linkedRolesService: LinkedRolesService) {
    this.linkedRolesService = linkedRolesService;
  }

  @Get()
  @Redirect()
  authorize(@Res({ passthrough: true }) reply: FastifyReply) {
    if (!this.linkedRolesService.enabled) throw new NotFoundException();

    const state = randomBytes(16).toString("base64url");
    reply.header("set-cookie", stateCookie(state, 300));

    return { url: getAuthorizeUrl(state) };
  }

  @Get("/callback")
  @Header("content-type", "text/html; charset=utf-8")
  async callback(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Query("code") code?: string,
    @Query("state") state?: string
  ) {
    if (!this.linkedRolesService.enabled) throw new NotFoundException();

    const expectedState = readCookie(request, STATE_COOKIE);
    reply.header("set-cookie", stateCookie("", 0));

    if (!code || !state || state !== expectedState) return PAGES.failed;

    try {
      const tokens = await exchangeCode(code);
      if (!tokens) return PAGES.failed;

      const connection = await this.linkedRolesService.connect(tokens);
      if (!connection) return PAGES.unverified;

      const pushed = await this.linkedRolesService.pushLatest(connection);
      return pushed ? PAGES.linked : PAGES.failed;
    } catch (error) {
      this.logger.error(error);
      return PAGES.failed;
    }
  }
}

const stateCookie = (value: string, maxAge: number) =>
  `${STATE_COOKIE}=${value}; Max-Age=${maxAge}; Path=/linked-roles; HttpOnly; Secure; SameSite=Lax`;

const readCookie = (request: FastifyRequest, name: string) =>
  request.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim().split("="))
    .find(([key]) => key === name)?.[1];
