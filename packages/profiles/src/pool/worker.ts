/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { UserFont } from "@statsify/schemas";
import { loadFonts } from "../fonts.js";

// Site visitors never carry a premium theme, so only the default font pages are needed.
await loadFonts([UserFont.DEFAULT]);

// No piscina `move()`: the site's own piscina copy can't read its wrapper.
export { renderCard as default } from "./render.js";
