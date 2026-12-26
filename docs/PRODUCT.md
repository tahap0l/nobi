# What Nobi is for

For anyone, person or agent, deciding what to build. How it is built is in
[CONTRIBUTING.md](../CONTRIBUTING.md), what it defends against in [SECURITY.md](../SECURITY.md).

**In one sentence:** Nobi shows what a coding agent is about to do, how risky it is and why, and lets
nothing dangerous through without a person.

**Who it is for:** someone running one or more coding agents who looks at something else while they
work. Today such a person misses a question in a terminal, or approves it on reflex.

## What decides

In this order; when two pull apart, the earlier one wins.

1. **Never in the way of the agent.** If Nobi is closed, slow or broken, the agent goes on as if it
   weren't there.
2. **A person decides what is dangerous.** Nothing HIGH or CRITICAL is approved by itself.
3. **What is shown is what runs.** The whole request, and what Nobi can't see or keep is said.
4. **Quiet until needed.** It folds away, and uses no CPU while hidden. A false alarm costs trust, so
   a new rule has to leave everyday commands alone.
5. **Private.** No telemetry, and no network the user didn't switch on.
6. **For everybody.** Windows, macOS and Linux, in Turkish and English first.
7. **Good company.** Mascots, voices and cards are welcome as long as they cost nothing above.

## What it is not

- A sandbox: an approved command has the user's full rights.
- A backup: it keeps what it knew would be deleted, and says when it couldn't.
- An autopilot: it suggests rules, the user adds them.
- A service: no account and no server of ours.

## Before adding a feature

- Which decision does it make easier or safer for the person at the screen?
- What does it do when Nobi is closed, paused or wrong?
- Can it be off until somebody asks for it? If it needs the network or the microphone, it has to be.
