# Architecture

## Data flow

```mermaid
flowchart LR
  Config[Validated experiment] --> Physics[Physics worker]
  Physics --> Checkpoints[Float64 checkpoints]
  Physics --> Tape[Float32 display history]
  Checkpoints --> Exact[Exact-time state]
  Exact --> Analysis[Analysis worker]
  Physics --> Samples[Float64 analysis samples]
  Samples --> Series[Cancellable series worker]
  Tape --> GPU[Three.js WebGL scene]
  Analysis --> Inspector[Inspector and graph]
  Series --> Charts[ECharts workspace]
  Clock[Elapsed-time transport] --> GPU
  Clock --> Exact
  Clock --> Charts
```

## Boundaries

| Location | Responsibility |
| --- | --- |
| `src/model` | Typed configuration schema, strict validation, non-secure context UUID fallback, units, presets, sanitized local persistence and file output. |
| `src/physics` | Initial state generation, coupled dynamics, RK4, energy, coordinates and canonical checkpoint replay. |
| `src/simulation` | Bounded display tape, independently sampled observations, elapsed-time clock and typed worker client. |
| `src/workers` | Integration and analysis entry points, structured-clone messages and transferred array buffers. |
| `src/analytics` | Exact distances, dispersion, geometry, sensitivity, graph construction, connectivity, paths and centrality. |
| `src/rendering` | Batched instanced geometry, GLSL projections, temporal fading, bloom, camera state and capture. |
| `src/charts` | ECharts interaction, shared time cursor, log gaps, display decimation and chart export. |
| `src/app`, `src/components` | Workspaces, accessible controls, typed React state, external transport subscriptions and experiment lifecycle. |

The same runtime serves all six workspaces. Comparison uses independent physics workers with one transport and camera state, a shared physical scale and the intersection of the two run durations. Saved analytical overlays are recomputed one at a time and retain only their series.

## Runtime budgets

The default experiment uses 960 RK4 steps/s, 60 trajectory samples/s and 5 complete spatial analyses/s. Each rate can be changed independently. One complete spatial analysis includes all sorted pair distances. The live inspector requests observations at most about four times per second while playing. Graph Lab uses a slower cadence, and paused views measure the exact requested time.

A display sample packs two joint coordinates, two endpoint coordinates, two angles and two rates per member. An immutable tape supports immediate forward and reverse access. The display-history budget is 96 MiB per experiment, with 24 MiB each for analysis samples and canonical checkpoints, plus endpoints and indexing overhead. Long configurations reduce their effective display or analysis frequency. The canonical integration frequency stays fixed. CPU-side buffers, transferred copies, GPU textures and postprocessing targets also consume memory.

The GPU fetches history from RGBA floating-point textures. Instanced triangles generate screen-width-controlled strokes and soft endpoint sprites. The renderer reuses geometry and textures. The visible trajectory window is a time range inside the tape. Long histories can display fewer ordered members to meet the segment budget. Luminous blending and a separable low-resolution blur derive highlights from actual rendered positions.

The main thread schedules draws with requestAnimationFrame. The transport publishes UI updates at up to 20 Hz. A paused scene redraws when its camera, state, appearance or size changes, including 3D axis annotations. Metadata-only renames preserve the active physics worker and computed tape. Cancellation terminates expensive workers on graph or experiment changes, and teardown disposes textures, materials, geometry, postprocessing targets, tracked analysis workers, animation callbacks and WebGL contexts.

## Playback

The preview samples the current simulation at 6.6 seconds, or at the end of a shorter run. The first Play starts from release. Seeking restores a checkpoint and advances the equations to the requested time.

## Persistence and packaging

Small, validated configurations and user preferences use browser localStorage. All persisted keys (`active`, `experiments`, `bookmarks`, `appearance`, `director`) are sanitized on load so corrupted or partial storage entries recover cleanly to defaults, and configuration validation strips extraneous keys. Experiment and viewport IDs fall back to `crypto.getRandomValues` when `crypto.randomUUID` is unavailable on non-secure HTTP origins. The large trajectories live in bounded memory and are regenerated from configurations. The UI can export sampled trajectory CSV, exact snapshots (with plain JSON arrays for all per-node metrics), complete GraphML, PNG stills and real-time WebM recordings. A saved experiment can be duplicated into a new identity.

The Vite production build uses relative asset paths (`base: './'`) and splits vendored Three.js, React, Phosphor icons and application code into separate cacheable chunks so the `dist/` directory can be served unmodified from either an origin root or a subpath.
