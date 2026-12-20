# DDEV

The package ships a [DDEV](https://ddev.com) [add-on](https://docs.ddev.com/en/stable/users/extend/additional-services/) with the wiring from [Inside a container](../recipes.md#inside-a-container). Install it after `ddev exec pnpm install`, and again after updating boring-bundler (`boring` warns when it's outdated):

```sh
ddev add-on get node_modules/boring-bundler/integrations/ddev
ddev restart
```

- Live reload on port `35729`: `reloadPort: 35729`
- `lan()` port `3000`, mapped to a random host port on all interfaces
- Install warns about these ports (and the old `5173`) exposed in your own `.ddev` files, e.g. `web_extra_exposed_ports` from a previous setup: remove them
- `ddev boring [args]`: runs `pnpm boring` in the web container, in the same folder as on the host, with `LAN_URL` (host LAN IP + mapped port). Stops a leftover watcher first

```js
export default defineConfig({
  url: process.env.DDEV_PRIMARY_URL,
  reloadPort: 35729,
  plugins: [lan({ accessUrl: process.env.LAN_URL })],
});
```

The add-on runs no build on `ddev start`. To build there, add a hook to `.ddev/config.yaml`:

```yaml
hooks:
  post-start:
    - exec: pnpm install && pnpm boring build
```
