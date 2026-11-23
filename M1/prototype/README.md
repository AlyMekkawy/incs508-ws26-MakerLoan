# MakerLoan prototype

NestJS API (`apps/api`) + Next.js web (`apps/web`) in one npm workspace.

## Install and run

```bash
cd M1/prototype
npm install
npm run dev        # API on http://localhost:4000, web on http://localhost:3000
```

Optional: copy `.env.example` to `.env` and fill in values. Never commit `.env`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | API + web in watch mode |
| `npm run build` | Build both apps |
| `npm run lint` | ESLint + Prettier check |
| `npm test` | API unit + e2e tests |
| `npm run seed` | Reset and seed the database |
