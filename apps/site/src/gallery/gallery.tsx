/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ANRIE_UUID,
  BEST_TIMES,
  GAME_LEVEL,
  GAME_NAV_ALL,
  GAME_PAGE,
  GUILD_SUGGESTIONS,
  LEADERBOARD_PAGE,
  MANY_MODES,
  OJAKEY_UUID,
  PLAYER_PAGE,
  PROGRESSION,
  RESULT_CARDS,
  SELECTION_SECTION,
  SUBMODE_PAGE,
  SUGGESTIONS,
  TITLES,
  WLR,
} from "./fixtures";
import { Background } from "~/components/ui/background";
import { BingoPlayerNotFound } from "~/features/bingo/player-not-found";
import { Board } from "~/components/icons/board";
import { Box } from "~/components/ui/box";
import { Brand, Logo, Wordmark } from "~/components/icons/logo";
import { Button } from "~/components/ui/button";
import { Caret } from "~/components/icons/caret";
import { Carousel } from "~/components/ui/carousel";
import { Check } from "~/components/icons/check";
import { Chevron } from "~/components/icons/chevron";
import { Command } from "~/components/ui/command";
import { Copied, useCopy } from "~/components/ui/copied";
import { Cross } from "~/components/icons/cross";
import { Discord } from "~/components/icons/discord";
import { Divider } from "~/components/ui/divider";
import { ErrorPage } from "~/components/error-page";
import { FilterBox, wordMatcher } from "~/components/filter-box";
import { FindPlayer, PageNav } from "~/features/leaderboards/leaderboard-table";
import { Forums } from "~/components/icons/forums";
import { GAME_ICONS, GameIcon } from "~/components/ui/game-icon";
import { GameGrid } from "~/features/player/player-page";
import {
  GameHeader,
  LevelPanel,
  NeverPlayed,
  NoStatMatches,
} from "~/features/game/game-page";
import { GameNav } from "~/features/game/game-nav";
import { GitHub } from "~/components/icons/github";
import { Hint } from "~/components/ui/hint";
import { InlineStat, StatCell } from "~/components/ui/stat";
import { Instagram } from "~/components/icons/instagram";
import { LeaderboardBoxes } from "~/features/leaderboards/leaderboard-boxes";
import {
  ListFailed,
  NoMatches,
} from "~/features/leaderboards/leaderboard-index";
import { LogoError } from "~/components/icons/logo-error";
import {
  LookupButton,
  PlayerNotFoundView,
} from "~/features/player/player-not-found";
import { Menu } from "~/components/icons/menu";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { ModeSwitcher } from "~/features/game/mode-switcher";
import { Nametag } from "~/components/ui/nametag";
import { NotFound } from "~/components/not-found";
import { PanelToggle } from "~/features/player/share-panel";
import { Patreon } from "~/components/icons/patreon";
import { ProgressBar } from "~/components/navigation-progress";
import { Progression } from "~/components/ui/progression";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { RefreshBar } from "~/features/player/refresh-bar";
import { RefreshIcon } from "~/components/icons/refresh";
import { ResultCards } from "~/features/player/result-card";
import { Search } from "~/components/search";
import { SearchIcon } from "~/components/icons/search";
import { Sidebar, SidebarItem } from "~/components/ui/sidebar";
import { SignaturePanel } from "~/features/player/signature-panel";
import { Skin, SkinBust, SkinHead } from "~/components/ui/skin";
import {
  FoldedList,
  ListLines,
  ListPanel,
  ListStat,
  StatPanel,
} from "~/features/game/stat-panel";
import { Tab, Tabs } from "~/components/ui/tabs";
import { TableData } from "~/components/ui/table";
import { TextLink } from "~/features/content/text-page";
import { TikTok } from "~/components/icons/tiktok";
import { Twitch } from "~/components/icons/twitch";
import { Twitter } from "~/components/icons/twitter";
import { YouTube } from "~/components/icons/youtube";
import { minecraftColors } from "@statsify/util/minecraft-colors";
import { orpc } from "~/lib/orpc";
import { removeFormatting } from "@statsify/util/util";
import { useHydrated } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { ActionResult } from "~/features/player/player-actions";
import type { PlayerIdentity, StatCell as Stat } from "@statsify/contract";

const CAPTION = "mc-crisp text-mc-1 text-mc-gray";

const MINECRAFT_SIZES = [
  ["mc-crisp text-mc-1", "16"],
  ["mc-crisp text-mc-snap-1.25", "20"],
  ["mc-crisp text-mc-1.5", "24"],
  ["mc-crisp text-mc-2", "32"],
  ["mc-crisp text-mc-3", "48"],
  ["mc-crisp text-mc-4", "64"],
] as const;

