/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function TikTok({ className }: { className?: string }) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16 5H19V6H20V7H21V8H23V9H25V12H23V11H21V10H19V21H18V23H17V24H16V25H12V24H11V23H10V22H9V19H10V18H11V17H12V16H16V5ZM13 19V22H16V19H13Z"
        fill="currentColor"
      />
    </svg>
  );
}
