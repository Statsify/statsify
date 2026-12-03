/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";

// A profile another account proved it owns, not yet shown to the one it left.
class AccountNotice {
  @Field()
  uuid: string;

  @Field()
  movedAt: number;
}

// The Minecraft profiles it owns point back to it from
// `AccountProfile.accountId`.
export class Account {
  @Field({ mongo: { index: true, unique: true } })
  id: string;

  // The bot's `User.id`, whose `User` holds the bot settings.
  @Field({
    mongo: { index: true, unique: true, sparse: true },
    store: { required: false },
  })
  discordId?: string;

  // The bot's verified UUID, unset while it owns none or after `/unverify`.
  @Field({ store: { required: false } })
  primaryUuid?: string;

  @Field()
  createdAt: number;

  @Field({ type: () => [AccountNotice], store: { required: false } })
  notices?: AccountNotice[];
}

// Unlinking clears `accountId` and keeps the record, so claiming it again
// brings the options back.
export class AccountProfile {
  @Field({ mongo: { index: true, unique: true } })
  uuid: string;

  @Field({ mongo: { index: true, sparse: true }, store: { required: false } })
  accountId?: string;

  // The account's oldest link is its next primary.
  @Field()
  linkedAt: number;
}
