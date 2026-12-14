# Deadspan: Outpost: ops notes

Outpost is the second Mini App on the existing bot **@DeadspanGameBot** (the same bot and the same Cloudflare Worker as Deadspan). Do not create a new bot, and do not edit the Deadspan Mini App that is already on that bot. `/newapp` adds another app beside it.

The Pages build is `https://curtisrobertrc-droid.github.io/deadspan-outpost/`. It calls `Telegram.WebApp.ready()` and `expand()`, sizes the stage from `viewportStableHeight` and the safe-area insets, and uses the Telegram BackButton to step out of a shop, a paused night, or the results screen. It does not load the Y8 SDK and it does not request ads. Invite links and challenge links use the Outpost direct link, not the bot root:

- Invite: `https://t.me/DeadspanGameBot/outpost?startapp=ref_<telegram user id>`
- Challenge: `https://t.me/DeadspanGameBot/outpost?startapp=ch_<score>_<telegram user id>`

Opening a `ch_` link shows a banner that says `Beat N`, where N is that score. The banner is only the number. There is no name and no message from the other player.

## BotFather: add the Outpost Mini App

Rob does this in Telegram, in a chat with **@BotFather**. The photo is already in the repo at `assets/telegram/miniapp-photo-640x360.png` (640×360 PNG). Send that file when BotFather asks for the photo.

1. Open **@BotFather** and send `/newapp`.
2. BotFather asks which bot gets the Web App. Choose **@DeadspanGameBot**. Do not choose a different bot, and do not send `/newbot`.
3. BotFather asks for a title. Send `Deadspan: Outpost`.
4. BotFather asks for a short description. Send `Merge turrets, hold the wall, survive the night. Free zombie tower defence.`
5. BotFather asks for a photo, 640×360 JPEG or PNG. Send the file `assets/telegram/miniapp-photo-640x360.png`.
6. BotFather asks for a GIF demo and says `/empty` skips it. Send `/empty`.
7. BotFather asks for the Web App URL. Send `https://curtisrobertrc-droid.github.io/deadspan-outpost/`
8. BotFather asks for a short name (a–z, 0–9 and underscores, 3–30 characters) used in the t.me link. Send `outpost`.

BotFather then shows the new app. The link is `https://t.me/DeadspanGameBot/outpost`. The main Deadspan app and the bot's Play menu button stay pointed at the bridge runner.

If BotFather says the short name is already taken on this bot, stop and don't rename the existing Deadspan app. Pick another unused short name and tell us, because `js/config.js` `MINI_APP_SHORT_NAME` has to match it.

To change the photo or URL later, send `/editapp` to BotFather, choose @DeadspanGameBot, then choose **Outpost** (`outpost`), not the original Deadspan app.

## Ads, Stars, leaderboards

- AdsGram: add a second Rewarded block in the same AdsGram platform and paste its blockId into `js/config.js`. Until that id is set, the Pages build shows no ad buttons and does not load the AdsGram script.
- Stars SKUs (already in the shared Worker `PRODUCTS`): `op_pass` (150 Stars, premium cosmetic track) and `op_gold` (100 Stars, gold turret / wall / tracer cosmetics). Coin packs are not sold.
- Leaderboards / Stars backend: shared with Deadspan, see deadspan/docs/LEADERBOARDS.md (`BACKEND_URL` is `https://deadspan-bot.curtis-robert-rc.workers.dev`). Inside Telegram, "Challenge a friend" asks that Worker `POST /shareprep` for a prepared message and then calls `WebApp.shareMessage`. If that id doesn't come back, it opens `t.me/share/url` with the challenge link.
- Cross-platform board: `CFG.ARCADE_URL` (default `https://deadspan-arcade.curtis-robert-rc.workers.dev`). Scores post to `POST /api/scores` with `platform: "telegram"` when Telegram `initData` is present, and `web` / `y8` / `itch` / `arcade` otherwise. Nicknames come from `GET /api/nickname-words` only. `?arcade=1` hides invites, the challenge button and watch-ad buttons.
