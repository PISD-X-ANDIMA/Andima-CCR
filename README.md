This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Database & Architecture Documentation

The Customer Credit Risk (C1 / CCR) subsystem is powered by **Neon Serverless Postgres** via **Prisma ORM** and **Neon Object Storage**.

- [Database Schema Reference](docs/DATABASE_SCHEMA_REFERENCE.md) - Exhaustive data dictionary covering all 12 C1 models, cross-module relationships, and 11 database stored procedures.
- [Database Migration & Seeding Runbook](docs/DATABASE_MIGRATION_AND_SEEDING_GUIDE.md) - Step-by-step operational guide for schema migrations (`npm run db:push`), routine deployments (`npm run db:routines`), idempotent database seeding (`npm run db:seed`), and Neon Object Storage setup.

### Database Commands

```bash
# Push Prisma schema to Neon Serverless Postgres
npm run db:push

# Deploy C1 stored procedures, functions, and column defaults
npm run db:routines

# Seed idempotent test and baseline data into Neon
npm run db:seed

# Migrate historical data and files from legacy Supabase to Neon
npm run db:migrate-c1
```

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
