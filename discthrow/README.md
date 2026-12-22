# Discthrow

A Paper plugin for Minecraft **1.21.11**: hold any music disc and press your throw key.
The disc flies out spinning, uses its own power on whatever it hits, and comes back to you like a boomerang.

## Install

1. Put `dist/Discthrow-1.0.0.jar` in your server's `plugins/` folder (Paper 1.21.11, Java 21).
2. Restart the server. `plugins/Discthrow/config.yml` is created on first start.
3. Optional: set up the texture pack (see below).

## Throw keys

A server can't add new entries to the Controls menu, so Discthrow reuses vanilla keys. Each player picks their own key:

| `/discthrow key …`  | Key                        | Notes                                                    |
|---------------------|----------------------------|----------------------------------------------------------|
| `swap` (default)    | **F** (Swap Item With Offhand) | Only with a disc in hand; F works normally otherwise. |
| `drop`              | **Q** (Drop Item)          | Dropping from an inventory screen still drops the disc.  |
| `right_click`       | Right-click                | Jukeboxes still take discs.                              |
| `sneak_right_click` | Sneak + right-click        | Plain right-click stays normal.                          |

`/discthrow key` on its own shows a clickable menu. Hints show the key each player actually has bound, so if a player moves "Swap Item With Offhand" to G in their own Controls, the hint says G and G throws.
Server owners set the default key and which keys players may choose in `config.yml`.

## Disc powers

| Disc              | Power     | What it does                                                    |
|-------------------|-----------|-----------------------------------------------------------------|
| 13                | Echo      | Darkness and Slowness on the target                             |
| cat               | Ricochet  | Bounces on to up to 3 more targets                              |
| blocks            | Quake     | Shockwave on impact throws everything nearby into the air       |
| chirp             | Updraft   | Levitation on the target                                        |
| far               | Longshot  | Very fast, 48-block range, more damage the farther it flies     |
| mall              | Magnet    | Pulls every mob around the impact together                      |
| mellohi           | Lullaby   | Heavy Slowness and Weakness                                     |
| stal              | Shadow    | Blindness and Nausea                                            |
| strad             | Triple    | Throws three discs in a fan (the two extras vanish at the end)  |
| ward              | Guardian  | Each hit gives you Absorption and Resistance                    |
| 11                | Shatter   | Blast on impact (no block damage)                               |
| wait              | Frostbite | Freezes the target (powder-snow freeze plus Slowness IV)        |
| otherside         | Blink     | Teleports you to where it lands                                 |
| 5                 | Sonic     | Pierces through every target in its path                        |
| pigstep           | Inferno   | Sets the target on fire                                         |
| relic             | Lifesteal | Heals you for half the damage dealt                             |
| creator           | Thunder   | Lightning strike, +4 damage                                     |
| creator_music_box | Harmony   | Heals and regenerates you and nearby players where it lands     |
| precipice         | Gale      | Wind blast that knocks everything away                          |
| tears             | Sorrow    | Poison and Slowness                                             |
| lava_chicken      | Hot Wings | Launches the target up in flames and gives you Speed            |

Every disc's damage, speed, range, cooldown and knockback can be changed (or the disc turned off) under `discs:` in `config.yml`.
The cooldown shows on the item like an ender pearl's.

**The boomerang:** the disc returns after hitting something or reaching its range, flies through walls on the way back, and goes into its old hotbar slot if that slot is free.
If you quit while it's in the air, it goes straight back into your inventory; if you die, it drops where it is. Discs still in the air when the server stops or reloads are handed back.

**PvP:** discs hit players by default (only where world PvP is on, and never creative or spectator players). Set `pvp: false` to make discs hit mobs only. Discs never hit your own tamed pets unless `hit-own-pets: true`.

## Commands

| Command                                 | Permission                     |
|-----------------------------------------|--------------------------------|
| `/discthrow key [swap\|drop\|right_click\|sneak_right_click]` | `discthrow.use` (everyone) |
| `/discthrow list`: every disc with its power (hover for stats) | `discthrow.use` |
| `/discthrow pack`: load the texture pack | `discthrow.use`               |
| `/discthrow give <player> <disc\|all>`  | `discthrow.admin` (op)         |
| `/discthrow reload`                     | `discthrow.admin` (op)         |

Aliases: `/dt`, `/disc`.

## Texture pack

`resourcepack/DiscThrow-Pack.zip` gives every disc a new texture that shows its power (a flame for Inferno, a snowflake for Frostbite, a heart for Lifesteal, and so on).
The coloured rim and label match the disc's particle trail. It replaces the vanilla disc textures, so it shows in inventories, item frames and on the spinning disc in flight. Pack format 75 (1.21.11); it also loads on 1.21.4 and newer.

To send it to players automatically:

1. Upload `DiscThrow-Pack.zip` somewhere that gives a direct download link.
2. In `config.yml` set `resource-pack.enabled: true`, `url:` to that link, and `sha1:` to the SHA-1 that `generate_pack.py` prints.
3. `/discthrow reload`. Players get the pack when they join, or with `/discthrow pack`.

Players can also just drop the zip into their own `resourcepacks` folder.

To change the textures, edit the icon grids and colours in `resourcepack/generate_pack.py` and run `python3 generate_pack.py` (needs Pillow).

## Build

```bash
mvn package
```

The jar goes to `target/Discthrow-1.0.0.jar`. You need Java 21 and access to `repo.papermc.io`.
