# Third-party components

All application dependencies and assets are served locally. The npm lockfile pins the React, Phosphor, Vite, TypeScript, Playwright, Vitest and code-quality packages.

- Three.js r165 is vendored in `vendor/three/three.module.min.js` with its MIT license and emitted as its own `three` chunk in production builds. The small adjacent declaration file describes the subset of the public interface used by the renderer. [Upstream distribution](https://github.com/mrdoob/three.js/blob/r165/build/three.module.min.js)
- Apache ECharts 5.4.1 is vendored in `public/vendor/echarts.min.js` and loaded via a relative path. Its distribution includes ZRender. Apache license and notice files accompany the bundle. [Upstream release](https://github.com/apache/echarts/releases/tag/5.4.1)
- Inter Latin regular and semibold are self-hosted in `public/fonts` (loaded via `public/fonts/inter.css` using relative URLs) with the SIL Open Font License. [Inter](https://github.com/rsms/inter)
