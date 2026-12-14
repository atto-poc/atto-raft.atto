# Distributed safety obligations

Three fixed voters; vote identity 0/1/2; two candidate elections in one term; durable vote retained after crash. Abstract vote persistence and atomic grant, not disk I/O or asynchronous Raft.

Run `z3 formal/distributed-safety.smt2`. Expected results: unsat, sat, sat. UNSAT checks exclude invariant violations under the stated assumptions; SAT checks are positive or weakened-rule witnesses, not production test receipts. Integer arithmetic is mathematical, with explicit bounds where modeled. These are abstract safety obligations, not a compiler refinement proof.
