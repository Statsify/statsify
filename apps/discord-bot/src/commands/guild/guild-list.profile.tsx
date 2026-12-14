/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container, Footer } from "#components";
import { Guild, GuildRank, User } from "@statsify/schemas";
import { LocalizeFunction } from "@statsify/discord";
import { useComponentWidth } from "@statsify/rendering";
import type { Image } from "skia-canvas";

export interface GuildListProfileProps {
  guild: Guild;
  t: LocalizeFunction;
  background: Image;
  logo: Image;
  user: User | null;
}

const MEMBER_NAME_COLLATOR = new Intl.Collator("en", { sensitivity: "base" });

interface MemberBoxProps {
  member: string;
  extraWidth?: number;
}

const MemberBox = ({ member, extraWidth = 0 }: MemberBoxProps) => (
  <box
    padding={{
      left: 10 + Math.floor(extraWidth / 2),
      right: 10 + Math.ceil(extraWidth / 2),
      top: 4,
      bottom: 4,
    }}
  >
    <text margin={0}>{member}</text>
  </box>
);

export const GuildListProfile = ({ guild, background, logo, user, t }: GuildListProfileProps) => {
  // The width of each member row
  const WIDTH = 1600;

  const header = (
    <box width="100%">
      <text>§^4^{guild.nameFormatted}</text>
    </box>
  );

  // Hypixel does not always return all the ranks in `guild.ranks` so a special rank map is needed
  const rankMap: Record<string, string[]> = {};

  const membersByName = guild.members.toSorted((a, b) =>
    MEMBER_NAME_COLLATOR.compare(a.username ?? "", b.username ?? "")
  );

  for (const member of membersByName) {
    rankMap[member.rank] = rankMap[member.rank] ?? [];
    rankMap[member.rank].push(member.displayName ?? "ERROR");
  }

  // A map of the all the ranks in the guild
  const guildRankMap = guild.ranks.reduce(
    (acc, rank) => {
      acc[rank.name] = rank;
      return acc;
    },
    {} as Record<string, GuildRank>
  );

  const ranks = Object.entries(rankMap)
    .sort(
      ([rankNameA], [rankNameB]) =>
        (guildRankMap[rankNameB]?.priority ?? 0) - (guildRankMap[rankNameA]?.priority ?? 0)
    )
    .map(([rankName, members]) => {
      const guildRank = guildRankMap[rankName];

      const guildRankName = guildRank
        ? `${guildRank.name}${guildRank.tag ? ` [${guildRank.tag}]` : ""}`
        : rankName;

      const rows: { members: string[]; width: number }[] = [{ members: [], width: 0 }];

      for (const member of members) {
        const memberBoxWidth = useComponentWidth(<MemberBox member={member} />);
        const currentRow = rows.at(-1)!;

        if (currentRow.width + memberBoxWidth > WIDTH) {
          rows.push({ members: [member], width: memberBoxWidth });
        } else {
          currentRow.members.push(member);
          currentRow.width += memberBoxWidth;
        }
      }

      const justifiedRows = rows.map((row, index) => {
        if (index === rows.length - 1)
          return row.members.map((member) => <MemberBox member={member} />);

        const extraWidthPerMember = (WIDTH - row.width) / row.members.length;

        return row.members.map((member, i) => (
          <MemberBox
            member={member}
            extraWidth={
              Math.floor(extraWidthPerMember * (i + 1)) - Math.floor(extraWidthPerMember * i)
            }
          />
        ));
      });

      return (
        <div width="100%" direction="column">
          <box width="100%">
            <text>
              {guild.tagColor.code}
              {guildRankName} §7- §8(§f{t(members.length)}§8)
            </text>
          </box>
          <>
            {justifiedRows.map((row) => (
              <div width="100%" location="left">
                {row}
              </div>
            ))}
          </>
        </div>
      );
    });

  return (
    <Container background={background}>
      {header}
      <>{ranks}</>
      <Footer logo={logo} user={user} />
    </Container>
  );
};
