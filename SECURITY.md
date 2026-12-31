# Dependency and asset audit

Audited December 2026.

## Result

No compromised library or CDN was found. The remaster and Workshop have no runtime dependencies, and no page makes a third-party request. A Content-Security-Policy on every page enforces that.

## Libraries (original game only)

| Library | Finding | Action |
| --- | --- | --- |
| jQuery 3.1.1 | Identical to the official release, but has known moderate XSS advisories (GHSA-6c3j-c64m-qhgq, GHSA-jpcq-cgw6-v4j6, GHSA-gxr4-xjj5-5px2) | Replaced with official 3.8.0, SHA-256 `42c9beb67d11f78edb63796d0d9bfb074d0fc1a20b47ad72fcb7fb0f3dc6a6fe` |
| p5.js 0.5.7 | Identical to the official release | Kept |
| p5.sound 0.3.2 | Identical to the official release | Kept |
| p5.play | No official package to compare with. A scan of the source for network, eval, DOM injection, storage and cookie use found none | Kept |
| Google Fonts (the only CDN) | Not compromised, but a third-party request on every visit | Font is now self-hosted (Permanent Marker, Apache-2.0) |

## Asset rights to resolve

These came with the 2017 project. They are not security problems, but the owner should replace or license them before any commercial release. The owner knows and has chosen to keep them, as the game is non-commercial.

- **Music in `docs/original/aud/`** appears from its ID3 tags to be commercial recordings: Nero "Reaching Out", Konami Suikoden II "Enemy Attack", Coubo "Flavor of Lips" and a Street Fighter Ken theme remix. The remaster plays "Reaching Out" as The Bro's song, from the same file. To remove it, change `song` for `bro` in `config.js` and delete `reaching` from `songs.js`. Every other song in the remaster is a public-domain composition or original, played by the game's own synth.
- **The backdrop** is from SNK's Metal Slug. Both versions use it.
- **The fries sprite in the original** carries McDonald's branding. The remaster has its own.
