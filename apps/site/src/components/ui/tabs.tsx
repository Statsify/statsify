/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import { type ComponentProps, createContext, use, useMemo } from "react";
import { SkeletonBox } from "./skeleton-box";
import { cn } from "~/lib/util";

interface TabsContextValue {
  tab: string | number;
  onTabChange(tab: string | number): void;
}

const TabsContext = createContext<TabsContextValue>({
  tab: "",
  onTabChange: () => {},
});

interface TabsProps<T extends string | number> extends ComponentProps<"div"> {
  tab: T;
  onTabChange: (tab: T) => void;
}

export function Tabs<T extends string | number>({
  tab,
  onTabChange,
  className,
  ...props
}: TabsProps<T>) {
  const value = useMemo(() => ({ tab, onTabChange }), [tab, onTabChange]);

  return (
    <TabsContext value={value}>
      <div
        {...props}
        className={cn(
          "grid auto-cols-[1fr] grid-flow-col gap-4 items-center justify-center text-center",
          className,
        )}
      />
    </TabsContext>
  );
}

type BoxButtonProps = Omit<
  ComponentProps<typeof Box<"button">>,
  "borderRadius"
>;

type TabProps = { tab: string | number } & BoxButtonProps;

export function Tab({ tab, onClick, className = "", ...props }: TabProps) {
  const { tab: activeTab, onTabChange } = use(TabsContext);

  return (
    <Box
      {...props}
      as="button"
      aria-pressed={activeTab === tab}
      onClick={(event) => {
        onTabChange(tab);
        onClick?.(event);
      }}
      borderRadius={{ bottom: 0 }}
      className={`group text-mc-white/50 aria-pressed:font-bold aria-pressed:text-mc-white transition-colors content:flex content:items-center content:justify-center content:gap-2 ${className}`}
    />
  );
}

export function SkeletonTab({
  className = "",
  children,
  ...props
}: BoxButtonProps) {
  return (
    <SkeletonBox
      {...props}
      as="button"
      disabled
      borderRadius={{ bottom: 0 }}
      className={`group text-mc-gray aria-pressed:font-bold aria-pressed:text-mc-white transition-colors content:flex content:items-center content:justify-center content:gap-2 disabled:cursor-not-allowed ${className}`}
    >
      <span>{children}</span>
    </SkeletonBox>
  );
}
