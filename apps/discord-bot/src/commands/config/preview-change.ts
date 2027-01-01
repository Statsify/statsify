/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { CommandContext, IMessage, LocalizationString } from "@statsify/discord";
import { confirmAction } from "#lib/confirm-action";

interface PreviewChangeOptions {
  fileName: string;
  profile: Buffer;
  successMessage: LocalizationString;
  onApply: () => Promise<unknown>;
}

export function previewChange(
  context: CommandContext,
  { fileName, profile, successMessage, onApply }: PreviewChangeOptions
): IMessage {
  return confirmAction(context, {
    prompt: {
      content: (t) => t("config.preview"),
      files: [{ name: fileName, data: profile, type: "image/png" }],
    },
    confirmLabel: (t) => t("config.apply"),
    onConfirm: async () => {
      await onApply();
      return { content: successMessage };
    },
  });
}
