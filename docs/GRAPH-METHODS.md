# Spatial graphs

Each node is the terminal position of one independent pendulum at the specified time. Edges describe analytical relationships. The graph worker receives an observation after integration.

## Construction

| Construction | Rule |
| --- | --- |
| Radius | Add an undirected edge for every distinct pair with Euclidean distance ≤ ε. |
| Directed kNN | Each node selects up to k other nodes by ascending distance, then ascending member index. |
| Union kNN | Keep an undirected pair when either endpoint selects the other. |
| Mutual kNN | Keep an undirected pair when both endpoints select one another. |
| Complete | Connect every distinct pair, using physical distance as the stored weight. |
| MST | Dense Euclidean Prim traversal, starting at member zero and breaking equal candidate priorities by index. |

Duplicate coordinates remain separate nodes. Zero-length edges are valid. Every stored edge has a Euclidean weight in metres. UI IDs and GraphML IDs start at one. Arrays and index tuples inside raw JSON snapshots start at zero.

## Metrics

- **Degree and density.** Degree counts neighbors in an undirected graph and outgoing arcs in a directed graph. Density divides edge count by N(N−1)/2 or N(N−1), respectively. A singleton has density zero.
- **Connectivity.** The weak projection combines both directions. Component labels, size distributions and the largest component use this projection. Tarjan's algorithm also counts strongly connected components of a directed graph. Isolates have no incident edge.
- **Clustering.** Local clustering divides the number of edges between a node's neighbors by the possible neighbor pairs. Nodes of degree below two contribute zero to the mean. Global transitivity divides the sum of closed centered triples by all centered triples. Both use the simple undirected projection, including for directed kNN.
- **Path lengths.** Breadth-first traversal measures unweighted hops. Dijkstra traversal measures shortest-path cost along stored edges in metres. Directed searches follow outgoing arcs. Spatial diameter is the maximum straight-line tip separation and is reported in the studio. Graph diameter is the maximum shortest-path length in the selected graph and metric.
- **Disconnected results.** Full diameter and average path length require reachability for every ordered pair. An unreachable pair yields an undefined full-graph result. The largest weak component gets separate results when all its ordered pairs are reachable. A singleton has graph diameter zero and an undefined distinct-pair average.
- **Efficiency.** Average reciprocal distance uses all ordered pairs, assigning unreachable pairs zero contribution. Positive-distance weighted efficiency has reciprocal-metre units. A distinct reachable pair at zero cost makes weighted efficiency undefined.
- **Closeness.** Outgoing closeness is (reachable count / total possible other nodes) × (reachable count / sum of finite distances). The implementation reports zero for an isolated node and undefined when the entire reachable set has zero total distance.
- **Betweenness.** Brandes dependencies accumulate fractions of shortest paths passing through each internal node. Ordered sources are normalized by (N−1)(N−2). Positive-weight ties use equality of the computed numerical path costs. Weighted betweenness is undefined when an edge has zero cost because zero-cost cycles compromise shortest-path multiplicity. [NetworkX centrality notes](https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.centrality.betweenness_centrality.html)
- **Spanning tree and threshold sweep.** The reported MST weight spans the complete Euclidean point set. At any radius, the radius graph and the MST restricted to edges within that radius have the same connected components. The sweep samples 41 thresholds and counts the remaining components from sorted MST weights.

The path inspector highlights one deterministic shortest path between the chosen IDs. GraphML exports every analytical edge. For dense graphs the viewport displays a deterministic subset of at most 25,000 edges and reports the display count. The distance heatmap supports windows of up to 128 × 128 exact entries across all member IDs.

