# How to find implicit state machines

Use this guide only when the user asks to find implicit finite state machines (FSMs) or make a lifecycle explicit.

Review the requested scope, or scan the codebase if no scope is given. Stop at proposals unless the user also asks for implementation.

## Trace the lifecycle

Look for flags updated together, nullable fields used as status markers, repeated combinations of guards, and operations that callers must perform in a particular order.

Follow one entity through its readers and writers. Identify the initial state, which events change it, and how its history affects what can happen next. Check callers and tests for retries, cancellation, resets and late responses where relevant.

Check which combinations can actually occur. For example, `isLoading` and existing `data` may coexist during a refresh. Preserve independent facts separately. Recommend a state machine only when it would remove a concrete source of complexity or errors.

## Propose an explicit model for each finding

Rank findings by the benefit of each change relative to its cost.

1. Cite the files and symbols that encode the lifecycle. Show a concrete sequence of events that exposes a maintenance problem or a possible bug.
2. Map the current representation to named states and the data each carries. Sketch the simplest suitable representation in the project's language and identify the module that owns transitions.
3. Show the transitions as `current state + event [guard] → next state + effects`. Identify which checks or fields the model would replace and how it handles unexpected events.
4. Explain the trade-offs and how to verify equivalent behaviour through the module's interface. Separate suspected bugs and proposed behaviour changes from the refactor.

Report the scope examined and any gaps in the evidence. If no candidate justifies a change, say so.
