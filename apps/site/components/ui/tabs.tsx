/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

"use client";

import { Box } from "~/components/ui/box";
import { type ComponentProps, createContext, use, useState, useMemo, useCallback } from "react";
import { SkeletonBox } from "./skeleton-box";
import { cn } from "~/lib/util";

const TabsContext = createContext<{
  tab: string | number;
  onTabChange: (tab: string | number) => void;
}>({
  tab: "",
  onTabChange: () => {},
});

type TabsProps<T extends string | number> = (
  | {
      tab: T;
      onTabChange: (tab: T) => void;
      defaultTab?: T;
    }
  | {
      tab?: T;
      onTabChange?: (tab: T) => void;
      defaultTab: T;
    }
) &
  ComponentProps<"div">;

export function Tabs<T extends string | number>({
  tab: externalTab,
  onTabChange: externalOnTabChange,
  defaultTab,
  className,
  ...props
}: TabsProps<T>) {
  const [internalTab, setInternalTab] = useState(defaultTab as T);

  const onTabChange = useCallback(
    (tab: T) => {
      setInternalTab(tab);
      externalOnTabChange?.(tab);
    },
    [externalOnTabChange]
  );

  const tab = externalTab ?? internalTab;

  const value = useMemo(
    () => ({ tab, onTabChange: onTabChange as (tab: string | number) => void }),
    [tab, onTabChange]
  );

  return (
    <TabsContext value={value}>
      <div
        {...props}
        className={cn(
          "grid auto-cols-[1fr] grid-flow-col gap-4 items-center justify-center text-center",
          className
        )}
      />
    </TabsContext>
  );
}

type TabProps = {
  tab: string | number;
} & Omit<ComponentProps<typeof Box<"button">>, "borderRadius">;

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

export function SkeletonTab({ className = "", children, ...props }: TabProps) {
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
