# Game design standard

## Vision

Last Action Hero is a brawler with the look of a Neo Geo cartridge and the attitude of a 2017 bro. The original's title slide described a hero "fixed in a certain region, able to move on only if he can handle the immense amount of NPCs". That is still the whole game: get locked in, get swarmed, win, move on.

## Pillars

When two ideas conflict, the one higher on this list wins.

1. **It feels good to hit things.** Every hit has hitstop, a spark, a sound and knockback.
2. **Crowds, handled fairly.** Many enemies on screen, few attacking at once. Every attack has a wind-up you can see.
3. **Any screen, any input.** Phone, tablet, desktop, ultrawide; touch, keyboard, gamepad.
4. **It's in on the joke.** Fries heal you. The special move is called `debugger;`.

## Combat rules

| Rule | Value |
| --- | --- |
| Simulation | 60 fixed steps a second, seeded random |
| Coyote time / jump buffer | 7 / 8 steps |
| Hitstop when the player is hurt | 5 steps |
| Attackers at once (Chill / Bro / Legend) | 1 / 2 / 4 |
| Damage taken | x0.6 / x1 / x1.45 |
| Enemy health | x0.8 / x1 / x1.25 |
| Lives | 5 / 3 / 2 |

- Punch, kick, heavy, shoot and slide cancel into each other. Never add a move that takes control away for long.
- Combos raise the score and charge the special. Getting hit ends the combo.
- Difficulty changes numbers and crowd aggression, never the content.
- A player who dies restarts the current area, not the game.

## Pacing

- An area is 2 to 4 waves. Introduce one new enemy or combination per area.
- Follow a hard wave with an easy, crowded one. Swarms of weak enemies are the reward.
- Put a weapon capsule in most areas and fries where the player has to move to get them.
- After each area is cleared, the GO sign and an open screen give a few seconds of rest.

## Art

The reference is Metal Slug: chunky pixels, dark outlines, warm highlights, exaggerated poses.

- One sprite pixel is about 3.4 world pixels. Never mix smooth art with pixel art.
- Hard alpha only. No soft edges, blurs or gradients on characters.
- 5 to 8 colours per material, with a near-black outline (`#14110f` family).
- Every character needs all 66 frames: idle, run, jump, crouch, punches, kick, heavy, air, shoot, slide, hurt, win.
- Enemies must be readable from their silhouette. Tint alone is not enough for a new behaviour.
- UI: Permanent Marker for headings, system font for reading. Red is action, yellow is reward, moss is neutral.

## Sound

Sound effects are synthesised in `audio.js`.

Music works like the radio in OutRun: picking a hero puts their song on, and the player can turn the dial at any time. The song carries on through the whole run until the dragon, who has a theme of their own.

- The sound is 60s to 80s electronic music: analogue bass, pumping pads, gated snares, tape echo. Old tunes get a retrowave arrangement, as *Switched-On Bach* did in 1968.
- Each hero's song should suit how they fight. Rex gets Mountain King because it starts slow and ends in a rampage.
- New songs are public-domain compositions (check the composer died over 70 years ago, and it was published before 1930) or original, written as notes in `songs.js`.
- A public-domain composition doesn't make a recording of it free to use. The one recording is The Bro's, kept from the 2017 original at the owner's request. Don't add more.

## Accessibility

- Every menu works with keyboard, touch and gamepad.
- Respect `prefers-reduced-motion`. No full-screen flash above 30% opacity.
- Touch targets are at least 44px, 54px for combat buttons.
- Never rely on colour alone for danger. Pair it with a pose or a sound.
