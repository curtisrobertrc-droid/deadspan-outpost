# Deadspan: Outpost, the merge tower defence

Game #2 from **Deadspan Arcade**. A free, one-thumb zombie tower defence for **Telegram Mini Apps** that also runs in any mobile browser.

**Play:** https://curtisrobertrc-droid.github.io/deadspan-outpost/
More from Deadspan Arcade: [Deadspan](https://curtisrobertrc-droid.github.io/deadspan/), the zombie bridge runner.

## How it plays
- The horde walks down toward your wall. Your turrets sit in a 5×3 compound behind it and fire automatically at whatever is closest to the wall.
- **DEPLOY** (bottom button) spends scrap on a random Lv 1 turret. **Drag two turrets with the same number together to merge them** into the next tier: Pistol → Rifle → MG → Shotgun → Rocket (splash) → Tesla (chain) → Laser (pierce) → Railstorm → Flamer (cone) → Frost (slow) → Mortar (arcing splash) → Apex (pierce).
- **Multipliers:** kill streaks build a scrap **combo multiplier** (up to ×5). Tap parachuting **supply drops** for scrap, ×2 fire-rate frenzy, a free turret or wall repair.
- Every 3 waves you **pick 1 of 3 perks** (roguelite). Each night has 8 waves, and every 3rd night ends with a boss.
- Enemy types: walkers, runners, brutes (heavy wall damage), spitters (stop short and lob acid at the wall) and the boss. From night 4 the walker band also includes crawlers, bloaters (they pop), leapers, shielded zombies and screamers. Nights 1–3 use the original mix. The fairness sim still eases a night the bot cannot clear.
- Meta progression with coins: turret damage, starting scrap, wall armour, lucky deploys. Plus a daily supply streak and invite links.
- **Daily challenge.** One fixed run per Europe/London calendar day, the same for every player. The date seeds the wave list, the order of special and boss zombies, starting scrap, starting coins, and two modifiers. Defend is unchanged and still uses your upgrades. Daily gives everyone the same loadout. One scored attempt per day, plus practice runs that do not change the score, the streak, or your coins. A 7-day streak unlocks the Dawn Watch turret finish, a cosmetic with no gameplay effect. The supply drop button is labelled Supply.

## Monetisation hooks (disabled until configured in `js/config.js`)
- AdsGram rewarded: double coins, rebuild the wall once per night, double the daily reward.
- Telegram Stars: fixed coin packs (`op_coins_5k`, `op_coins_15k`) via the shared Deadspan Worker (see the Deadspan repo, `backend/` and `docs/AUTOMATION-PLAN.md`). These SKUs are already in the Worker's `PRODUCTS`, and credits are kept per game.
- No token, no paid random rewards, no paid-entry prizes.

## Y8 build
The root `index.html` is the GitHub Pages / Telegram / itch.io / Kongregate build. It does not load the Y8 SDK and does not request ads (the Kongregate submission has no third-party ads).

`python3 tools/build_y8.py` writes both release zips, each with `index.html` at the archive root:

- `dist/deadspan-outpost-web.zip` is the ads-off build (GitHub Pages, itch.io, Telegram, Kongregate). It does not load the Y8 SDK.
- `dist/deadspan-outpost-y8.zip` (and `dist/y8/`) sets `window.PORTAL = 'y8'` and loads `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js`. Ads (interstitial between waves and at game over, rewarded on the existing double-coins / rebuild-wall / daily-double buttons) run only in that build. Gameplay pauses and the synth mutes inside the SDK's before-ad callback, and resumes in the after-ad callback.

## Shared leaderboard
`CFG.ARCADE_URL` in `js/config.js` is the only base URL (default `https://deadspan-arcade.curtis-robert-rc.workers.dev`). Endless nights post `{game:'outpost', nickname, avatar, score, platform, runMs}` to `POST /api/scores` and read `GET /api/scores?game=outpost&period=week|all&limit=20`.

Daily scores are not posted on that weekly board. The client asks `GET /api/scores?game=outpost&period=day&date=YYYY-MM-DD&limit=20` and only treats the board as live when the JSON echoes `game: "outpost"`, `period: "day"`, `date` equal to that London day, and an `entries` array. Until then the daily results say the board is on this device and the best stays in the save. A POST is sent only after that GET succeeds, with the same `period` and `date` fields, and the response has to echo them. The live service currently returns `400` `Period must be week or all` for `period=day`, ignores a `date` query on `period=week`, and returns `400` `Game is not supported` for `game=outpost-daily`. It needs to store `period=day` rows in their own bucket per London date, separate from `period=week` and `period=all`, without adding a new game id. Nicknames are two words picked from `GET /api/nickname-words` (or the built-in list if that request fails). There is no text field for a name. The platform is `itch`, `y8`, `web`, `telegram` or `arcade`, from the hostname, with Telegram and `?arcade=1` as the cases a hostname cannot see. Inside a Deadspan Arcade iframe the game also does `window.parent.postMessage({type:'deadspan-arcade:score', score}, '*')` on game over. `?arcade=1` hides the Telegram invite and every watch-ad button. If the board cannot be reached, the run still ends and the best score stays on the device. The service needs to allow the game's origin (`Access-Control-Allow-Origin`) on `GET /api/nickname-words`, `GET /api/scores` and `POST /api/scores`, including the OPTIONS preflight for the JSON post. Until that is in place the browser logs the failed fetch and the game keeps the built-in word list.

## Dev
- `?bot=1` self-play bot (auto deploy, merge, pick perks), used for balancing, screenshots and clips. `?devads=1` previews ad buttons with a fake ad.
- Balance (phone-size viewport, bot that buys upgrades with its coins, up to 10 tries per night): a fast bot clears nights 1–17 at the first attempt, needs 6 tries on boss night 18 and stalls at boss night 21. A slower, human-paced bot (1.5 s reactions, ignores supply drops) starts losing wall around night 12, needs retries on nights 15–16 and stalls at boss night 18.
- Shared shell with Deadspan: `platform.js`, `ads.js`, `payments.js`, `audio.js`. The battlefield is the painted 2D canvas. Sound, including the layered music, is synthesised. No trackers and no new ad calls.
- Graphics defaults to auto (high on desktop, medium on phones, low on very small devices) and steps down if play stays under 50fps. Settings can lock auto, high, medium or low. `?q=low|medium|high` locks it for a session. It only changes how many lights, particles and parallax layers are drawn.
- Run locally: `python3 -m http.server 8000`

## Why it is 3D
The old backdrop was one still image with the turrets drawn flat on top, so the street never had a camera. A perspective camera, with the horde small at the far end and the compound large in front, is the thing that stops it reading as a mock-up. The phone budget stays intact because each zombie is one shared skeleton clip (a lower triangle mesh on the low tier, and the mixer steps at 15Hz there), the pixel ratio is capped, bloom runs at about a third of the resolution, and real shadow maps are high quality only. A parallax card stack would still have been paper on a photo.
