# Bounded two-term election safety with delayed authenticated vote replies

Three nodes, terms 0–2, unordered retained granted replies, no log replication. Exhaustive within a 10-transition depth bound. Candidates may advance terms and observe higher-term requests; one optional crash/restart cycle is modeled. Historical leaders retained. No liveness or complete Raft proof.

Run `node formal/interleavings.mjs`. Baseline must pass and all explicitly weakened rules must produce the expected violation. Executable host model only.