const SECTIONS = [
  { id: "type", title: "Type", Content: TypeSection },
  { id: "colors", title: "Colors and codes", Content: ColorSection },
  { id: "panels", title: "Panels", Content: PanelSection },
  { id: "buttons", title: "Buttons", Content: ButtonSection },
  {
    id: "controls",
    title: "Links, toggles and popups",
    Content: ControlSection,
  },
  { id: "stats", title: "Stat cells", Content: StatSection },
  { id: "games", title: "Game pages", Content: GameSection },
  { id: "search", title: "Search", Content: SearchSection },
  { id: "refresh", title: "Update stats", Content: RefreshSection },
  { id: "results", title: "Result cards", Content: ResultSection },
  { id: "leaderboards", title: "Leaderboards", Content: LeaderboardSection },
  { id: "signature", title: "Signature", Content: SignatureSection },
  { id: "home", title: "Home pieces", Content: HomeSection },
  { id: "media", title: "Skins, icons and backgrounds", Content: MediaSection },
  { id: "errors", title: "Errors", Content: ErrorSection },
  {
    id: "lookups",
    title: "Unknown players and lookups",
    Content: LookupSection,
  },
  { id: "empty", title: "Empty states", Content: EmptySection },
  { id: "navigation", title: "Navigation", Content: NavigationSection },
];

export function Gallery() {
  return (
    <div className="grow">
      <div className="w-container flex flex-col gap-12 px-4 py-6 text-mc-white md:px-8">
        <header className="flex flex-col gap-4">
          <h1 className="mc-crisp text-mc-3 font-bold">Component gallery</h1>
          <p className={CAPTION}>
            Dev server only. Every shared component in every state, on the
            fixture players.
          </p>
          <nav aria-label="Sections">
            <ul className="flex flex-wrap gap-x-4">
              {SECTIONS.map(({ id, title }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="mc-crisp flex min-h-11 items-center text-mc-1 hover:underline"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>
        {SECTIONS.map(({ id, title, Content }) => (
          <Section key={id} id={id} title={title}>
            <Content />
          </Section>
        ))}
      </div>
    </div>
  );
}

// Each section has its own background, so the harness can shoot it alone.
function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="relative isolate flex scroll-mt-4 flex-col gap-4 p-4"
      aria-labelledby={`${id}-title`}
    >
      <Background background="general" className="inset-0" />
      <div className="absolute inset-0 bg-[rgb(17_17_17_/0.7)] -z-10" />
      <h2 id={`${id}-title`} className="mc-crisp text-mc-2 font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

// The visual harness forces the `force` pseudo-class on the first control.
function Demo({
  label,
  force,
  className,
  children,
}: {
  label: string;
  force?: "hover" | "active" | "focus-visible";
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={className} data-gallery-force={force}>
      <figcaption className={CAPTION}>{label}</figcaption>
      <div className="pt-2">{children}</div>
    </figure>
  );
}

function AfterClick({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => {
      const button = ref.current?.querySelector("button");
      if (button && !button.disabled) {
        button.click();
        clearInterval(id);
      }
    }, 50);
    return () => clearInterval(id);
  }, []);

  return <div ref={ref}>{children}</div>;
}

function Focused({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The search closes on an outside click, so this waits out `AfterClick`.
    const id = setTimeout(
      () => ref.current?.querySelector("input")?.focus({ preventScroll: true }),
      500,
    );
    return () => clearTimeout(id);
  }, []);

  return <div ref={ref}>{children}</div>;
}

function TypeSection() {
  return (
    <div className="flex flex-col gap-3">
      {MINECRAFT_SIZES.map(([size, px]) => (
        <p key={size} className={`${size} truncate`}>
          Minecraft {px} <span className="font-bold">Bold {px}</span>
        </p>
      ))}
      <p className="mc-crisp text-mc-1">
        Fallback: Łódź, Ğ, Привет, Ελλάδα, ไทย, 你好
      </p>
    </div>
  );
}

function ColorSection() {
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {minecraftColors.map(({ code, hex }) => (
          <li key={code} className="flex items-center gap-2">
            <span
              className="size-8 shrink-0"
              style={{ backgroundColor: hex }}
            />
            <MinecraftText className="mc-crisp text-mc-1">{`${code}${code.slice(1)}`}</MinecraftText>
          </li>
        ))}
      </ul>
      <Demo label="Formatting codes, hex colors and sizes">
        <p className="mc-crisp text-mc-2">
          <MinecraftText>
            {
              "§lBold§r §oItalic§r §nUnderline§r §mStrike§r §#ff55aaHex§r §^4^Size 4§r §6[2,904✫] §b[MVP§c+§b] anrie"
            }
          </MinecraftText>
        </p>
      </Demo>
      <Demo label="An unknown code stays as text">
        <p className="mc-crisp text-mc-2">
          <MinecraftText>{"§zNot a code §aGreen"}</MinecraftText>
        </p>
      </Demo>
    </>
  );
}

