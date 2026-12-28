# Contributing to 3rdeye

Thank you for helping build `3rdeye`!

## Branching Strategy

- **`main`**: Protected release branch. Direct pushes are disabled. Releases are cut from `main` via tags (`v*.*.*`).
- **`develop`**: Integration branch for upcoming features and fixes.
- **`feat/<name>` / `fix/<name>`**: Branch from `develop` and open a Pull Request back into `develop`.

## Local Development

```bash
bun install
bun run typecheck
bun run lint
bun run build
```

## Pull Request Checklist

1. Fill out the PR template completely.
2. Ensure `bun run typecheck`, `bun run lint`, and `bun run build` pass.
3. Add screenshots or recordings for any HUD or web UI changes.
