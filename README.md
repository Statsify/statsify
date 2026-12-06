<div align="center">

<img src="https://raw.githubusercontent.com/Statsify/statsify/main/assets/public/logos/logo_52.png" alt="Statsify" />

# Statsify
A Hypixel and Minecraft focused Discord Bot

</div>

## 💻 Developing
### ⚒️ Requirements
-   [`Node.js`]: For running code (`26.14.0`, which pnpm downloads for you)
-   [`Rust`]: For skin rendering (`1.99`)
-   [`pnpm`]: Installing packages and running scripts (`12.16.1`)
-   [`MongoDB`]: For Persistent data ([`Atlas`], or locally with `compose.dev.yml`)
-   [`Redis`]: For Leaderboards and Autocomplete ([`Redis Cloud`], or locally with `compose.dev.yml`)
-   [`Hypixel API Key`]: For requesting Hypixel data, create an API Key on [developer.hypixel.net](https://developer.hypixel.net/dashboard)


### 🖼️ Assets
* Public assets for development are included in `assets/public`
* In addition, you must provide a 1.8.9 texture pack in the `assets/public/minecraft-textures/default`

### 🚀 Running
* The codebase is split into apps and packages
* Set up a `config.ts` file in the root of the project following the `config.schema.ts` file (copy paste it over and fill it in)
* Start MongoDB and Redis with `docker compose -f compose.dev.yml up -d`, which match the defaults in `config.schema.ts`
* Maintainers only: pull the private assets submodule (`git submodule update --init`). Without it, the code uses `assets/public`
* Use `pnpm build` to build all packages and apps,
* Use `pnpm build:watch` to watch files and build them while you code
* Use `pnpm {appName} start` to run an app, eg `pnpm api start` to run the API

### 🤖 Other Important commands
```bash
# Change things in a package/app
$ pnpm --filter {app or package name} {command}

# Example: Adding a dependency
$ pnpm --filter {app or package name} add {dependency}

# Formatting
$ pnpm fmt

# Linting
$ pnpm lint

# Testing
$ pnpm test

# Type Testing
$ pnpm typecheck
```

## 💁 Contributing
* Follow the guidelines in [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md)
* If you are unsure of anything join our [`Discord`] and then message, `@jacobkoshy`


## 😕 Help
* If you require support join our [`Discord`] and create a ticket in the `#create-ticket` channel

## 🔗 Links
- [`Website`]
- [`Bot Invite`]
- [`Discord`]
- [`Donate`]

## Showcase
<div align="center">

![Image](https://raw.githubusercontent.com/Statsify/statsify/main/examples/bedwars.png)
![Image](https://raw.githubusercontent.com/Statsify/statsify/main/examples/bedwars-leaderboard.png)
![Image](https://raw.githubusercontent.com/Statsify/statsify/main/examples/guild-overall.png)
![Image](https://raw.githubusercontent.com/Statsify/statsify/main/examples/tntgames-session.png)

</div>


<!-- LINKS -->
[`website`]: https://statsify.net
[`bot invite`]: https://statsify.net/invite
[`discord`]: https://statsify.net/discord
[`donate`]: https://statsify.net/donate
[`node.js`]: https://nodejs.org/en/download/current/
[`rust`]: https://rustup.rs/
[`redis`]: https://redis.io
[`mongodb`]: https://www.mongodb.com/
[`hypixel api key`]: https://api.hypixel.net
[`pnpm`]: https://pnpm.io/
[`atlas`]: https://www.mongodb.com/cloud/atlas/register
[`redis cloud`]: https://redis.com/try-free/