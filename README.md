# Draft Lottery Studio

A client-side React + Vite custom draft lottery designed for easy Vercel deployment.

## Default lottery model

If you use the built-in defaults, last year's standings translate directly into linear weights:

- rank 1 = 1 weight
- rank 2 = 2 weights
- ...
- rank N = N weights

Weights are normalized to 100% and are used as the starting probability for the first pick.

## Modes

- **Standard:** each drawn team gets the next available pick, starting at #1.
- **Reverse:** each drawn team gets the latest available pick, starting at #N; the final team remaining gets #1.

## Transparency features

- visible starting odds and eligibility state
- draw-by-draw audit table
- client-side random source via `crypto.getRandomValues`
- exportable JSON audit file
- shareable setup URL
- no backend/database required

## Local development

```bash
npm install
npm run dev
```

## Vercel

Create a new Vercel project from this folder. Vercel will detect the Vite app; the build command is `npm run build` and the output directory is `dist`.
