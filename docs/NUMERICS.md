# Numerical methods and reproducibility

## Model

The configuration uses two point masses and two rigid, massless rods. Each member has state `[a,b,u,v]` in Float64, with absolute angles from the downward vertical and angular velocities in radians per second. Angles and rates in the parameter editor and configuration JSON use degrees and degrees per second. Length, mass, acceleration, physical coordinates and energy use SI units.

The kinetic and potential energies determine the Lagrangian `K − U`. Define `d = a − b` and

```text
A = (m1 + m2) L1²
B = m2 L1 L2 cos(d)
C = m2 L2²
K = ½ A u² + B u v + ½ C v²
U = −(m1+m2) g L1 cos(a) − m2 g L2 cos(b)
r1 = −m2 L1 L2 sin(d) v² − (m1+m2) g L1 sin(a) − c u
r2 =  m2 L1 L2 sin(d) u² − m2 g L2 sin(b) − c v
a″ = (C r1 − B r2) / (AC − B²)
b″ = (A r2 − B r1) / (AC − B²)
```

Positive masses and lengths give a positive determinant. Each derivative evaluation solves this coupled system. The optional damping coefficient `c` has units N·m·s/rad. It applies generalized drag to each absolute angle, dissipating power `c(u²+v²)`. A physical damper attached between the rods would require a different torque law.

The first bob is at `(L1 sin a, −L1 cos a)`. The second adds `(L2 sin b, −L2 cos b)`. Every member evolves independently in the same gravitational field.

## Integration, observations and time

The physics worker runs classical RK4 in a fixed order with canonical steps of `1/hz`, defaulting to 1/960 s. The four derivative stages share reusable storage. Each requested observation starts from the preceding integer step. A positive remainder advances a private copy by one fractional RK4 step. Checkpoints always contain canonical states.

Sampled states for analysis retain Float64 precision. Exact-time statistics always use an independent Float64 observation. GPU history uses Float32 samples. Line segments approximate the trajectory between adjacent display samples. The final paused joint and endpoint positions use the exact observation. The microscope subtracts the centroid in Float64 before projecting to screen pixels, so tiny offsets remain visible.

The worker prepares history before playback to support random access and reverse replay. The browser's elapsed-time clock picks the display time. Changing speed, monitor refresh, sample rates or the order of seeks leaves the canonical integration order intact.

## Initial conditions

For a linear ensemble with N > 1, member i gets offset `spread × (i/(N−1) − ½)`. A singleton gets zero offset. Selecting both angles applies that offset to each angle. Adjacent linear spacing is `spread/(N−1)` per perturbed coordinate. Velocity spread follows the same ordering for the selected coordinates.

Seeded uniform samples lie inside the configured interval. Two groups occupy the two extremes. Gaussian mode uses Box–Muller draws with standard deviation `spread/6`. The Gaussian tails are unbounded. Custom input accepts one four-value row per member. The editor flags desired offsets that round to indistinguishable initial angles.

The default angles are 120° and 160° from the downward vertical. The 0.001° spread applies to the second arm. The numerical benchmark integrates each preset for its complete duration and records finite measurements at release, four, five, seven and twenty seconds.

## Spatial statistics

Distances use every unordered pair of distinct indices, including zero distances between different members. A single member has zero RMS radius and undefined pairwise metrics. Tied farthest pairs use the first lexicographic pair of zero-based indices. The interface displays one-based member IDs.

Percentiles linearly interpolate sorted distances at `q × (pairCount−1)`. The variance and covariance use population denominators. Reference mean distance excludes the reference itself. The maximum possible tip separation is twice the total rod length. Normalized diameter divides the measured maximum by this bound.

A monotone chain on distinct points gives the convex hull. A two-point hull has zero area and twice the segment length as its closed perimeter. The minimum-area oriented rectangle is chosen among orientations parallel to hull edges. Population covariance eigenvalues describe the principal spatial variances in square metres.

## Sensitivity, phase space and thresholds

The comparison pair is the reference and the final member, using the first member as the partner when the reference is the final one. Angular differences wrap with `atan2(sin Δθ, cos Δθ)`. The phase distance is the Euclidean norm of the two wrapped angles and the two rate differences divided by `sqrt(g/L̄)`, where `L̄ = (L1+L2)/2`. This yields a dimensionless metric. Phase portraits express the selected scaled coordinates in units of π. Wrapped projections omit line segments across the branch cut.

Finite-time logarithmic growth uses `ln(D(t)/D(0))/t` for positive phase distances and positive time. Undefined values become gaps. This diagnostic describes a particular pair and observation interval. Estimating an asymptotic Lyapunov exponent requires a separate tangent-space or renormalization experiment.

A threshold crossing is the first **sampled** time at or above the threshold. The Analytics panel displays the sampling interval. A crossing and subsequent return between samples can be missed. Exact snapshots use the specific requested timestamps independently of that grid.

## Validation and reconstruction

Vitest checks equilibrium, restoring signs, mirrored motion, rod lengths, short-time fourth-order convergence and reference trajectories. A default-ensemble test checks every member at 100 observations across 20 s against a 3 µJ absolute energy-drift ceiling. Additional tests cover dissipation, identical trajectories, precision loss, wrapped differences, deterministic seeded distributions, replay, independent sampling and transport clocks.

The checked-in fixture comes from SciPy DOP853 using independently eliminated scalar equations for the equal-mass, unit-length case. Regenerate it with `python scripts/reference.py` in a development environment containing SciPy and NumPy. Browser operation has no Python dependency.

Exported configurations record the application version, experiment identity and creation time, integration method, frequencies, physical parameters, seed, perturbation rules and graph settings. Loading a configuration recomputes trajectories. Repeated calculations are deterministic within the tested numerical environment. Different engines can implement transcendental functions with small rounding differences that grow during long chaotic evolution.
