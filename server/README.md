# Scoreboard service

Four small Vercel functions and one private Blob store. No packages and no build step.

| Path | What it does |
| --- | --- |
| `GET /api/board` | Top ten for each mode, and the total number of fights started |
| `POST /api/score` | Checks and adds a score |
| `POST /api/play` | Adds to today's count of fights started |
| `/` | A page showing fights started per day |

Only the live game's address can post. The rules are in `lib/board.js` and are tested by `tests/server.test.mjs`.

The live service is the `game-uno-server` project, at https://game-uno-server.vercel.app. Every push to `master` that changes `server/` updates it.

## Setting up another one

1. On Vercel, choose **Add New > Project** and import `Game-Uno`.
2. Set **Root Directory** to `server`, leave the rest alone, and deploy.
3. In the project, open **Storage**, create a **Blob** store with **private** access, and connect it to the project.
4. Redeploy so the functions can see the store.
5. Put the project's address in `SCOREBOARD` in `docs/remastered/js/config.js`, and add the same address to `connect-src` in `docs/remastered/index.html`.

Until step 5 the game hides the scoreboard and sends nothing.

## Removing a score

Edit or delete `scores.json` in the Blob store. The board is cached for up to a minute.
