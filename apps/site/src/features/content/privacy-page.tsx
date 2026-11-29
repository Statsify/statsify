/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/* eslint-disable react/no-unescaped-entities --
 * English reading text, with its apostrophes and quotes as written
 */

import {
  KeyTable,
  LegalPage,
  type LegalSection,
  List,
  Paragraph,
  Subheading,
  TextEmail,
  TextLink,
} from "./text-page";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";

const UPDATED = "2026-10-22";

const discord = <TextLink href="/discord">Statsify Discord</TextLink>;

// One policy for the bot and the site.
const sections = (mail: ReactNode): LegalSection[] => [
  {
    id: "who",
    title: "Who's Responsible",
    body: (
      <>
        <Paragraph>
          Statsify's owners, who operate Statsify (statsify.net) from the United
          States, decide how this data is used.
        </Paragraph>
        <Paragraph>
          Privacy contact: {mail}. You can also open a ticket in the {discord}.
          Security problems go to the same address.
        </Paragraph>
      </>
    ),
  },
  {
    id: "players",
    title: "Hypixel Players",
    body: (
      <>
        <Paragraph>
          When anyone looks a player up, on this site or with the bot, Statsify
          fetches the player's public stats from Hypixel's API, and their name,
          UUID and skin from Minecraft's account servers. It keeps them so pages
          load quickly, so leaderboards can rank the player, and so the bot can
          show how their stats change over time. That includes players who have
          never used Statsify.
        </Paragraph>
        <Paragraph>
          Statsify does this on the basis of its legitimate interest in showing
          stats that Hypixel makes public.
        </Paragraph>
        <Paragraph>
          To have your stats removed, or to object, email {mail}. We'll ask you
          to show the account is yours, usually by linking it with the bot's
          verify command. Removal deletes the player record Statsify keeps, and
          takes you out of player search and off Statsify's leaderboards. The
          bot's session history is stored apart from that record and deleted
          separately. Your stats stay public on Hypixel, so a later lookup could
          save them again.
        </Paragraph>
      </>
    ),
  },
  {
    id: "bot",
    title: "The Discord Bot",
    body: (
      <>
        <Paragraph>
          When you link your Minecraft account with the verify command, Statsify
          keeps your Discord ID and your Minecraft UUID, so commands can show
          your stats without your name. It also keeps the settings you pick,
          such as your card's theme and language, whether you're a member or
          booster of the {discord}, and your premium tier if you support
          Statsify.
        </Paragraph>
        <Paragraph>
          Run the unverify command to unlink your account. That removes your
          Minecraft UUID and records when you unlinked, but keeps your Discord
          ID and settings.
        </Paragraph>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Site Accounts",
    body: (
      <>
        <Paragraph>
          When you log in to statsify.net with Discord, Statsify keeps your
          Discord user ID and when your account was made. Discord also sends
          your username and avatar, which Statsify doesn't keep. It never sees
          your email or password.
        </Paragraph>
        <Paragraph>
          Your account keeps the Minecraft profiles you link, by UUID, with when
          each was linked. Logging in links the profile you verified with the
          bot's verify command, and making a profile your primary one verifies
          it with the bot too. If someone else verifies one of your profiles
          with the bot, it leaves your account, which keeps a note of which
          profile left and when until you dismiss it.
        </Paragraph>
        <Paragraph>
          Logging in sets three cookies. statsify_session holds a random token
          that keeps you logged in for 30 days. Statsify keeps only a hash of
          it, deleted when you log out or the 30 days end. statsify_account
          holds your primary profile's UUID for 30 days, so the header can show
          it, and only your browser reads it. statsify_login_state lasts up to
          10 minutes while you log in, to check that the login coming back from
          Discord is the one you started.
        </Paragraph>
        <Paragraph>
          You can unlink a profile on your account page at any time. To delete
          your account, email {mail}.
        </Paragraph>
      </>
    ),
  },
  {
    id: "site",
    title: "Visiting statsify.net",
    body: (
      <>
        <Subheading>Your IP Address</Subheading>
        <Paragraph>
          Statsify uses your IP address to limit how often you can update or
          look up players, so no one can use up its share of Hypixel's API, and
          how often you can log in. Opening a profile can update it from
          Hypixel, which counts toward the same limit. The count is kept for 5
          minutes, then deleted. Each of those updates and lookups, and each
          login, also sends your IP address to Cloudflare Turnstile, which
          checks that you're a person.
        </Paragraph>
        <Subheading>Logs</Subheading>
        <Paragraph>
          The site runs behind Cloudflare and nginx, which log each request: the
          page, the time, your IP address and your browser's user agent. The
          logs are kept for 14 days.
        </Paragraph>
        <Subheading>Error Reports</Subheading>
        <Paragraph>
          When something breaks, in your browser or on the server, an error
          report goes to Sentry: the page's address, the error, and your browser
          and operating system. For some visits, it also gets how long the page
          took to load. Reports are kept for 90 days. Sentry doesn't store IP
          addresses.
        </Paragraph>
        <Subheading>In Your Browser</Subheading>
        <Paragraph>
          The site remembers the players you viewed recently in your browser's
          storage, so it can show them to you again. The list stays on your
          device, but to fill in each player's card the site asks Statsify for
          them by their saved name, and sometimes by UUID. Clearing the site's
          data in your browser deletes the list.
        </Paragraph>
        <Subheading>Cookies</Subheading>
        <Paragraph>
          Statsify sets cookies only when you log in, as Site Accounts
          describes. Cloudflare may set its own security cookies to tell people
          from bots, such as __cf_bm, which expires after 30 minutes. They're
          used for security, not tracking.
        </Paragraph>
      </>
    ),
  },
  {
    id: "analytics",
    title: "Analytics",
    body: (
      <Paragraph>
        Statsify doesn't use an analytics service. The only measurement is the
        page load timing that Sentry gets for some visits.
      </Paragraph>
    ),
  },
  {
    id: "ads",
    title: "Ads",
    body: (
      <Paragraph>
        Statsify shows no ads, and nothing it keeps is used for advertising.
      </Paragraph>
    ),
  },
  {
    id: "sharing",
    title: "Who Else Handles It",
    body: (
      <>
        <Paragraph>
          Statsify never sells data. These services handle some of it to run
          Statsify:
        </Paragraph>
        <List>
          <li>
            Cloudflare, which carries the site's traffic, protects it and runs
            Turnstile.
          </li>
          <li>Sentry, which keeps error reports and page load timing.</li>
          <li>
            Discord, which carries the bot's commands and the site's logins
            under its own privacy policy.
          </li>
          <li>
            Hypixel and Minecraft's account servers, where stats, names and
            skins come from. Statsify sends them the names and UUIDs it looks
            up.
          </li>
          <li>
            Patreon, if you support Statsify there, under its own privacy
            policy.
          </li>
        </List>
        <Paragraph>
          Statsify stores the data it keeps in the United States. If you're
          outside the United States, your data goes there: Statsify collects it
          from you directly, and Cloudflare and Sentry handle data from the EEA,
          the UK and Switzerland under the EU-U.S. Data Privacy Framework and
          its UK and Swiss extensions, or the EU's Standard Contractual Clauses.
        </Paragraph>
      </>
    ),
  },
  {
    id: "retention",
    title: "How Long It's Kept",
    body: (
      <KeyTable
        head={["Data", "Kept"]}
        rows={[
          ["IP address counts", "5 minutes"],
          ["Request logs", "14 days"],
          ["Error reports", "90 days"],
          [
            "Linked Minecraft account",
            "Until you unlink it with the unverify command",
          ],
          ["Discord ID and settings", "Until you ask for them to be deleted"],
          [
            "Site accounts and their profiles",
            "Until you unlink a profile, or ask for the account to be deleted",
          ],
          ["Login sessions", "30 days, or until you log out"],
          [
            "Hypixel players' stats",
            "Until the player asks for them to be removed",
          ],
          ["Recently viewed players", "On your device, until you clear them"],
        ]}
      />
    ),
  },
  {
    id: "rights",
    title: "Your Rights",
    body: (
      <>
        <Paragraph>
          Wherever you live, you can ask for a copy of your data, and have it
          corrected or deleted.
        </Paragraph>
        <Paragraph>
          In the EEA, the UK and Switzerland, you can also object to how it's
          used, ask for it in a portable format, and complain to your data
          protection authority.
        </Paragraph>
        <Paragraph>
          In US states with privacy laws, you can ask what Statsify knows about
          you and have it deleted. Statsify doesn't sell or share personal
          information, so there's nothing to opt out of.
        </Paragraph>
        <Paragraph>
          Email {mail} or open a ticket in the {discord}. To check a request is
          yours, we'll ask you to link the account with the bot's verify
          command, or to show it's yours another way.
        </Paragraph>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <Paragraph>
        Statsify isn't meant for children under 13, and doesn't knowingly
        collect their personal information. Discord accounts need the same
        minimum age. If you're a parent or guardian and think your child gave
        Statsify personal data, email {mail} and we'll delete it.
      </Paragraph>
    ),
  },
  {
    id: "changes",
    title: "Changes",
    body: (
      <Paragraph>
        When this policy changes, so does the date at the top. Big changes are
        also announced in the {discord}.
      </Paragraph>
    ),
  },
];

export function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <LegalPage
      title="Privacy Policy"
      updated={UPDATED}
      intro={
        <Paragraph>
          Statsify doesn't sell your data or use it for ads. This policy covers
          the Statsify Discord bot and statsify.net: what they collect, why, how
          long it's kept, and how to see, change or delete it. It's part of the{" "}
          <TextLink to="/{-$locale}/terms">Terms of Service</TextLink>.
        </Paragraph>
      }
      sections={sections(<TextEmail email={t("footer.email")} />)}
    />
  );
}
