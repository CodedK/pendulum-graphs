# Release checks

Use a clean checkout and a fresh browser profile. Record the commit, Node version, browser and renderer alongside any measurements. The [runbook](RUNBOOK.md) lists the commands and the files each test writes.

## Build and test

- [ ] Install from the lockfile. Run the type check, lint, unit tests and production build.
- [ ] Run the browser tests against that build. Review any changes to screenshots or benchmark files before including them.
- [ ] Check the console and network panel at the intended hosting path. Confirm the workers, WebGL viewport, charts and fonts load.

## Check the default experiment

- [ ] Open **300 Pendulums — The Butterfly Effect**. The first Play starts from release.
- [ ] Pause and enter 5 seconds. **Show farthest pair** should report about 90.22 cm. Seek away and back to check repeatability.
- [ ] In **Graph Lab**, change the radius while paused. The edge count should change for sufficiently different radii while the tip positions stay fixed.
- [ ] Save an experiment, export its JSON and import it into a second profile. Compare the five-second reading.
- [ ] Check the timeline and controls on a narrow screen. Try a PNG export.

## Package

- [ ] Check the version in the package, lockfile and [citation](CITATION.cff) against the intended release.
- [ ] Include [LICENSE](LICENSE), [NOTICE](NOTICE) and the relevant [third-party notices](docs/THIRD-PARTY.md) with distributed copies.
- [ ] Keep the previous static build until the new one passes the same checks at its final URL.
