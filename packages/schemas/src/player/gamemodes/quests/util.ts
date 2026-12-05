/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIData,
  type Constructor,
  type UnwrapConstructor,
  removeFormatting,
} from "@statsify/util";
import { Field } from "#metadata";
import { FormattedGame } from "#game";
import { addDays, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { tz } from "@date-fns/tz";

interface Quest {
  completions?: { time: number }[];
}

export const QuestTime = {
  Daily: 0,
  Weekly: 1,
  Monthly: 2,
  Overall: 3,
} as const;

export type QuestTime = (typeof QuestTime)[keyof typeof QuestTime];

export interface QuestOption<TField extends string> {
  field: string;
  propertyKey: TField;
  fieldName?: string;
  name?: string;
  leaderboard?: false;
  overall?: {
    fieldName?: string;
    name?: string;
  };
}

export interface CreateQuestsOptions<
  DailyFields extends string,
  WeeklyFields extends string,
  MonthlyFields extends string,
> {
  game: FormattedGame;
  fieldPrefix?: string;

  /**
   * A list of daily quests
   */
  daily: QuestOption<DailyFields>[];

  /**
   * A list of weekly quests
   */
  weekly: QuestOption<WeeklyFields>[];

  /**
   * A list of monthly quests
   */
  monthly?: QuestOption<MonthlyFields>[];
}

const processQuests = (
  instance: Record<string, number>,
  quests: APIData,
  time: QuestTime,
  options: QuestOption<string>[],
  fieldPrefix?: string
) => {
  for (const quest of options) {
    const k = quest.propertyKey ?? quest.field;
    const field = fieldPrefix ? `${fieldPrefix}_${quest.field}` : quest.field;

    instance[k] = getQuestCountDuring(time, quests[field]);
    instance.total += instance[k] ?? 0;
  }
};

const assignQuestMetadata = (
  constructor: Constructor<any>,
  time: QuestTime,
  options: QuestOption<string>[]
) => {
  for (const quest of options) {
    const hasOverall = quest.overall !== undefined;
    const canDisplayOverall = hasOverall && time === QuestTime.Overall;

    const decorator = Field({
      type: () => Number,
      leaderboard: {
        limit: 10_000,
        name: canDisplayOverall ? quest.overall?.name : quest.name,
        fieldName: canDisplayOverall ? quest.overall?.fieldName : quest.fieldName,
        enabled: time === QuestTime.Overall && quest.leaderboard,
        additionalFields: ["this.total"],
      },
    });

    decorator(constructor.prototype, quest.propertyKey ?? quest.field);
  }
};

const questTotalFieldData = (game: FormattedGame, enabled = false) => ({
  leaderboard: {
    name: "Total",
    fieldName: `${removeFormatting(game)} Total`,
    enabled,
    limit: 50_000,
  },
});

type GameWithQuestMode<Fields extends string> = {
  [K in Fields]: number;
} & { total: number };

type GameWithQuests<
  DailyFields extends string,
  WeeklyFields extends string,
  MonthlyFields extends string,
> = [
  daily: Constructor<GameWithQuestMode<DailyFields>>,
  weekly: Constructor<GameWithQuestMode<WeeklyFields>>,
  monthly: Constructor<GameWithQuestMode<MonthlyFields>>,
  overall: Constructor<GameWithQuestMode<DailyFields | WeeklyFields | MonthlyFields>>,
];

export function createGameModeQuests<
  DailyFields extends string,
  WeeklyFields extends string,
  MonthlyFields extends string,
>({
  game,
  fieldPrefix,
  daily,
  weekly,
  monthly = [],
}: CreateQuestsOptions<DailyFields, WeeklyFields, MonthlyFields>): GameWithQuests<
  DailyFields,
  WeeklyFields,
  MonthlyFields
> {
  class Daily {
    [key: string]: number;

    @Field(questTotalFieldData(game))
    total: number = 0;

    constructor(quests: APIData) {
      processQuests(this, quests, QuestTime.Daily, daily, fieldPrefix);
    }
  }

  assignQuestMetadata(Daily, QuestTime.Daily, daily);

  class Weekly {
    [key: string]: number;

    @Field(questTotalFieldData(game))
    total: number = 0;

    constructor(quests: APIData) {
      processQuests(this, quests, QuestTime.Weekly, weekly, fieldPrefix);
    }
  }

  assignQuestMetadata(Weekly, QuestTime.Weekly, weekly);

  class Monthly {
    [key: string]: number;

    @Field(questTotalFieldData(game))
    total: number = 0;

    constructor(quests: APIData) {
      processQuests(this, quests, QuestTime.Monthly, monthly, fieldPrefix);
    }
  }

  assignQuestMetadata(Monthly, QuestTime.Monthly, monthly);

  class Overall {
    [key: string]: number;

    @Field(questTotalFieldData(game, true))
    total: number = 0;

    constructor(quests: APIData) {
      processQuests(this, quests, QuestTime.Overall, daily, fieldPrefix);
      processQuests(this, quests, QuestTime.Overall, weekly, fieldPrefix);
      processQuests(this, quests, QuestTime.Overall, monthly, fieldPrefix);
    }
  }

  assignQuestMetadata(Overall, QuestTime.Overall, daily);
  assignQuestMetadata(Overall, QuestTime.Overall, weekly);
  assignQuestMetadata(Overall, QuestTime.Overall, monthly);

  return [Daily, Weekly, Monthly, Overall] as GameWithQuests<
    DailyFields,
    WeeklyFields,
    MonthlyFields
  >;
}

type BaseGamesWithQuestsRecord = {
  [K in keyof typeof FormattedGame]?: GameWithQuests<string, string, string>;
};

type IQuestInstance<
  Time extends QuestTime,
  GamesWithQuests extends BaseGamesWithQuestsRecord,
> = Constructor<{
  [K in keyof GamesWithQuests]: GamesWithQuests[K] extends GameWithQuests<string, string, string>
    ? UnwrapConstructor<GamesWithQuests[K][Time]>
    : never;
}>;

export function createQuestsInstance<
  Time extends QuestTime,
  GamesWithQuests extends BaseGamesWithQuestsRecord,
>(time: Time, record: GamesWithQuests): IQuestInstance<Time, GamesWithQuests> {
  const modes = Object.entries(record) as [
    keyof typeof FormattedGame,
    GameWithQuests<string, string, string>,
  ][];

  class QuestInstance {
    [key: string]: Record<string, number>;

    constructor(data: APIData) {
      for (const [game, quests] of modes) {
        this[game] = new quests[time](data);
      }
    }
  }

  for (const [gameName, quests] of modes) {
    const GameModeClass = quests[time];

    const decorator = Field({
      type: () => GameModeClass,
      leaderboard: { fieldName: `${FormattedGame[gameName]} Quests -` },
    });

    decorator(QuestInstance.prototype, gameName);
  }

  return QuestInstance as unknown as IQuestInstance<Time, GamesWithQuests>;
}

export const HYPIXEL_TIME_ZONE = tz("America/New_York");

// Weekly quests reset at midnight on Friday, New York time
export const getWeeklyQuestReset = (now = Date.now()) =>
  startOfWeek(now, { weekStartsOn: 5, in: HYPIXEL_TIME_ZONE });

export const questPeriodStart = (time: QuestTime, at = Date.now()): number | undefined => {
  if (time === QuestTime.Overall) return undefined;

  let start: Date;

  switch (time) {
    case QuestTime.Daily:
      start = startOfDay(at, { in: HYPIXEL_TIME_ZONE });
      break;

    case QuestTime.Weekly:
      start = getWeeklyQuestReset(at);
      break;

    case QuestTime.Monthly:
      start = startOfMonth(at, { in: HYPIXEL_TIME_ZONE });
      break;
  }

  return start.getTime();
};

type QuestResets = Record<Exclude<QuestTime, typeof QuestTime.Overall>, number> & {
  expiresAt: number;
};

let questResets: QuestResets | undefined;

const getQuestResets = (): QuestResets => {
  const now = Date.now();
  if (questResets && now < questResets.expiresAt) return questResets;

  const day = startOfDay(now, { in: HYPIXEL_TIME_ZONE });

  questResets = {
    [QuestTime.Daily]: day.getTime(),
    [QuestTime.Weekly]: getWeeklyQuestReset(now).getTime(),
    [QuestTime.Monthly]: startOfMonth(now, { in: HYPIXEL_TIME_ZONE }).getTime(),
    expiresAt: addDays(day, 1).getTime(),
  };

  return questResets;
};

const getQuestCountDuring = (time: QuestTime, quest: Quest | undefined) => {
  if (!quest?.completions) return 0;
  if (time === QuestTime.Overall) return quest.completions.length;

  const millis = getQuestResets()[time];

  return quest.completions.filter((ms) => ms.time >= millis).length;
};
