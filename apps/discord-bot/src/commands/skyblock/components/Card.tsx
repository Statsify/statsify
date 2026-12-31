/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container, Footer, Header, type SidebarItem } from "#components";
import { Empty } from "./Empty.js";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileView } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "../skyblock.command.js";

export interface CardProps extends Pick<
  SkyBlockProfileProps,
  "title" | "skin" | "badge" | "background" | "logo" | "user"
> {
  subtitle?: string;
  name: string;
  sidebar?: SidebarItem[];
  description?: string;
  children: JSX.Children;
}

export const Card = ({
  name,
  sidebar = [],
  description,
  title,
  subtitle,
  skin,
  badge,
  background,
  logo,
  user,
  children,
}: CardProps) => (
  <Container background={background}>
    <Header
      skin={skin}
      name={name}
      badge={badge}
      sidebar={sidebar}
      title={title}
      subtitle={subtitle}
      description={description}
      time="LIVE"
    />
    <>{children}</>
    <Footer logo={logo} user={user} />
  </Container>
);

interface EmptyCardProps extends Omit<CardProps, "children"> {
  text: string;
}

export const EmptyCard = ({ text, ...card }: EmptyCardProps) => (
  <Card {...card}>
    <Empty text={text} />
  </Card>
);

interface HiddenCardProps extends Omit<CardProps, "name" | "children"> {
  profile: Pick<SkyBlockProfileView, "displayName" | "newProfile">;
  setting: "collections" | "inventory" | "skills";
  empty: string;
  t: LocalizeFunction;
}

export const HiddenCard = ({ profile, setting, empty, t, ...card }: HiddenCardProps) => {
  const settings: Record<HiddenCardProps["setting"], string> = {
    collections: t("skyblock.apiSettings.collections"),
    inventory: t("skyblock.apiSettings.inventory"),
    skills: t("skyblock.apiSettings.skills"),
  };

  return (
    <Card {...card} name={profile.displayName}>
      {profile.newProfile ? (
        <Empty text={empty} />
      ) : (
        <Empty text={t("skyblock.apiOffCard", { setting: settings[setting] })} color="§c" />
      )}
    </Card>
  );
};
