/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerDto } from "./player.dto.js";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class SessionDto extends createZodDto(
  PlayerDto.schema.extend({ userUuid: z.string().optional() })
) {}
