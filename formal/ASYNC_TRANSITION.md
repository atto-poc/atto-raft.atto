# Explore crash-safe asynchronous election votes and delayed replies

Three nodes, one contested term, no log replication. Request delivery may be withheld, granted replies remain in an unordered network and may be redelivered. Candidate and received masks are volatile; votedFor persists. Historical elected mask records even crashed leaders. Separate executable two-term delayed-reply traces exercise competing candidates, replay order, volatile crash/restart, and a stale-response acceptance mutation. The two-term traces are targeted, not exhaustive. No multi-term liveness or native/disk claim.

Run `node formal/async-transition.mjs`. Baseline must pass, non-vacuity counters must be nonzero, and each deliberately unsafe mutation must produce its expected violation. This is an executable finite host model; native runtime refinement is separate.
