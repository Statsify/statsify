/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  StatList,
  type StatsGame,
  partsFor,
  useStatList,
  useStats,
} from "./parts";
import type {
  ApiModeFromGameModes,
  ParkourModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatRecordTime } from "@statsify/util/util";

type Parkour = PlayerStats["parkour"];
type Mode = ApiModeFromGameModes<ParkourModes>;
type Lobby = keyof Parkour;

const { StatLine } = partsFor<Parkour>();

function Page() {
  const parkour = useStats<Parkour>();
  // A lobby never finished goes after every time.
  const time = (lobby: Lobby) => parkour[lobby] || Infinity;
  const lobbies = useStatList<Parkour>("lobbies").toSorted(
    (a, b) => time(a) - time(b),
  );

  return (
    <StatList title="game.sections.bestTimes">
      {lobbies.map((lobby) => (
        <StatLine
          key={lobby}
          path={lobby}
          color="§f"
          icon={lobby}
          format={formatRecordTime}
          unset
        />
      ))}
    </StatList>
  );
}

export const PARKOUR_PAGE: StatsGame<Parkour, Mode> = {
  Page,
  heading: () => ({ word: "game.times" }),
  level: () => null,
  record: () => null,
};
