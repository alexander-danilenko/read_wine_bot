<p align="center">
  <img src="docs/assets/header.svg" alt="read_wine_bot: one bot, one channel, many tools" width="100%">
</p>

<p align="center">
  <a href="https://t.me/read_wine_bot"><img src="https://img.shields.io/badge/Telegram-@read__wine__bot-26A5E4?logo=telegram&logoColor=white" alt="Telegram: @read_wine_bot"></a>
  <img src="https://img.shields.io/badge/Go-1.27-00ADD8?logo=go&logoColor=white" alt="Go 1.27">
  <img src="https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 18">
  <img src="https://img.shields.io/badge/languages-🇺🇦%20uk%20·%20🇬🇧%20en-8B1E3F" alt="Languages: Ukrainian, English">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="License: MIT"></a>
</p>

# 🍷 read_wine_bot

[@read_wine_bot](https://t.me/read_wine_bot) is the helper bot of the [@read_wine](https://t.me/read_wine) Telegram channel. It does routine jobs for the channel and its admins. Giveaways are the first job.

One copy of the bot works for one channel only: its **primary channel**. The `PRIMARY_CHANNEL_ID` setting identifies this channel. Other channels can connect only as giveaway partners. To use the bot for your channel, [host your own copy](#-self-hosting) with your own bot token.

| | |
| --- | --- |
| **For** | The primary channel and its admins. Giveaway partners take part in its giveaways |
| **Jobs** | Giveaways and channel analytics |
| **Languages** | 🇺🇦 Ukrainian (default) and 🇬🇧 English. Each user selects a language in the settings of the Mini App |
| **Stack** | Go 1.27, PostgreSQL 18, and a React Mini App inside one static binary |

## ✨ What the bot does

- 🎁 **Giveaways.** The bot attaches a join button to a channel post. After the end time, the winner draw selects the winners at random. Admins examine the winners in results review. Then the bot publishes the results as a reply to the post.
- 📈 **Channel analytics.** The bot records each membership event and each channel post. These records show which invite links bring subscribers that stay, and which posts come before subscribers leave. The SQL queries are in [`docs/channel-analytics.md`](docs/channel-analytics.md).

Admins do their work in a Telegram Mini App. The Mini App opens from the chat with the bot.

## 👥 Who sees what

The bot reads the role of each user from Telegram on each request. As a result, a change of rights has an effect immediately.

| Role | Who | What they can do |
| --- | --- | --- |
| **Full admin** | The owner of the primary channel, or an admin there with **Post messages** and **Edit messages of others** | Create giveaways and run results review. To change or cancel a giveaway, the full admin must also be its creator |
| **Read-only admin** | Each other admin of the primary channel | See each giveaway and each results review. Change nothing |
| **Partner** | All other users | See one screen: their giveaway partners, and the link that connects one more channel |

## 🎁 How a giveaway works

```mermaid
flowchart LR
    A["📱 A full admin opens the Mini App<br/>and pastes a post link"] --> B["⚙️ Giveaway setup<br/>end time, winner count, button text"]
    B --> C["🎟️ The join button<br/>appears under the post"]
    C --> D["👆 Subscribers tap the button<br/>and become participants"]
    D --> E["⏰ After the end time:<br/>winner draw"]
    E --> F["🔍 Results review:<br/>admins reroll winners"]
    F --> G["📣 Publish the results<br/>as a reply to the post"]
    F --> H["🤫 Or skip:<br/>close without a reply"]
```

In results review, admins see the winner subscriptions: the channels that each winner subscribes to.

## 🤝 Connect a giveaway partner

A giveaway partner is a channel that runs giveaways together with the primary channel. Winners are expected to subscribe to it too. The bot is an admin there only to read winner subscriptions. The bot does not post in that channel.

1. Send `/start` to the bot, then open the Mini App.
2. Open the **Connect a channel** link and select your channel. Telegram adds the bot as an admin with all rights off.
3. Tap **Refresh**. Your channel appears in the list.

Telegram shows subscriptions only to admins. That is why the bot must be an admin. If the bot has a right other than **Manage chat**, the list shows a warning.

To end the partnership, remove the bot from the admins of your channel.

## 🚀 Self-hosting

One copy of the bot works for one channel. As a result, your channel needs its own bot.

### Prerequisites

- A server that the internet can reach. It needs a domain with HTTPS and a proxy to the port of the bot (`8080` by default).
- PostgreSQL 18.
- A bot token from [@BotFather](https://t.me/BotFather).
- The ID of your channel. To get it, forward a channel post to [@userinfobot](https://t.me/userinfobot). The reply is a negative number, for example `-1001234567890`. The ID does not change when you rename the channel.

Telegram loads the Mini App on the devices of users. As a result, `localhost` and private addresses do not work.

### Setup

1. Add the bot to your channel as an admin with only **Post messages** and **Edit messages of others**: `https://t.me/<your_bot>?startchannel&admin=post_messages+edit_messages`.
2. Download the archive for your platform from the [latest release](https://github.com/alexander-danilenko/read_wine_bot/releases/latest). The binary contains the Mini App.
3. Unpack the archive.
4. Copy `.env.example` to `.env` in the directory of the binary.
5. Fill in the settings in `.env` (table below).
6. Run `./read_wine_bot`.

| Setting | Required | Description |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | yes | The bot token from [@BotFather](https://t.me/BotFather) |
| `DATABASE_URL` | yes | `postgres://user:password@host:port/database`. The bot creates and migrates the tables when it starts |
| `APP_URL` | yes | The public `https://` URL of the Mini App |
| `PRIMARY_CHANNEL_ID` | yes | The ID of your channel from [@userinfobot](https://t.me/userinfobot) |
| `LISTEN_ADDR` | no | The address where the Mini App and its API listen. The default is `:8080` |

When the bot starts, it checks each setting, the database, and its rights in the channel. If one check fails, the bot stops with an error.

## 🛠️ Development

### What you need

- [Go](https://go.dev/dl), the version in [`go.mod`](go.mod).
- [Node.js](https://nodejs.org), the version in [`web/.nvmrc`](web/.nvmrc). To install it, run `nvm install` in `web/`.
- [PostgreSQL](https://www.postgresql.org) 18.
- Optional, but recommended: [Caddy](https://caddyserver.com) for local HTTPS in front of the bot. The steps below use Caddy. Telegram opens the Mini App only over HTTPS, so a different HTTPS proxy also works.
- A test bot from [@BotFather](https://t.me/BotFather) and a test channel. Do not use your production bot.
- Telegram Desktop on the same computer, to open the Mini App.

On macOS, run `brew install go nvm caddy`.

### Run it

```sh
git clone https://github.com/alexander-danilenko/read_wine_bot.git && cd read_wine_bot
make                    # setup: Go modules, the Mini App's npm packages, and .env from .env.example
                        # fill in .env with development values, with APP_URL=https://bot-local.readwine.com.ua
docker compose up -d db # optional: PostgreSQL 18 matching DATABASE_URL in .env.example
echo "127.0.0.1 bot-local.readwine.com.ua" | sudo tee -a /etc/hosts
sudo caddy start        # serves the Caddyfile: local HTTPS in front of :8080
make run                # builds the Mini App and runs the bot
```

## 📄 License

[MIT](LICENSE)
