# Chaos Lab

Start 300 double pendulums with just 0.001° between the two extremes of the lower arm. At release, the farthest tips are about 17 micrometres apart. Five seconds later, the gap is 90 centimetres.

Chaos Lab lets you stop the experiment at any time, measure the separation and turn the positions of the tips into a graph. The pendulums move independently. A line between two tips records a relationship you chose to study. It exerts no force.

![The default ensemble in Chaos Lab, with the playback timeline and measurements](docs/screenshots/studio.png)

## Run it locally

Use Node.js 22.12 or newer, npm and a browser with WebGL 2. From the repository root, run

```sh
npm ci
npm run dev
```

Open the address Vite prints. The simulation runs in browser workers. The app serves its own fonts and graphics libraries and stores saved experiments in the current browser profile.

## Follow the separation

1. On a fresh visit, the studio shows a preview at 6.6 seconds. Press **Play** to start from zero, then pause. To return to the defaults later, open the preset menu beside the title and select **300 Pendulums — The Butterfly Effect**.
2. Enter `5` in the time field below the ruler and press Enter. Turn on **Show farthest pair**. The inspector identifies the two tips and reports the distance between them.
3. Try the other times below. The farthest pair can change as the pendulums move.

| Time after release | Largest tip separation in the default run |
| ---: | ---: |
| 0 s | 17.45 µm |
| 4 s | 2.49 cm |
| 5 s | 90.22 cm |
| 7 s | 3.94 m |

The default run uses two 1 m arms, two 1 kg masses and 960 integration steps per second. These numbers come from a numerical model. For the equations, error checks and limits on long-term predictions, see the [numerical notes](docs/NUMERICS.md).

| At release, magnified | Five seconds later |
| --- | --- |
| ![Close-up of the initial 17.45 micrometre spread](docs/screenshots/microscope.png) | ![The two most distant tips are 90.22 cm apart at five seconds](docs/screenshots/measurement.png) |

## From trajectories to graphs

Pause at five seconds and open **Graph Lab**. Choose a radius graph, then vary the radius. Each tip is a vertex. The graph gains edges as you raise the distance threshold, even though the pendulums stay still. Compare the result with a nearest-neighbour graph or inspect the minimum spanning tree.

| Graph Lab | Compare |
| --- | --- |
| ![Connections between pendulum tips and the distribution of vertex degrees](docs/screenshots/graph-lab.png) | ![Two ensembles at the same time with different starting spreads](docs/screenshots/compare.png) |

In **Compare**, the second ensemble starts with one thousandth of the angular spread of the first. Run both together and watch when each group starts to fan out.

## Two views of the same motion

At seven seconds, switch the studio projection to **Space-time**. The third axis shows time, so you can see when two paths crossed the same spot. Open **Phase Space** and choose **Phase volume** to plot the arm angles and angular velocity instead.

| Paths through space and time | Phase portrait |
| --- | --- |
| ![Trajectories with time on the third axis](docs/screenshots/space-time.png) | ![Phase volume showing both angles and the first arm's angular velocity](docs/screenshots/phase-space.png) |

Use **Experiments** to save or import a configuration. **Export** can download a snapshot, trajectory samples, graph data or a still image. Recording to WebM depends on browser support.

## Documentation

- [Run, test and deploy the app](RUNBOOK.md) · [Release checks](CHECKLIST.md)
- [Graph construction and metric definitions](docs/GRAPH-METHODS.md) · [Numerical methods](docs/NUMERICS.md)
- [Architecture](docs/ARCHITECTURE.md) · [Benchmarks and limits](docs/PERFORMANCE.md) · [More screenshots](docs/screenshots/)

## Citation and license

If you use figures, trajectories or graph data from Chaos Lab in published work, please cite the version you ran. [CITATION.cff](CITATION.cff) provides the citation metadata.

> Kalatzantonakis, P. (2026). *Chaos Lab — The Geometry of Chaos* (Version 1.0.2) [Computer software]. [GitHub](https://github.com/CodedK/pendulum-graphs).

The original code is available under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) and the [third-party licenses](docs/THIRD-PARTY.md).
