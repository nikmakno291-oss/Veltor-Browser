# Privacy and Performance Controls

## Proxy routing

The desktop build loads HTTP and HTTPS page content through Electron's Chromium-backed `net.fetch()` API in the main process. This avoids renderer-origin CORS failures while retaining the default Electron session's proxy configuration. Requests omit browser credentials; website login sessions and form submission are not supported by the experimental renderer. The desktop build can route Veltor network requests through a manually configured HTTP, HTTPS, SOCKS4 or SOCKS5 proxy. The proxy is configured in Veltor's Electron session and does not change the network route of other applications. Use only a proxy service or local proxy that you trust. The proxy operator may observe connection metadata and unencrypted traffic.

When the custom proxy is off, Veltor uses the operating system's proxy configuration. That setting does not replace the user's public IP address by itself.

## WebRTC IP handling

The desktop build defaults to Electron's `disable_non_proxied_udp` WebRTC policy. This restricts direct non-proxied UDP in WebRTC. It does not hide a public IP address from ordinary HTTP/HTTPS websites; proxy routing is a separate control.

## Local data and cache

The interface language, theme, scale, compact mode and performance mode are stored in local browser storage. Proxy settings are saved in the per-user Veltor application-data folder. Clearing the HTTP cache does not clear browsing history or bookmarks.

## Memory controls

Low-memory mode limits the number of open Veltor tabs to one, caps page responses at 1 MiB and disables animated images in the desktop shell. Balanced mode allows eight tabs; performance mode allows twelve. Background throttling remains enabled. The Settings panel can display an approximate sum of Veltor process working sets; it is a live measurement, not a guaranteed memory ceiling.
