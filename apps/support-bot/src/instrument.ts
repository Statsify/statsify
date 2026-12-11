/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { redactInteractionTokens } from "@statsify/discord/sentry";
import { sentryOptions } from "@statsify/logger/sentry";

Sentry.init({
  ...(await sentryOptions("supportBot")),
  ...redactInteractionTokens,
});
