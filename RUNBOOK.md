# Running Chaos Lab

## Local setup

Use Node.js 22.12 or later and npm. Run these commands in the directory containing `package-lock.json`. A clean install replaces the contents of `node_modules`.

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [127.0.0.1:5173](http://127.0.0.1:5173/). Press Ctrl+C in the terminal to stop Vite. Saved experiments belong to a browser profile, scheme, host and port. Switching from `127.0.0.1` to `localhost` or opening the preview on another port gives you a different library.

## Playback

| Input | Action |
| --- | --- |
| Space | Play or pause |
| Left and right arrows | Move by one requested trajectory sample |
| `+` button on the timeline | Advance by one integration step |
| R | Restart at release |
| F | Toggle fullscreen |
| P and Escape | Enter and leave presentation mode |
| ? | Open the guide |

The sample interval and the integration step differ. For a precise observation, pause, type a time in seconds below the ruler and press Enter. Reverse playback reads the recorded history. In **Space-time**, drag to orbit, Shift-drag to pan and scroll to zoom.

## Save a run and open it elsewhere

1. In **Experiments**, choose **Save current**. Use **Export** on the saved row to download its configuration.
2. Save any snapshots, sampled trajectories and graph files you need separately. The configuration contains inputs for recomputing the experiment.
3. In the other browser, open **Experiments**, choose **Import JSON** and load the imported row. Check the count, spread and integration rate. Compare a measurement at the same time before continuing.

Export the library entries you need before clearing site data or changing the site address.

## Verify the production build

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [the preview](http://127.0.0.1:4173/) and follow the [release checks](CHECKLIST.md). Stop the preview when finished.

### Browser tests and benchmarks

Install Chromium once for the locked Playwright version. Run the tests after a production build.

```sh
npx playwright-core install chromium
npm run e2e
```

The test starts its own loopback server. Set `CHROMIUM_PATH` to use a compatible local Chromium executable. For a software renderer, set `SOFTWARE_WEBGL=1` in the environment. With PowerShell, use `$env:SOFTWARE_WEBGL = '1'` before running the test.

The browser test writes to `docs/screenshots/` and either `docs/browser-benchmark.json` or `docs/software-benchmark.json`. A failure can leave `test-results/failure.png`. The separate `npm run benchmark` command writes `docs/numerical-benchmark.json`. Use a disposable checkout to compare performance without replacing the published measurements. See [benchmark conditions](docs/PERFORMANCE.md).

## Serve a static build

Copy **all** of `dist/` to a static HTTP or HTTPS host. The build uses relative asset URLs and can live at the site root or under a directory such as `/pendulum-graphs/`. Use the trailing slash. Serving the app from a filesystem URL can prevent workers and modules from loading.

Keep a copy of the previous build with its commit ID. To roll back, restore that directory as a unit and repeat the five-second measurement. Avoid mixing a cached HTML page with assets from a different build.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Port already in use | Stop your earlier preview or choose a free port. Reopen the original address to recover its saved library. |
| Blank viewport | Check for WebGL 2 support and enable browser hardware acceleration. Inspect the console for initialization errors. |
| The initial gap seems to be zero | Go to time zero and select **Tip close-up**. If the editor warns about precision, increase the spread or reduce the count. |
| The first frame takes a long time | The worker prepares the trajectory before playback. Try a shorter duration or a smaller ensemble. |
| Slow rendering | Reduce glow, pixel ratio or trail duration under **Appearance**. These options leave the integration step unchanged. |
| Missing charts or fonts after upload | Check the network panel for missing files in `assets/`, `vendor/` and `fonts/`. Serve the full build from the intended base directory. |
