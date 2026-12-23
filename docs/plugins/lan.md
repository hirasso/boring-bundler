# `lan(options)`

Makes the site ([`url`](../options.md#url)) reachable from phones and other devices on the LAN in watch mode, via a small proxy (with a QR code). `secure` is stripped from cookies, CSP headers are dropped. Live reload works through the proxy too.

```js
lan({ proxy: 'http://localhost:60' });
```

## Options

### `proxy`

Optional, Type: `string`, Default: `http://localhost`. The plain-http server for `url`, requests are sent there with the site's `Host` header. Herd: `http://localhost:60`.

### `port`

Optional, Type: `number`, Default: `3000`. The port the proxy listens on. If it's taken, the next free one is used.

### `accessUrl`

Optional, Type: `string`, Default: detected LAN IP + `port`. The URL other devices open, printed with a QR code. Only for display.

Inside containers (DDEV, Docker), the detected IP and port are wrong: pass in the host's LAN IP and the host port mapped to `port`, e.g. `http://192.168.1.5:32771` ([example](../recipes.md#inside-a-container)). Without it, `lan()` prints a warning there instead of the URL.
