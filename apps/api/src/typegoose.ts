/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Player's @ModelOptions copies whichever global options exist when it decorates.
import "@statsify/schemas";
import { Severity, setGlobalOptions } from "@typegoose/typegoose";

// Removes the _id fields created from sub classes of documents
setGlobalOptions({
  options: { allowMixed: Severity.ALLOW },
  schemaOptions: { _id: false },
});
