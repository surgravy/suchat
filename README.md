# su-chat — Suburban Upfitters Chat Script

FiveM resource: **`/do`** 3D line bubbles and common RP chat commands, with an optional minimal chat skin bundled as theme **`suChat`**.

This software is provided **as is**, without warranty of any kind. See [LICENSE](LICENSE).

## Requirements

- **FXServer** with the default **`chat`** resource.

## Install

1. Download the release archive and extract it. Your resources tree should include a folder named **`su-chat`** containing `fxmanifest.lua`, `config.json`, `client.js`, `server.js`, and the `theme` folder.
2. In `server.cfg`:

   ```cfg
   ensure chat
   ensure su-chat
   ```

3. Optional chat skin:

   ```cfg
   setr chat_theme suChat
   ```

4. Restart the server or `ensure su-chat`.

## Configuration

Edit **`config.json`** in the `su-chat` resource folder (same folder as `fxmanifest.lua`). Restart the resource or server after saving.

| Key | Meaning | Default |
|-----|---------|--------:|
| `durationMs` | How long `/do` 3D text stays visible (milliseconds) | `12000` |
| `maxRange` | Max distance (meters) for `/do` bubbles | `20` |
| `chatProximityRange` | Max distance (m) for `/me`, `/mer`, `/ooc`, `/try` | `20` |
| `maxLength` | Max characters per command body | `160` |
| `rateLimitBurstCount` | Commands allowed in the rolling window before a penalty | `6` |
| `rateLimitWindowMs` | Rolling window for burst detection (ms) | `10000` |
| `rateLimitPenaltyMs` | How long commands are blocked after a burst (ms) | `15000` |
| `trySuccessChance` | `/try` success probability (`0`–`1`) | `0.5` |

Invalid JSON or bad types are ignored per-field; a broken file logs a warning and uses bundled defaults. Numeric values are clamped to safe ranges.

## Credits

**Suburban Upfitters** — author / maintainer (see `fxmanifest.lua`).

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
