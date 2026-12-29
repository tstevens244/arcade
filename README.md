# Arcade

Static site hosted on Cloudflare Workers. Everything in `public/` is served as-is; there is no build step. Pushes to `main` deploy.

- Preview locally: `npx wrangler dev`
- Run the tests: `node --test`
- Hosting config: `wrangler.jsonc`

## Add a game

1. Put it in `public/games/<name>/` with an `index.html` and a cover picture.
2. Copy the `<li>` in `public/index.html` and point it at the new game.
3. To show a best score on the homepage, save it in `localStorage` as `arcade.<name>.best` and set `data-best="<name>"`. If the number is not a score, name it with `data-label`.
