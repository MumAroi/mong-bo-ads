# Reproducing mong-bo-ads for Mozilla review

Extract the source archive into an empty directory. Use Node.js 22.14+ and npm 10+ with Info-ZIP `zip` on Linux/macOS or the built-in `tar.exe` on Windows. Tested on Windows with Node.js 26.15.1 and npm 11.21.3.

Run from the directory containing package.json.

```sh
npm ci --ignore-scripts
npm run package
```

Only dependency installation needs network access. The lockfile pins TypeScript and Firefox types. The package command runs the compiler, copies static assets, compiles the included filter snapshots, runs Node tests and creates two ZIP files in web-ext-artifacts. Compare the extracted files of mong-bo-ads-0.1.0.zip with the submission. Archive timestamps and compression may differ.

The development build in dist includes local test pages in the manifest. scripts/package.mjs stages the release without those registrations. The background script only installs local fixture rules when the development registration exists. No minification, signing keys, accounts or external build services are required.

The original filter snapshots, sources, changes and license notices are in filters/. Both build and runtime use extension/compiler.ts. Remote updates supply text filter data only.
