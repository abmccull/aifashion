# StyleTryOn mobile app

Expo / React Native client for the StyleTryOn virtual try-on prototype.

Setup, scripts, and known gaps are in the [root README](../README.md). The December 2026 health report is in [docs/AUDIT-2026-12.md](../docs/AUDIT-2026-12.md).

```bash
cp .env.example .env.development
npm ci
npm start
```

CI lints and typechecks the files imported by `App.tsx`. Other modules under `src/` are unused by the current navigator.
