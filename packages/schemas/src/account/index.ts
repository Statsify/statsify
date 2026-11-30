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
  public uuid: string;

  @Field()
  public movedAt: number;
}

// The Minecraft profiles it owns point back to it from
// `AccountProfile.accountId`.
export class Account {
  @Field({ mongo: { index: true, unique: true } })
  public id: string;

  // The bot's `User.id`, whose `User` holds the bot settings.
  @Field({
    mongo: { index: true, unique: true, sparse: true },
    store: { required: false },
  })
  public discordId?: string;

  // The bot's verified UUID, unset while it owns none or after `/unverify`.
  @Field({ store: { required: false } })
  public primaryUuid?: string;

  @Field()
  public createdAt: number;

  @Field({ type: () => [AccountNotice], store: { required: false } })
  public notices?: AccountNotice[];
}

// Unlinking clears `accountId` and keeps the record, so claiming it again
// brings the options back.
export class AccountProfile {
  @Field({ mongo: { index: true, unique: true } })
  public uuid: string;

  @Field({ mongo: { index: true, sparse: true }, store: { required: false } })
  public accountId?: string;

  // The account's oldest link is its next primary.
  @Field()
  public linkedAt: number;
}
