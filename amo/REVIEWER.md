# Reviewer notes for mong-bo-ads 0.1.0

Firefox Desktop 140+. No login is required. The UI is in Thai. See BUILD.md in the source ZIP for the reproducible build. Run `npm ci --ignore-scripts` then `npm run package`. Compare the unpacked extension ZIP, since dist also contains the development manifest used for testing.

1. Open a public YouTube watch page. The toolbar panel shows the site, status and counters. The power button toggles protection globally. The site switch controls YouTube separately. Ad availability varies.
2. Visit https://www.w3schools.com/html/html5_video.asp and enable the switch next to the hostname. Accept the optional origin permission. The page reloads. Check that normal playback still works. Other sites and embedded player origins require separate opt-in.
3. Open the settings button in the top-right corner of the panel. Toggle either list, manage granted sites or enable the optional session debug log. Disable both lists to stop scheduled list downloads. Custom rules remain independent.

The activeTab permission identifies the selected page. Optional HTTP/HTTPS origins support user-selected websites. The scripting API registers packaged code on granted origins, including a main-world window-opening guard. WebRequest and webRequestBlocking filter supported video-ad requests. DeclarativeNetRequest applies scoped session rules. Storage keeps settings and filter snapshots locally, and counters and diagnostic events in session storage. Alarms schedule list checks.

The background downloads both text lists from easylist.to and cdn.jsdelivr.net for shared exceptions. Requests omit cookies and referrers. The parser accepts a limited set of domain, path and simple class/ID rules. Downloaded content is never executed as JavaScript. No browsing history or diagnostic logs are sent to the developer. Licensing information is included under filters/.
