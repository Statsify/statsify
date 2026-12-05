/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function Discord({ className }: { className?: string }) {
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
        d="M27 16V13H26V11H25V9H24V8H23V7H18V8H14V7H9V8H8V9H7V11H6V13H5V16H4V21H5V22H7V23H9V24H12V22H11V21H9V20H11V21H13V22H19V21H21V20H23V21H21V22H20V24H23V23H25V22H27V21H28V16H27ZM14.5 14V16H13.5V17H11V16H10V14H11V13H13.5V14H14.5ZM22 16H21V17H18.5V16H17.5V14H18.5V13H21V14H22V16Z"
        fill="currentColor"
      />
    </svg>
  );
}
