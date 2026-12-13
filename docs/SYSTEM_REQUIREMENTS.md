# System requirements (preview)

This document describes the current Windows desktop packaging target. It is a provisional compatibility guide, not a measured minimum-hardware certification.

## Supported target

- **OS:** Windows 10 or Windows 11, 64-bit.
- **Architecture:** x64 (Intel/AMD). The current NSIS build targets only `x64`.
- **Runtime:** the packaged desktop app includes Electron; end users do not need to install Node.js separately.
- **Development:** Node.js 24 or newer, npm, and an internet connection for dependency installation.
- **Storage:** keep at least 1 GB free for installation, updates and browser cache. Actual installer size is checked by CI and must remain below the project's 800 MB ceiling.

## Low-memory mode

The desktop application is built on Electron/Chromium, so the operating system and Chromium runtime have a substantial fixed memory cost. The low-memory profile reduces Veltor-side work: one tab, a 1 MiB page-response limit, disabled decorative animations and reduced visual compositing. This is a best-effort profile, not a guarantee that the entire computer can run Windows plus Veltor with only 800 MB of physical RAM. An 800 MB total-RAM PC is below the practical requirements of 64-bit Windows 10/11. If 800 MB is free for the application after Windows has started, the profile may help, but real use must be measured on the target PC.

## Practical hardware guidance

- **4 GB RAM:** may start, but multitasking and multiple tabs can be constrained.
- **8 GB RAM or more:** recommended for normal desktop use.
- **CPU:** modern 64-bit Intel or AMD processor. No dedicated graphics card is specified; integrated graphics may work.
- **Display:** 1280×720 or higher is recommended for comfortable use.

These RAM and display values are practical estimates, not results of a completed benchmark matrix. Performance depends on the operating system, graphics drivers, open tabs and other running programs.

## Known limitations

- 32-bit Windows and ARM64 Windows installers are not currently built.
- macOS and Linux installers are not currently configured.
- The Windows desktop build renders websites with the Chromium runtime bundled with Electron. Website JavaScript, CSS, forms and persistent site sessions are handled by Chromium. Chrome extensions, DRM and some proprietary media codecs are not guaranteed; camera, microphone, geolocation and notification permissions are denied by default. The non-desktop browser preview still uses the limited legacy renderer and may be subject to CORS.
- The project has not yet completed compatibility testing across a range of physical PCs.

## How to verify a PC

1. Check that Windows is 64-bit.
2. Check that the CPU supports x64.
3. Check available RAM and free disk space.
4. Use the latest successful Windows build from GitHub Actions as the packaging check; a successful build does not replace testing on the target PC.


## In-app updates

- The update checker is available only in the installed Windows x64 build.
- Updates are distributed through public GitHub prereleases. The app checks, downloads and installs only after the user chooses the corresponding buttons in Settings.
- The first build containing the updater is 0.4.8 Preview. Users of earlier 0.4.7 builds must install 0.4.8 manually once; subsequent versions can be installed from Settings.
