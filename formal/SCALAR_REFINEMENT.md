# Scalar source refinement

Translate the actual bounded scalar gate's restricted if/return grammar into SMT expressions and check equivalence to a separate reference expression over signed 64-bit inputs and declared operation tags. Check every existing literal assertion, a reachable changed-return mutation, and non-vacuity of zero/nonzero outcomes. No source edits, compiler lowering theorem, actor, durability or network claim. The translator deliberately fails closed on other syntax. Mathematical addition is safe here: the lock issuance branch is capped below 1,000,000; no other gate adds inputs.

Run `node formal/verify-gate.mjs` with Z3 installed. Expected UNSAT/SAT/UNSAT/SAT/SAT.