function PanelSection() {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Demo label="Default">
          <Box className="content:mc-crisp">A panel</Box>
        </Demo>
        <Demo label="With a title">
          <Box title={<span className="mc-crisp text-mc-1.5">Title</span>}>
            A panel with a header
          </Box>
        </Demo>
        <Demo label="Square bottom (tabs)">
          <Box className="content:mc-crisp" borderRadius={{ bottom: 0 }}>
            A panel with a square bottom
          </Box>
        </Demo>
        <Demo label="Red">
          <Box className="content:mc-crisp" variant="red">
            A red panel
          </Box>
        </Demo>
        <Demo label="Green">
          <Box className="content:mc-crisp" variant="green">
            A green panel
          </Box>
        </Demo>
        <Demo label="Pink">
          <Box className="content:mc-crisp" variant="pink">
            A pink panel
          </Box>
        </Demo>
        <Demo label="Highlight (your row on a leaderboard)">
          <Box className="content:mc-crisp" variant="highlight">
            A highlighted panel
          </Box>
        </Demo>
      </div>
      <Demo label="Dividers">
        <div className="flex h-12 items-center gap-4">
          <Divider className="w-24" />
          <Divider variant="black" className="w-24" />
          <Divider orientation="vertical" />
          <Divider orientation="vertical" variant="black" />
        </div>
      </Demo>
    </>
  );
}

function ButtonSection() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Demo label="Primary">
        <Button variant="primary">Update stats</Button>
      </Demo>
      <Demo label="Secondary">
        <Button>Bingo Tracker</Button>
      </Demo>
      <Demo label="Own fill (Discord)">
        <Button variant="primary" className="content:bg-discord-500">
          Try On Discord
        </Button>
      </Demo>
      <Demo label="Link">
        <Button asChild>
          <a href="#leaderboards">Leaderboards</a>
        </Button>
      </Demo>
      <Demo label="Small primary">
        <Button variant="primary" size="small">
          Update stats
        </Button>
      </Demo>
      <Demo label="Small secondary">
        <Button size="small">Copy</Button>
      </Demo>
      <Demo label="Disabled">
        <Button variant="primary" asChild>
          <button type="button" disabled>
            Update in 1:35
          </button>
        </Button>
      </Demo>
      <Demo label="Disabled small">
        <Button size="small" asChild>
          <button type="button" disabled>
            Copied!
          </button>
        </Button>
      </Demo>
      <Demo label="Hover" force="hover">
        <Button variant="primary">Update stats</Button>
      </Demo>
      <Demo label="Pressed" force="active">
        <Button variant="primary">Update stats</Button>
      </Demo>
      <Demo label="Keyboard focus" force="focus-visible">
        <Button>Bingo Tracker</Button>
      </Demo>
      <Demo label="Long label, narrow column">
        <div className="w-40">
          <Button>Look up on Hypixel</Button>
        </div>
      </Demo>
    </div>
  );
}

function CopyDemo() {
  const [copied, copy] = useCopy<DOMRect>();

  return (
    <>
      <Button
        size="small"
        onClick={(event) =>
          copy("/bedwars anrie", event.currentTarget.getBoundingClientRect())
        }
      >
        Copy
      </Button>
      {copied && <Copied anchor={copied}>Copied!</Copied>}
    </>
  );
}

function ControlSection() {
  const { t } = useTranslation();
  const [difficulty, setDifficulty] = useState("easy");

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Demo label="Text link">
          <p className="mc-crisp text-mc-1.5">
            <TextLink to="/{-$locale}/leaderboards">Leaderboards</TextLink>
          </p>
        </Demo>
        <Demo label="Text link, hover" force="hover">
          <p className="mc-crisp text-mc-1.5">
            <TextLink to="/{-$locale}/leaderboards">Leaderboards</TextLink>
          </p>
        </Demo>
        <Demo label="Text link, keyboard focus" force="focus-visible">
          <p className="mc-crisp text-mc-1.5">
            <TextLink to="/{-$locale}/leaderboards">Leaderboards</TextLink>
          </p>
        </Demo>
        <Demo label="A link the server redirects elsewhere">
          <p className="mc-crisp text-mc-1.5">
            <TextLink href="/discord">Discord</TextLink>
          </p>
        </Demo>
        <Demo label="Panel toggles: Share closed, Skin open">
          <div className="flex gap-4">
            <PanelToggle
              open={false}
              controls="gallery-share"
              onToggle={() => {}}
            >
              Share
            </PanelToggle>
            <PanelToggle open controls="gallery-skin" onToggle={() => {}}>
              Skin
            </PanelToggle>
          </div>
        </Demo>
        <Demo
          label="Bingo difficulty: Easy picked, Hard in its dimmed color"
          className="sm:col-span-2 lg:col-span-1"
        >
          <Tabs tab={difficulty} onTabChange={setDifficulty}>
            <Tab
              tab="easy"
              className="min-w-0 text-mc-green/50 aria-pressed:text-mc-green"
            >
              Easy
            </Tab>
            <Tab
              tab="hard"
              className="min-w-0 text-mc-red/80 aria-pressed:text-mc-red"
            >
              Hard
            </Tab>
          </Tabs>
        </Demo>
        <Demo label="Tooltip: hover, tap or Tab to the shortened text">
          <p className="mc-crisp text-mc-1.5">
            <Hint full="Final Kill/Death Ratio">FKDR</Hint>
          </p>
        </Demo>
        <Demo label="Copied: press Copy">
          <CopyDemo />
        </Demo>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Demo label="Stat explainer: press the ?">
          <StatPanel
            section={{ title: null, rows: [[WLR]] }}
            username={GAME_PAGE.username}
          />
        </Demo>
        <Demo label="Filter box with its count">
          <FilterBox
            value="kills"
            onChange={() => {}}
            label={t("game.filter")}
            count={t("filter.count", { shown: "12", total: "340" })}
          />
        </Demo>
      </div>
    </>
  );
}

