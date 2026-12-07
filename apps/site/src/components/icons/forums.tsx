/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function Forums({ className }: { className?: string }) {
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
        d="M5 7H27V21H13V22H12V23H11V24H10V25H9V21H5V7ZM10 13H13V16H10V13ZM15 13H18V16H15V13ZM20 13H23V16H20V13Z"
        fill="currentColor"
      />
    </svg>
  );
}
