# Privacy Policy for mong-bo-ads

Version 0.1.0 for Firefox Desktop · December 26, 2026

mong-bo-ads detects ads and stores your settings locally in Firefox. The extension does not use analytics or send your browsing history, statistics, or diagnostic logs to the developer.

## Data processed and stored on your device

- **Page and network data.** The extension processes tab, frame, and network request URLs, page elements, and media player status to select filtering rules, detect ads, and control playback. It does not keep a history of the URLs you visit.
- **Settings.** Firefox stores your selected sites and frames, exceptions, custom rules, and switch settings locally across browser sessions until you change or delete them or uninstall the extension.
- **Filter lists.** The extension stores downloaded lists, a backup copy, and the time and outcome of update checks locally. This allows filtering to continue offline and lets the extension restore earlier rules if an update fails. These records remain on your device until replaced or deleted, or until you uninstall the extension.
- **Tab statistics.** The extension uses tab IDs, hostnames, and event counters to display statistics for each host in each tab. It clears these records when you close the tab or end your Firefox session.

Debug mode is off by default. When enabled, it records up to 30 events per hostname in each tab. Each entry includes a timestamp, event type, and detail code. Turning off debug mode stops new entries. Close the tab to clear its records.

## External connections

When protection and at least one filter list are enabled, the extension checks for updates approximately every 24 hours. It downloads both [EasyList](https://easylist.to/easylist/easylist.txt) and [EasyList Thailand via jsDelivr](https://cdn.jsdelivr.net/gh/easylist-thailand/easylist-thailand@master/subscription/easylist-thailand.txt) because the lists share filtering exceptions, even if you enable only one list.

The download providers can see your IP address and standard HTTPS request information, such as the time of the request. The extension does not include cookies, the URL of the page you are viewing, custom rules, or statistics in these requests. Each provider's privacy policy governs how it retains this information.

## Your controls

- The Firefox Add-ons release includes a script for `www.youtube.com`. Other sites require your permission. You can separately authorize embedded players hosted on other domains. The development build also includes a script for local test pages under `/mong-bo-test/`.
- Manage sites, frames, custom rules, and debug mode in the extension settings. You can revoke site permissions in the Firefox Add-ons Manager.
- Disable both filter lists or turn off protection to stop future downloads. Existing cached lists remain on your device.
- Uninstall the extension through `about:addons` to remove its stored data under Firefox's default settings.