function StatSection() {
  return (
    <>
      <Box
        title={
          <MinecraftText className="mc-crisp text-mc-1.5">
            {"§l§cBed§fWars"}
          </MinecraftText>
        }
      >
        <dl className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4">
          <StatCell label="Wins" value="2,904" color="text-mc-green" />
          <StatCell label="Losses" value="1,207" color="text-mc-red" />
          <StatCell label="WLR" value="2.41" color="text-mc-gold" />
          <StatCell label="Winstreak" value="12" color="text-mc-yellow" />
          <StatCell
            label="Achievement Points"
            value="11,874"
            color="text-mc-gold"
          />
          <StatCell label="Karma" value="58,335,210" color="text-mc-pink" />
          <StatCell
            label="Ranks Gifted"
            value="12"
            color="text-mc-dark-purple"
          />
          <StatCell
            label="A stat with a very long label that would wrap"
            value="999,999,999"
          />
          <StatCell
            label="Level"
            value={<MinecraftText>{"§6[2,904✫]"}</MinecraftText>}
          />
          <StatCell label="Gold Trophies" value="41" color="text-[#ffd700]" />
          <StatCell label="Silver Trophies" value="17" color="text-[#c0c0c0]" />
          <StatCell label="Bronze Trophies" value="9" color="text-[#cd7f32]" />
        </dl>
      </Box>
      <Demo label="Narrow cells: a two-line title, values on one line">
        <Box className="w-56">
          <dl className="grid grid-cols-2 gap-x-2 gap-y-4">
            <StatCell
              label="Average Member GEXP"
              value="128,402"
              color="text-mc-dark-green"
            />
            <StatCell label="Wins" value="2,904" color="text-mc-green" />
          </dl>
        </Box>
      </Demo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Demo label="Inline rows">
          <Box>
            <dl className="flex flex-col gap-2">
              <InlineStat
                label="Guild"
                value="Statsify"
                color="text-mc-dark-green"
              />
              <InlineStat label="Status" value="Online" color="text-mc-green" />
              <InlineStat
                label="First Login"
                value="05/08/13, 07:20 AM UTC"
                color="text-mc-dark-aqua"
              />
              <InlineStat
                label="Last Game"
                value={<MinecraftText>{"§cBed§fWars"}</MinecraftText>}
              />
              <InlineStat
                label="EXP"
                value={
                  <>
                    <span className="text-mc-aqua">1,520,000</span>/
                    <span className="text-mc-green">2,450,000</span>
                  </>
                }
              />
            </dl>
          </Box>
        </Demo>
        <Demo label="Inline row, value truncates">
          <Box className="w-60">
            <dl>
              <InlineStat
                label="Guild"
                value="The Longest Guild Name Anyone Made"
                color="text-mc-dark-green"
              />
            </dl>
          </Box>
        </Demo>
      </div>
    </>
  );
}

const [HEADLINE, RESOURCES] = GAME_PAGE.sections;
const SEVEN_MODES = { ...GAME_PAGE, modes: GAME_PAGE.modes.slice(0, 7) };
const [TOKENS] = GAME_PAGE.overview;
const LEVEL = {
  ...GAME_LEVEL,
  current: "§d[3,000✫]",
  progression: { current: 0, percent: 1 },
};
const OVERVIEW = { title: null, rows: [GAME_PAGE.overview] };
const BEST_TIMES_HEADING = { title: "game.sections.bestTimes" };
const MATCHED_TIMES = BEST_TIMES.filter(({ name = "" }) =>
  wordMatcher("is")(removeFormatting(name)),
);

function DemoLines({
  cells,
  username,
  plain = false,
}: {
  cells: Stat[];
  username: string;
  plain?: boolean;
}) {
  return (
    <ListLines>
      {cells.map((cell) => (
        <ListStat
          key={cell.key}
          cell={cell}
          username={username}
          plain={plain}
        />
      ))}
    </ListLines>
  );
}

