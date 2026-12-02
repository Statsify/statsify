<div align="center">

<img src="https://raw.githubusercontent.com/Statsify/statsify/main/assets/public/logos/logo_52.png" alt="Statsify" />

# Statsify
A Hypixel and Minecraft focused Discord Bot

</div>

## 💻 Developing
### ⚒️ Requirements
-   [`Node.js`]: For running code (`24.7.0`)
-   [`Rust`]: For skin rendering (`v1.89.0`)
-   [`Wasm Pack`]: For skin rendering on the web (`v0.12.1`)
-   [`pnpm`]: Installing packages and running scripts (`npm install -g pnpm`)
-   [`MongoDB`]: For Persistent data ([`Atlas`])
-   [`Redis`]: For Leaderboards ([`Redis Cloud`])
-   [`RediSearch`]: For Autocomplete *optional*
-   [`Hypixel API Key`]: For requesting Hypixel data, create an API Key on [developer.hypixel.net](https://developer.hypixel.net/dashboard)


### 🖼️ Assets
* Public assets for development are included in `assets/public`
* In addition, you must provide a 1.8.9 texture pack in the `assets/public/minecraft-textures/default`

### 🚀 Running
* The codebase is split into apps and packages
* Set up a `config.js` file in the root of the project following the `config.schema.js` file (copy paste it over and fill it in)
* Pull the git submodules (`git submodule update --init`)
* Use `pnpm build` to build all packages and apps,
* Use `pnpm build:watch` to watch files and build them while you code
* Use `pnpm {appName} start` to run an app, eg `pnpm api start` to run the API

### 🤖 Other Important commands
```bash
# Change things in a package/app
$ pnpm workspace {app or package name} {command}

# Example: Adding a dependency
$ pnpm workspace {app or package name} add {dependency}

# Linting
$ pnpm lint

# Testing
$ pnpm test

# Type Testing
$ pnpm typecheck
```

## 🚢 Deploying
* Pushing a `v*` tag builds the images on the server and deploys them with `deploy/deploy.sh`
* The API and Discord bot run in two slots, blue and green. A deploy starts the new release in the idle slot, waits until it's healthy, points the `edge` nginx at it, then stops the old slot once its requests finish
* The support bot, verify server and leaderboard limiter run once and are replaced after the switch. If they don't start, the deploy puts the old release back
* To roll back, run the Deploy workflow with "rollback" checked, or `deploy/deploy.sh rollback` on the server. Older releases deploy by running the workflow on their tag
* The apps read the server's `/home/config.js`, so restart them after changing it

```bash
# Showing the live slot and what each slot runs
$ deploy/deploy.sh status

# Following an app's logs (the API and bot are in statsify-blue or statsify-green)
$ docker compose -p statsify logs -f support-bot
$ docker compose -p statsify-blue logs -f api

# Restarting an app after a config change
$ docker compose -p statsify-blue restart api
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
[`redisearch`]: https://redis.io/docs/stack/search/quick_start/
[`wasm pack`]: https://rustwasm.github.io/wasm-pack/