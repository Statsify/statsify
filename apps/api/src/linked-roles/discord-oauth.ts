/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  OAuth2Routes,
  OAuth2Scopes,
  type RESTPostOAuth2AccessTokenResult,
  RouteBases,
} from "discord-api-types/v10";
import { config } from "@statsify/config";

export const DISCORD_REQUEST_TIMEOUT = 10_000;

export const applicationId = await config("discordBot.applicationId", {
  required: false,
});
export const clientSecret = await config("linkedRoles.clientSecret", {
  required: false,
});
export const redirectUri = await config("linkedRoles.redirectUri", {
  required: false,
});

export const getAuthorizeUrl = (state: string) => {
  const params = new URLSearchParams({
    client_id: applicationId!,
    redirect_uri: redirectUri!,
    response_type: "code",
    scope: `${OAuth2Scopes.Identify} ${OAuth2Scopes.RoleConnectionsWrite}`,
    state,
  });

  return `${OAuth2Routes.authorizationURL}?${params}`;
};

export const exchangeCode = (code: string) =>
  requestTokens({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri!,
  });

export const refreshTokens = (refreshToken: string) =>
  requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken });

export const revokeToken = async (token: string) => {
  const response = await oauthRequest(OAuth2Routes.tokenRevocationURL, { token });

  if (!response.ok) throw new Error(`Discord token revoke failed with ${response.status}`);
};

export const discordRequest = async (
  method: "GET" | "PUT" | "DELETE",
  path: string,
  accessToken: string,
  body?: string
) => {
  const response = await fetch(`${RouteBases.api}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body,
    signal: AbortSignal.timeout(DISCORD_REQUEST_TIMEOUT),
  });

  if (!response.ok) throw new DiscordRequestError(method, path, response.status);

  return response;
};

export class DiscordRequestError extends Error {
  readonly status: number;

  constructor(method: string, path: string, status: number) {
    super(`Discord ${method} ${path} failed with ${status}`);
    this.status = status;
  }
}

const requestTokens = async (
  grant: Record<string, string>
): Promise<RESTPostOAuth2AccessTokenResult | undefined> => {
  const response = await oauthRequest(OAuth2Routes.tokenURL, grant);

  // Discord answers a used code or a revoked refresh token with a 400
  if (response.status === 400) return;
  if (!response.ok) throw new Error(`Discord token request failed with ${response.status}`);

  return response.json();
};

// Discord's OAuth2 endpoints only accept form bodies
const oauthRequest = (url: string, params: Record<string, string>) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: applicationId!,
      client_secret: clientSecret!,
      ...params,
    }),
    signal: AbortSignal.timeout(DISCORD_REQUEST_TIMEOUT),
  });