function GameSection() {
  const { username } = GAME_PAGE;
  const scope = { kind: "player", name: username } as const;

  return (
    <>
      <Demo label="Nametag and title, level, and the game's own stats (slumber tickets out of the wallet's size)">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[3fr_2fr]">
          <GameHeader
            page={GAME_PAGE}
            heading={GAME_PAGE.heading}
            className="lg:row-span-2"
          />
          <LevelPanel level={GAME_LEVEL} username={username} />
          <StatPanel section={OVERVIEW} username={username} />
        </div>
      </Demo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Demo label="Level with no next level: no bar, MAXED">
          <LevelPanel level={LEVEL} username={username} />
        </Demo>
        <Demo label="A last level that prestiges: PRESTIGED">
          <LevelPanel
            level={{ ...LEVEL, maxedWord: "prestiged" }}
            username={username}
          />
        </Demo>
        <Demo label="No wallet: tokens only">
          <StatPanel
            section={{ title: null, rows: [[TOKENS]] }}
            username={username}
          />
        </Demo>
      </div>
      <Demo label="Games: a button over the player's game pages in the registry's order, one never played dimmed">
        <div className="relative">
          <GameNav
            games={GAME_PAGE.games}
            scope={scope}
            current={GAME_PAGE.game.key}
          />
        </div>
      </Demo>
      <Demo label="The Games button open: a grid of the pages, the current one marked">
        <div className="min-h-56">
          <div className="relative">
            <GameNav
              games={GAME_PAGE.games}
              scope={scope}
              current={GAME_PAGE.game.key}
              open
            />
          </div>
        </div>
      </Demo>
      <Demo label="24 pages, open: the grid at every width">
        <div className="min-h-[41rem] sm:min-h-[29rem] lg:min-h-[23rem] xl:min-h-[20rem]">
          <div className="relative">
            <GameNav
              games={GAME_NAV_ALL}
              scope={scope}
              current={GAME_PAGE.game.key}
              open
            />
          </div>
        </div>
      </Demo>
      <Demo label="16 modes: past 10, a select at every width, Fours marked as the mode played most">
        <ModeSwitcher page={GAME_PAGE} scope={scope} />
      </Demo>
      <Demo label="7 modes: a select on phones, links from md up, Fours marked by a gold square">
        <ModeSwitcher page={SEVEN_MODES} scope={scope} />
      </Demo>
      <Demo label="7 modes: another mode, the first hovered" force="hover">
        <ModeSwitcher page={{ ...SEVEN_MODES, mode: "solo" }} scope={scope} />
      </Demo>
      <Demo label="Duels tabs at every width: modes above Bridge's submodes, with Classic marked as selected">
        <div className="flex flex-col gap-4">
          <GameHeader page={SUBMODE_PAGE} heading={SUBMODE_PAGE.heading} />
          <ModeSwitcher page={SUBMODE_PAGE} scope={scope} />
          <ModeSwitcher page={SUBMODE_PAGE} scope={scope} kind="submode" />
        </div>
      </Demo>
      <Demo label="45 modes: a select at every width, the player's kit marked">
        <ModeSwitcher
          page={{ ...GAME_PAGE, modes: MANY_MODES }}
          scope={scope}
        />
      </Demo>
      <Demo
        label="Headline table: Final and Normal over the kills rows, every stat opens its leaderboard at the player (the first hovered)"
        force="hover"
      >
        <StatPanel section={HEADLINE} username={username} headline />
      </Demo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Demo
          label="A titled section, the first stat focused"
          force="focus-visible"
        >
          <StatPanel section={RESOURCES} username={username} />
        </Demo>
        <Demo label="A stat without a leaderboard: no link">
          <StatPanel
            section={{
              title: null,
              rows: [[{ ...TOKENS, leaderboard: null }]],
            }}
            username={username}
          />
        </Demo>
        <Demo label="Hex colors, and a selection as a Label: value line">
          <StatPanel section={SELECTION_SECTION} username={username} />
        </Demo>
        <Demo label="The card's own heading, in its colors">
          <StatPanel
            section={{ ...RESOURCES, name: "§6Solo" }}
            username={username}
          />
        </Demo>
        <Demo label="A translated heading in the card's color">
          <StatPanel
            section={{ ...RESOURCES, color: "§b" }}
            username={username}
          />
        </Demo>
      </div>
      <Demo label="A list: the card's names, a time never set as N/A with no link">
        <ListPanel heading={BEST_TIMES_HEADING}>
          <DemoLines cells={BEST_TIMES} username={username} />
        </ListPanel>
      </Demo>
      <Demo label="A long list, folded behind its heading and count">
        <FoldedList
          heading={BEST_TIMES_HEADING}
          shown={BEST_TIMES.length}
          total={BEST_TIMES.length}
          filtering={false}
        >
          <DemoLines cells={BEST_TIMES} username={username} />
        </FoldedList>
      </Demo>
      <Demo label="A folded list the page's filter searches, opened on its matches with their count">
        <FoldedList
          heading={BEST_TIMES_HEADING}
          shown={MATCHED_TIMES.length}
          total={BEST_TIMES.length}
          filtering
        >
          <DemoLines cells={MATCHED_TIMES} username={username} />
        </FoldedList>
      </Demo>
      <Demo label="A list in the card's own formatting, bold only where the card is (titles)">
        <ListPanel heading={{ title: "game.sections.titles" }}>
          <DemoLines cells={TITLES} username={username} plain />
        </ListPanel>
      </Demo>
    </>
  );
}

