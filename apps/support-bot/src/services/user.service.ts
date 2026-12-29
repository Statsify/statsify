/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PremiumUpdate, UserNotFoundError } from "@statsify/contract";
import { Service } from "typedi";
import { baseClient, client } from "@statsify/api-client";
import type { UserTier } from "@statsify/schemas";

@Service()
export class UserService {
  findAllPremium() {
    return baseClient.users.premium({});
  }

  addPremium(id: string, tier: UserTier) {
    return this.#updatePremium(id, { tier });
  }

  removePremium(id: string) {
    return this.#updatePremium(id, { tier: null });
  }

  removeAllPremium(id: string) {
    return this.#updatePremium(id, { tier: null, patreon: false, serverBooster: false });
  }

  addPatreon(id: string) {
    return this.#updatePremium(id, { patreon: true });
  }

  removePatreon(id: string) {
    return this.#updatePremium(id, { patreon: false });
  }

  addServerBooster(id: string) {
    return this.#updatePremium(id, { serverBooster: true });
  }

  removeServerBooster(id: string) {
    return this.#updatePremium(id, { serverBooster: false });
  }

  async getTier(id: string) {
    const [error, user, definedError] = await client.users.get({ params: { slug: id } });

    if (definedError?.code === UserNotFoundError.code) return null;
    if (error) throw error;

    return user;
  }

  #updatePremium(id: string, update: PremiumUpdate) {
    return baseClient.users.updatePremium({ params: { id }, body: update });
  }
}
