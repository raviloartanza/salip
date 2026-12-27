# Browser limits that shape the design

Read on 22 December 2026.

| Topic | Finding | Source |
| --- | --- | --- |
| Fullscreen | Safari offers it to a page on the iPad, with an overlay button that cannot be hidden, and not on the iPhone. A user gesture is required everywhere | https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/Element.json and https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API |
| Lifetime of `localStorage` | Safari deletes what a site's scripts stored after 7 days of Safari use without a click, tap, or key press on that site | https://webkit.org/tracking-prevention/ and https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ |
| Home screen applications | Exempt from that deletion. Their data is kept apart from Safari's, so a match begun in Safari is not in the application on the home screen | https://webkit.org/tracking-prevention/ |
| Screen Wake Lock | Chrome 84, Safari on iOS 16.4, Firefox 126, and later. Released whenever the page is hidden, so it is asked for again when the page becomes visible; the device may refuse it on a low battery | https://caniuse.com/wake-lock and https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API |
| Saving a file inside an app | A browser inside an app hands a download to the app, which has to act on it. For iOS, a WebKit report on `blob:` links with `download` was closed in 2024 as working again, with no version named and Firefox on iOS still failing; for Android no source settles it. Read on 27 December 2026 | https://bugs.webkit.org/show_bug.cgi?id=216918 and https://developer.android.com/reference/android/webkit/DownloadListener |
| Spreadsheets and CSV | A cell that begins with `=`, `+`, `-`, `@`, a tab, or a line break can run as a formula | https://community.owasp.org/attacks/CSV_Injection |
| Typefaces | In the versions Google Fonts serves, Saira has a width axis from 50 to 125 and tabular figures, and its Latin file with both axes is 99 KB; Martian Mono is 38 KB; Antonio is 27 KB. `next/font` knows both axes of Saira | The files themselves, and the font data of `next` 16.5.3 |
| GSAP | The public `gsap` package 3.15.1 holds the Flip plugin under GreenSock's free licence: 28 KB for the core and 10 KB for Flip, compressed | https://registry.npmjs.org/gsap and https://gsap.com/docs/v3/Plugins/Flip/ |

Not confirmed by a source, so checked on a device: that an application on the iPhone's home screen shows no browser bars.