function SearchSection() {
  // Fixture suggestions, so the open sheet always shows the same rows.
  const [client] = useState(() => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    queryClient.setQueryData(
      orpc.search.suggest.queryKey({ input: { query: "an" } }),
      SUGGESTIONS,
    );
    queryClient.setQueryData(
      orpc.search.guilds.queryKey({ input: { query: "st" } }),
      GUILD_SUGGESTIONS,
    );
    return queryClient;
  });
  const [sheet, setSheet] = useState<"players" | "guilds" | "recent">(
    "players",
  );

  return (
    <QueryClientProvider client={client}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Demo label="Regular">
          <Search />
        </Demo>
        <Demo label="Compact">
          <Search compact />
        </Demo>
        <Demo label="With a value">
          <Search defaultValue="anrie" />
        </Demo>
        <Demo label="Disabled">
          <Search compact disabled />
        </Demo>
        <Demo label="Custom placeholder">
          <Search compact placeholder="Find a player on this leaderboard" />
        </Demo>
        <Demo label="Keyboard focus" force="focus-visible">
          <Search compact />
        </Demo>
        <Demo
          label="Open: players, guilds, or recently viewed in an empty box"
          className="min-h-96 lg:col-span-2"
        >
          <div className="flex flex-col gap-4">
            <Tabs tab={sheet} onTabChange={setSheet}>
              <Tab tab="players" className="min-w-0">
                Players
              </Tab>
              <Tab tab="guilds" className="min-w-0">
                Guilds
              </Tab>
              <Tab tab="recent" className="min-w-0">
                Recent
              </Tab>
            </Tabs>
            <Focused key={sheet}>
              {sheet === "players" && (
                <Search compact defaultValue="an" className="max-w-96" />
              )}
              {sheet === "guilds" && (
                <Search
                  compact
                  target="guild"
                  defaultValue="st"
                  className="max-w-96"
                />
              )}
              {sheet === "recent" && (
                <Search compact recent className="max-w-96" />
              )}
            </Focused>
          </div>
        </Demo>
      </div>
    </QueryClientProvider>
  );
}

// The refresh action's outcomes, without the API.
const ok = async (): Promise<ActionResult<unknown>> => ({
  ok: true,
  data: null,
});
const limited = async (): Promise<ActionResult<unknown>> => ({
  ok: false,
  code: "TOO_MANY_REQUESTS",
  retryAfter: 125,
});
const answerUnavailable = async (): Promise<ActionResult<never>> => ({
  ok: false,
  code: "UNAVAILABLE",
});
const failing = async (): Promise<ActionResult<unknown>> => {
  throw new Error("The gallery's refresh always fails");
};

function RefreshSection() {
  // Built once, so the countdowns run against the clock the page loaded with.
  const [now] = useState(() => Date.now());
  // After hydration, so the clock script doesn't fill in the server's `now`.
  const hydrated = useHydrated();

  if (!hydrated) return null;

  const expired = {
    updatedAt: now - 17 * 60_000,
    expiresAt: now - 15 * 60_000,
  };

  return (
    <div className="flex flex-col gap-6">
      <Demo label="Ready">
        <RefreshBar {...expired} refresh={ok} />
      </Demo>
      <Demo label="Cooling down after an update">
        <RefreshBar
          updatedAt={now - 25_000}
          expiresAt={now + 95_000}
          refresh={ok}
        />
      </Demo>
      <Demo label="Updating">
        <AfterClick>
          <RefreshBar
            {...expired}
            refresh={() => new Promise<ActionResult<unknown>>(() => {})}
          />
        </AfterClick>
      </Demo>
      <Demo label="Over the Hypixel budget">
        <AfterClick>
          <RefreshBar {...expired} refresh={limited} />
        </AfterClick>
      </Demo>
      <Demo label="Hypixel didn't answer, or nothing answered within 10 s: the page keeps its stats">
        <AfterClick>
          <RefreshBar {...expired} refresh={answerUnavailable} />
        </AfterClick>
      </Demo>
      <Demo label="Failed (a 500 or a dropped connection)">
        <AfterClick>
          <RefreshBar {...expired} refresh={failing} />
        </AfterClick>
      </Demo>
    </div>
  );
}

