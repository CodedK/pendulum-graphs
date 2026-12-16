# Performance and validation

## Measured browser playback

The production build ran locally on Windows 10.0.26300 with an Intel Core Ultra 9 285K and Chromium 153.0.8010.12. Playwright measured the number of actual viewport redraws over 2.4 seconds of forward playback, beginning near 6.6 simulation seconds. The desktop viewport was 1440 × 940 at device-pixel ratio 1. The default experiment used 300 members, 960 integration steps/s, 60 trajectory samples/s and fading 1.55-second trails.

| Rendering backend | Measured redraw rate | Preparation of 20 s of default physics history |
| --- | ---: | ---: |
| NVIDIA GeForce RTX 3090, ANGLE Direct3D 11 | 59.6 FPS | 1.14 s |
| ANGLE SwiftShader, software rendering | 12.5 FPS | 1.38 s |

These are single-machine measurements. The software result comes from a separate run during visual review. The hardware result includes the final shader and interface. The browser test also inspected GPU object counts before and after navigating the workspaces. Both samples showed six allocated geometries and six textures in the active default scene. Chromium reported 39.6 MB for both coarse JavaScript heap readings in the hardware run. Those readings exclude much GPU and worker memory. They cover the exercised workflow and do not establish a general memory bound for the browser.

[Hardware run](browser-benchmark.json) · [Software run](software-benchmark.json)

## Numerical workloads

Node.js 24.18.0 ran the same TypeScript scientific modules. Each trial integrated 20 s at the default step and generated the display and analysis histories. The spatial timing is the median of five exact observations at 7 s, including reconstruction from a checkpoint. The graph timing includes radius construction at 0.12 m, all-pairs paths, centrality, clustering and the Euclidean MST.

| Members | Integrate and record | Display tape | Exact spatial observation | Full graph analysis |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 5.5 ms | 0.04 MiB | 0.033 ms | 0.46 ms |
| 300 | 0.92 s | 11.00 MiB | 5.26 ms | 25.00 ms |
| 1,000 | 3.17 s | 36.65 MiB | 55.99 ms | 322.01 ms |

At 7 s the default graph had 1,151 edges and 77 components. The 1,000-member run had 14,062 edges and 32 components. Density, connectivity and graph construction have a substantial effect on runtime. The benchmark file also contains the observed spatial separation and energy change for all 15 presets. [Numerical benchmark](numerical-benchmark.json)

## Production bundle

Vite writes relative asset URLs and splits these chunks for caching. The table excludes the separately served ECharts script, fonts and other static files.

| Bundle | Uncompressed | Gzipped |
| --- | ---: | ---: |
| Application (`index-*.js`) | 99.22 kB | 34.61 kB |
| Icons (`icons-*.js`) | 142.33 kB | 30.83 kB |
| React (`react-*.js`) | 192.35 kB | 60.28 kB |
| Three.js (`three-*.js`) | 451.59 kB | 113.11 kB |
| Stylesheet (`index-*.css`) | 23.34 kB | 6.36 kB |
| Physics / analysis workers | 7.33 kB / 10.45 kB | — |

## Validation performed

- See the [runbook](../RUNBOOK.md) for type checking, linting, test and build commands. Dependency advisories change over time. Run `npm audit` against the lockfile you plan to use.
- All **35 Vitest tests** passed across five test suites. Coverage includes independent scientific fixtures, fourth-order convergence, full-ensemble energy conservation, geometric degeneracies, graph metrics, JSON array serialization, replay timing, non-secure HTTP UUID fallback, persisted storage sanitization, clock boundary playback stability, timestamp parsing, metadata-only rename stability and worker lifecycle disposal.
- The Playwright workflow exercised movement, pause/resume, reset, exact and fractional seeks, parameter changes, graph radius and MST changes, the distance matrix, synchronized comparison, microscopic and 3D views, saved configuration management and invalid import rejection.
- It checked the snapshot JSON and CSV contents, a two-times-resolution PNG and the contents of a real-time WebM download. It also checked a chart click driving the simulation cursor, director measurement pauses, browser fullscreen, presentation, portrait orientation and a 390 px mobile layout.
- The hardware run reported zero browser console errors. The development entry point was separately opened and measured at 6.6 s. Its default screen had no visible unnamed buttons.
- The [screenshots](screenshots/) cover the desktop and mobile studio, farthest-pair measurement, initial microscope, graph, analytics, comparison, phase space and space-time.

## Known limitations

- The supported operating range is 1–1,000 members and 0.1–60 simulation seconds. Large configurations incur an initial preparation time. Maximum integration resolution, duration and ensemble size together can take substantially longer than the default benchmark.
- Display histories have finite sampling resolution. The GPU can thin visible members for long histories, and ribbon surfaces can use a coarser time stride. Exact measurements still include every member. The exact-time microscope handles initial offsets below world-space Float32 display precision.
- Time-series statistics use their configured sample grid. A threshold crossing time has the resolution of that grid. Brief crossings can occur between samples. During playback the live measurement overlay reports its observation timestamp.
- The viewport displays at most 25,000 graph edges. Matrix windows contain at most 128 × 128 exact entries. All analytical edges remain available through GraphML. Dense weighted all-pairs analysis can be expensive.
- The phase explorer provides 2D and 3D projections. Poincaré sections, tangent-space Lyapunov estimation and alternative integrators are outside this release.
- WebM capture uses the browser's real-time MediaRecorder and depends on available encoders. Offline deterministic frame-sequence encoding is outside this release. High-resolution PNG export is capped at 4,096 pixels on the longest side.
- The application requires WebGL 2 for the trajectory viewport. A graphics initialization error leaves the controls and worker-based analytical workspaces available. Browser and performance validation covered Chromium on Windows. Other browsers and devices require their own performance measurements.
- Local persistence stores small configurations and preferences. Large sampled histories are regenerated on load or exported as files. There is no IndexedDB archive of entire runs.

Run `npm run benchmark` for fresh numerical timings. Run `npm run build` followed by `npm run e2e` to refresh the hardware report and screenshots. The JSON files preserve the full measurements.
