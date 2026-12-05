/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function Twitter({ className }: { className?: string }) {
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
        d="M24 6H26V8H25V9H24V10H23V11H22V12H21V13H20V14H19V16H20V17H21V18H22V20H23V21H24V22H25V23H26V26H20V25H19V24H18V22H17V21H16V20H15V19H14V20H13V21H12V22H11V23H10V24H9V25H8V26H6V24H7V23H8V22H9V21H10V20H11V19H12V18H13V16H12V15H11V14H10V12H9V11H8V10H7V9H6V6H12V7H13V8H14V10H15V11H16V12H17V13H18V12H19V11H20V10H21V9H22V8H23V7H24V6ZM7 7H11V8H12V9H13V11H14V12H15V13H16V14H17V15H18V17H19V18H20V19H21V21H22V22H23V23H24V24H25V25H21V24H20V23H19V21H18V20H17V19H16V18H15V17H14V15H13V14H12V13H11V11H10V10H9V9H8V8H7V7Z"
        fill="currentColor"
      />
    </svg>
  );
}
