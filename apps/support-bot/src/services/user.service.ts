/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Inject, Service } from "typedi";
import { type User, UserSchema, UserTier } from "@statsify/schemas";
import type { Model } from "mongoose";

@Service()
export class UserService {
  readonly #userModel: Model<User>;

  constructor(
    @Inject(UserSchema.name) userModel: Model<User>
  ) {
    this.#userModel = userModel;
  }

  async findAllPremium() {
    const users = await this.#userModel
      .find({ tier: { $gte: UserTier.IRON, $lte: UserTier.NETHERITE } })
      .select({ id: true, tier: true, serverBooster: true, patreon: true })
      .lean()
      .exec();

    return users as {
      id: string;
      tier: UserTier;
      serverBooster?: boolean;
      patreon?: boolean;
    }[];
  }

  async addPremium(id: string, tier: UserTier) {
    await this.#userModel.updateOne({ id }, { tier }, { upsert: true }).lean().exec();
  }

  async removePremium(id: string) {
    await this.#userModel
      .updateOne({ id }, { $unset: { tier: "" } }, { upsert: true })
      .lean()
      .exec();
  }

  async removeAllPremium(id: string) {
    await this.#userModel
      .updateOne(
        { id },
        { $unset: { tier: "", patreon: "", serverBooster: "" } },
        { upsert: true }
      )
      .lean()
      .exec();
  }

  async addPatreon(id: string) {
    await this.#userModel
      .updateOne({ id }, { $set: { patreon: true } }, { upsert: true })
      .lean()
      .exec();
  }

  async removePatreon(id: string) {
    return this.#userModel
      .findOneAndUpdate({ id }, { $unset: { patreon: "" } }, { upsert: true })
      .lean()
      .exec();
  }

  addServerBooster(id: string) {
    return this.#userModel
      .findOneAndUpdate({ id }, { serverBooster: true }, { upsert: true })
      .lean()
      .exec();
  }

  removeServerBooster(id: string) {
    return this.#userModel
      .findOneAndUpdate({ id }, { $unset: { serverBooster: "" } }, { upsert: true })
      .lean()
      .exec();
  }

  getTier(id: string) {
    return this.#userModel.findOne({ id }).select({ tier: true }).lean().exec();
  }
}