function ResultSection() {
  return (
    <>
      <Demo label="Cards, with and without a guild tag">
        <ResultCards cards={RESULT_CARDS} query="an" />
      </Demo>
      <Demo label="No results">
        <ResultCards cards={[]} query="qqqqqq" />
      </Demo>
    </>
  );
}

function LeaderboardSection() {
  return (
    <>
      <Demo label="Rows: the top three, a highlighted row, a long name and nine digits">
        <LeaderboardBoxes page={LEADERBOARD_PAGE} />
      </Demo>
      <Demo label="Empty">
        <LeaderboardBoxes page={{ ...LEADERBOARD_PAGE, rows: [] }} />
      </Demo>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Demo label="Page nav, first page">
          <PageNav
            field={LEADERBOARD_PAGE.field}
            page={0}
            pages={LEADERBOARD_PAGE.pages}
          />
        </Demo>
        <Demo label="Page nav, last page">
          <PageNav
            field={LEADERBOARD_PAGE.field}
            page={LEADERBOARD_PAGE.pages - 1}
            pages={LEADERBOARD_PAGE.pages}
          />
        </Demo>
        <Demo label="Find a player">
          <FindPlayer
            field={LEADERBOARD_PAGE.field}
            pages={LEADERBOARD_PAGE.pages}
          />
        </Demo>
        <Demo label="Find a player: unknown and unranked">
          <div className="flex flex-col gap-4">
            <FindPlayer
              field={LEADERBOARD_PAGE.field}
              pages={LEADERBOARD_PAGE.pages}
              miss={{ kind: "unknown", name: "zzznotaplayer" }}
            />
            <FindPlayer
              field={LEADERBOARD_PAGE.field}
              pages={LEADERBOARD_PAGE.pages}
              miss={{ kind: "unranked", name: "oJakey" }}
            />
          </div>
        </Demo>
      </div>
    </>
  );
}

function SignatureSection() {
  return <SignaturePanel page={PLAYER_PAGE} />;
}

function HomeSection() {
  const [tab, setTab] = useState("casual");

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Demo label="Table cells">
          <div className="grid grid-cols-2 gap-2">
            <TableData title="Wins" value="2,904" color="text-mc-green" />
            <TableData title="WLR" value="2.41" color="text-mc-gold" />
          </div>
        </Demo>
        <Demo label="Sidebar">
          <Sidebar>
            <SidebarItem
              name="Tokens"
              value="1.2M"
              color="text-mc-dark-green"
            />
            <SidebarItem name="Iron" value="203,114" color="text-mc-gray" />
            <SidebarItem name="Gold" value="51,882" color="text-mc-gold" />
          </Sidebar>
        </Demo>
        <Demo label="Progression">
          <Progression
            label="Level"
            metric="EXP"
            progression={PROGRESSION}
            currentLevel="§6[412✫]"
            nextLevel="§6[413✫]"
          />
        </Demo>
        <Demo label="Nametag">
          <Nametag prefixName="§b[MVP§c+§b] anrie" />
        </Demo>
        <Demo label="Command chip">
          <p className="mc-crisp text-mc-1.5">
            Run <Command command="/bedwars" /> in any server.
          </p>
        </Demo>
        <Demo label="Tabs" className="sm:col-span-2">
          <Tabs tab={tab} onTabChange={setTab}>
            <Tab tab="casual" className="min-w-0">
              Casual
            </Tab>
            <Tab tab="pvp" className="min-w-0">
              PvP
            </Tab>
            <Tab tab="classic" className="min-w-0">
              Classic
            </Tab>
          </Tabs>
        </Demo>
      </div>
      <Demo label="Carousel">
        <Carousel>
          <Box className="w-64">The first card</Box>
          <Box className="w-64">The second card</Box>
          <Box className="w-64">The third card</Box>
        </Carousel>
      </Demo>
    </>
  );
}

const ICONS = [
  Logo,
  LogoError,
  Board,
  Caret,
  Check,
  Chevron,
  Cross,
  Menu,
  RefreshIcon,
  SearchIcon,
];
const SOCIAL_ICONS = [Discord, GitHub, Patreon, Twitter, YouTube];
const PLACEHOLDER_ICONS = [Forums, Instagram, TikTok, Twitch];

