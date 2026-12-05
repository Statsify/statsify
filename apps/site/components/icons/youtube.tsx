/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function YouTube({ className }: { className?: string }) {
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
        d="M4 10H5V9H7V8H25V9H27V10H28V21H27V22H25V23H7V22H5V21H4V10ZM12 12V19H15V18H17V17H19V16H20V15H19V14H17V13H15V12H12Z"
        fill="currentColor"
      />
    </svg>
  );
}
