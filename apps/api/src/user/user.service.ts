/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";
import type { LinkedRolesService } from "#linked-roles";
import { User, VerifyCode } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { config } from "@statsify/config";
import { getLogoPath } from "@statsify/assets";
import { getModelForClass } from "@typegoose/typegoose";
import { readFile, rm, writeFile } from "node:fs/promises";

const mediaRoute = await config("api.mediaRoot");

export class UserService {
  readonly #linkedRolesService: LinkedRolesService;
  readonly #userModel = getModelForClass(User);
  readonly #verifyCodeModel = getModelForClass(VerifyCode);

  constructor(linkedRolesService: LinkedRolesService) {
    this.#linkedRolesService = linkedRolesService;
  }

  get(idOrUuid: string): Promise<User | null> {
    const [tag, type] = parseTag(idOrUuid);
    return this.#userModel.findOne().where(type).equals(tag).lean().exec();
  }

  update(idOrUuid: string, user: Partial<User>): Promise<User | null> {
    const [tag, type] = parseTag(idOrUuid);

    return this.#userModel
      .findOneAndUpdate({ [type]: tag }, { $set: flatten(user) })
      .lean()
      .exec();
  }

  async getBadge(idOrUuid: string): Promise<Buffer> {
    const [tag, type] = parseTag(idOrUuid);
    const user = await this.#userModel.findOne().where(type).equals(tag).lean().exec();

    if (!user) throw new ORPCError("NOT_FOUND", { message: "user" });

    let badgePath: string | undefined = undefined;

    if (user.hasBadge && User.isGold(user)) {
      badgePath = getBadgePath(user.id);
    } else if (user.tier) {
      badgePath = getLogoPath(user);
    } else if (user.uuid) {
      badgePath = getLogoPath("verified", 28);
    }

    if (!badgePath) throw new ORPCError("NOT_FOUND", { message: "badge" });

    return readFile(badgePath);
  }

  async updateBadge(idOrUuid: string, badge: Buffer): Promise<void> {
    const [tag, type] = parseTag(idOrUuid);
    const user = await this.#userModel.findOne().where(type).equals(tag).lean().exec();

    if (!user) throw new ORPCError("NOT_FOUND", { message: "user" });

    await this.#userModel.updateOne({ hasBadge: true }).where("id").equals(user.id).lean().exec();

    await writeFile(getBadgePath(user.id), badge);
  }

  async deleteBadge(idOrUuid: string): Promise<void> {
    const [tag, type] = parseTag(idOrUuid);

    const user = await this.#userModel
      .findOneAndUpdate({ [type]: tag }, { hasBadge: false })
      .lean()
      .exec();

    if (!user) throw new ORPCError("NOT_FOUND", { message: "user" });

    await rm(getBadgePath(user.id), { force: true });
  }

  async verifyUser(uuidOrCode: string, id: string): Promise<User | null> {
    const uuid =
      uuidOrCode.length >= 32
        ? uuidOrCode.replaceAll("-", "")
        : await this.#getUuidFromCode(uuidOrCode);

    // Unverify anyone previously linked to this UUID
    await this.#userModel
      .updateMany({ uuid }, { $unset: { uuid: "" } })
      .lean()
      .exec();

    // Link the discord id to the UUID
    const user = await this.#userModel
      .findOneAndUpdate({ id }, { id, uuid, verifiedAt: Date.now() }, { upsert: true, new: true })
      .lean()
      .exec();

    void this.#linkedRolesService.onVerify(id, uuid);

    return user;
  }

  async unverifyUser(idOrUuid: string): Promise<User | null> {
    const [tag, type] = parseTag(idOrUuid);

    const user = await this.#userModel
      .findOneAndUpdate(
        { [type]: tag },
        { $unset: { uuid: "" }, unverifiedAt: Date.now() },
        { new: true }
      )
      .lean()
      .exec();

    if (user) void this.#linkedRolesService.onUnverify(user.id);

    return user;
  }

  async #getUuidFromCode(code: string): Promise<string> {
    const verifyCode = await this.#verifyCodeModel
      .findOneAndDelete()
      .where("code")
      .equals(code)
      .lean()
      .exec();

    if (!verifyCode) throw new ORPCError("NOT_FOUND", { message: "verifyCode" });

    return verifyCode.uuid;
  }
}

const parseTag = (tag: string): [tag: string, type: string] => {
  const normalizedTag = tag.replaceAll("-", "");
  const type = normalizedTag.length >= 32 ? "uuid" : "id";

  return [normalizedTag, type];
};

const getBadgePath = (id: string) => `${mediaRoute}/badges/${id}.png`;
