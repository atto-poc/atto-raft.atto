# atto-raft.atto

A reusable Raft consensus core with leader election, replicated logs, snapshots and recovery.

## Proof of concept

Run three nodes, interrupt the leader and verify committed entries survive.

## Status

This branch introduces a bounded fixed-term election foundation. It is not a complete Raft implementation.

<!-- atto-poc-roadmap-v1 -->
## Implementation roadmap

**First executable demonstration:** Run three virtual nodes, interrupt leader and recover committed entries.

### Architecture
- node state
- election timer
- replicated log
- snapshot store

Keep state in explicit owners; use typed operations and bounded queues, with deterministic fixtures before real I/O.

### Milestones
1. Define state, operations, errors and a reference oracle; create an Atto package and runnable entry point if absent.
2. Implement the listed components and compare the demo with the oracle.
3. Add applicable actor isolation, cancellation, resource limits, and negative cases for invalid input, overload and duplicates.
4. Add applicable persistence and transport; test interruption, recovery, and deterministic replay.
5. Check the invariant below via property tests and bounded model checking/SMT where practical; document assumptions and counterexamples.
6. Qualify real guest execution and benchmark the fixed workload (throughput, p50/p95/p99 latency, peak memory, allocations).

### Acceptance criteria
- Election safety, log matching and committed-prefix preservation.
- Explicitly distinguish planned, implemented, and executed behavior; do not claim production readiness.
- Qualify applicable Java, Rust, LLVM, Forge, Cranelift, .NET, WASM and JS targets separately; AOT and zero-guest-GC where supported. Record pinned source/compiler SHA, command, runner and outcome; zero-step CI is NOT_EXECUTED and host-only tests do not certify guests.
- Keep negative tests, formal assumptions and reproducible workload fixtures. Report compiler/runtime/library gaps to canonical repositories.

Suggested layout: `src/` domain and adapters; `tests/` reference fixtures; `formal/` models; `bench/` workloads; `docs/` evidence. See [Atto specification](https://github.com/atto-lang/atto-spec) and [POC conformance](https://github.com/atto-poc/atto-poc-conformance).
<!-- /atto-poc-roadmap-v1 -->

<!-- atto-poc-implementation-v2 -->
## Detailed implementation design (proposed)

### Components and ownership
Term/vote store, log, node actor, election clock, replication driver. Define typed operations and explicit error outcomes; state mutation belongs to a single identified owner.

### Algorithm and milestones
Start with three deterministic in-process nodes and majority vote. Persist term/vote and entries before corresponding replies; commit current-term entries only after majority replication; apply in log order. Add snapshot and transport later.

### Executable acceptance workload
Elect leader, append 100 entries, isolate it, elect replacement, reconcile divergent suffix and restart all nodes from persisted state.

### Formal obligations
Check election safety, log matching, leader completeness and state machine safety over bounded partitions and crashes; do not claim liveness without timing assumptions. Document model bounds, assumptions and counterexamples; distinguish model evidence from implementation evidence.

### Benchmark
Election time, commit latency and log replication bytes. Record workload, source/compiler SHAs, runner, raw measurements and allocation/peak-memory data.

### Delivery gates
- Deterministic Atto fixture, independent oracle and negative tests.
- Real guest integration, bounded resource tests and failure injection.
- Formal checks and separate applicable backend qualification; AOT and zero-guest-GC require measured evidence. Host-only and zero-step CI do not certify guest execution.
<!-- /atto-poc-implementation-v2 -->


## Executable election foundation (first milestone)

The Atto package enumerates all 64 assignments of three voters (abstention or one of three candidates), and 20 single-voter grant transitions, including invalid candidate and repeated-request cases. It checks that at most one candidate reaches a majority in one term and that an already cast vote cannot change. Run `atto-java --check` then `atto-java` using the pinned Java compiler; expected stdout is `PASS raft-election`. The hosted workflow builds the actual compiler and runs the package. `z3 formal/election.smt2` must return UNSAT, SAT, UNSAT, UNSAT, SAT: election safety, quorum non-vacuity, vote preservation, grant idempotence and a negative control without single-vote exclusivity.

The model assumes one fixed term, three fixed voters, and serialized grants. It does not establish persistent votes across restart, term monotonicity, election liveness, log matching, committed-prefix preservation or actual distributed consensus. Implement those milestones next; do not treat the host solver as guest execution or the fixed-term model as full Raft. No execution claim until exact-head CI is checked.

### Volatile term and follower-log milestones

The term fixture checks 300 combinations of term, incoming term, vote and candidate. The fixed-capacity follower model admits one entry per request, validates the previous index and term, preserves exact duplicate suffixes, refuses conflicting same-term commands, refuses committed-prefix overwrite, and clamps commit advancement to a caller-confirmed matching index. It has 20 explicit log checks. These are serialized, in-memory transitions; the caller must already have validated the leader term and matched prefix. There is no transport, durable storage, leader election orchestration, crash/restart, or full consensus certification. The separate SMT models check abstract transition invariants and negative controls, not executable refinement.
