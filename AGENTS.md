# Attomik Starter

Read [CLAUDE.md](CLAUDE.md) for the shared engineering rules and
[the agent contract](ai/AGENT_CONTRACT.md) for permissions and review boundaries.
Start with [context](docs/context.md), [architecture](docs/ARCHITECTURE.md),
[the module contract](docs/MODULES.md), relevant [decisions](docs/decisions.md)
and [the backlog](docs/tasks.md). Keep `design-reference/` read-only.

Follow [verification](README.md#verification) before committing. Run
`pnpm verify`, plus `pnpm verify:db` for schema or data access changes.
For UI work, read [UI standards](docs/UI_STANDARDS.md), run `pnpm verify:ui`
and report the [audit](docs/UI_AUDIT.md) contact sheet path. Fix failures
without weakening checks. Update backlog status and [the build log](docs/build-log.md).