function MediaSection() {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Demo label="Skin">
          <Skin uuid={ANRIE_UUID} className="h-64" />
        </Demo>
        <Demo label="Skin bust">
          <SkinBust uuid={OJAKEY_UUID} className="h-40 w-28" />
        </Demo>
        <Demo label="Heads at 24, 32 and 64">
          <div className="flex items-end gap-4">
            <SkinHead uuid={ANRIE_UUID} size={24} />
            <SkinHead uuid={ANRIE_UUID} size={32} />
            <SkinHead uuid={OJAKEY_UUID} size={64} />
          </div>
        </Demo>
        <Demo label="Wordmark and brand">
          <div className="flex flex-col gap-4">
            <Wordmark className="text-mc-2" />
            <Brand />
          </div>
        </Demo>
      </div>
      <Demo label="Game icons">
        <ul className="flex flex-wrap gap-2">
          {GAME_ICONS.map((game) => (
            <li key={game}>
              <GameIcon game={game} />
            </li>
          ))}
        </ul>
      </Demo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(
          [
            ["Icons", ICONS],
            ["Social", SOCIAL_ICONS],
            ["Social, placeholders", PLACEHOLDER_ICONS],
          ] as const
        ).map(([label, icons]) => (
          <Demo key={label} label={label}>
            <ul className="flex flex-wrap items-center gap-4">
              {icons.map((Icon) => (
                <li key={Icon.name}>
                  <Icon className="size-8" />
                </li>
              ))}
            </ul>
          </Demo>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(["general", "bedwars", "bingo"] as const).map((background) => (
          <Demo key={background} label={`Background: ${background}`}>
            <div className="relative h-40 overflow-hidden">
              <Background background={background} className="h-full" />
            </div>
          </Demo>
        ))}
      </div>
    </>
  );
}

function ErrorSection() {
  return (
    <>
      <Demo label="Not found">
        <div className="flex flex-col">
          <NotFound />
        </div>
      </Demo>
      <Demo label="Error, with Try again: the API is down, or a page fails to load">
        <div className="flex flex-col">
          <ErrorPage
            error={new Error("The gallery's error")}
            reset={() => {}}
          />
        </div>
      </Demo>
    </>
  );
}

// The lookup's outcomes, without the API or Turnstile.
const lookupResult = (result: ActionResult<PlayerIdentity>) => async () =>
  result;
const LOOKUPS = [
  ["Looking up", () => new Promise<ActionResult<PlayerIdentity>>(() => {})],
  [
    "Hypixel doesn't know the name",
    lookupResult({ ok: false, code: "NOT_FOUND" }),
  ],
  ["Hypixel didn't answer, or nothing answered within 10 s", answerUnavailable],
  [
    "Over the Hypixel budget, with the wait",
    lookupResult({ ok: false, code: "TOO_MANY_REQUESTS", retryAfter: 125 }),
  ],
  [
    "The verification didn't go through",
    lookupResult({ ok: false, code: "VERIFICATION" }),
  ],
  [
    "Failed (a 500 or a dropped connection)",
    async (): Promise<ActionResult<PlayerIdentity>> => {
      throw new Error("The gallery's lookup always fails");
    },
  ],
] as const;

function LookupSection() {
  return (
    <>
      <Demo label="An unknown player, with the lookup (no Turnstile widget in the gallery) and this browser's recently viewed players">
        <div className="flex flex-col">
          <PlayerNotFoundView
            name="zzznotaplayer"
            turnstileSiteKey=""
            lookup={LOOKUPS[0][1]}
            recent
          />
        </div>
      </Demo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LOOKUPS.map(([label, lookup]) => (
          <Demo key={label} label={label}>
            <AfterClick>
              <LookupButton
                name="zzznotaplayer"
                turnstileSiteKey=""
                lookup={lookup}
              />
            </AfterClick>
          </Demo>
        ))}
      </div>
      <Demo label="Bingo: an unknown player, sent to their player page to look them up">
        <div className="flex flex-col">
          <BingoPlayerNotFound name="zzznotaplayer" />
        </div>
      </Demo>
    </>
  );
}

function EmptySection() {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Demo label="A player with no game stats">
        <GameGrid games={[]} scope={{ kind: "player", name: "ZeroStats" }} />
      </Demo>
      <Demo label="A game the player has never played (also Quests with none done)">
        <NeverPlayed name="ZeroStats" game="BedWars" />
      </Demo>
      <Demo label="A game page's filter that matches nothing">
        <div className="flex flex-col gap-4">
          <FilterBox
            value="zzz"
            onChange={() => {}}
            label={t("game.filter")}
            count={t("filter.count", { shown: "0", total: "12" })}
          />
          <NoStatMatches query="zzz" />
        </div>
      </Demo>
      <Demo label="Leaderboards: a filter that matches nothing">
        <NoMatches query="zzzz" />
      </Demo>
      <Demo label="Leaderboards: the list for the filter didn't load">
        <div className="flex flex-col gap-4">
          <FilterBox
            value="bw"
            onChange={() => {}}
            label={t("leaderboards.filter")}
          />
          <ListFailed />
        </div>
      </Demo>
    </div>
  );
}

function NavigationSection() {
  return (
    <Demo label="Progress bar, after a navigation has taken 300 ms (the page stays until the next one is ready)">
      <div className="relative h-11 bg-black/50">
        <ProgressBar label="Loading" className="absolute" />
      </div>
    </Demo>
  );
}
