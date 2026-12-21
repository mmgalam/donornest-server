# DonorNest (Server)

REST API for DonorNest, a blood donation platform for Bangladesh.

**Live API:** [https://আপনার-server-url.vercel.app](https://donornest-server.vercel.app)
**Client repository:** [https://github.com/আপনার-username/donornest-client](https://github.com/mmgalam/donornest-client)

## Purpose

Provides authentication checks, role based access, donation requests, donor search, funding and chatbot endpoints for the DonorNest client.

## Key features

- Modular Express and TypeScript structure
- JWT verification on private routes
- Role and status middleware (admin, volunteer, donor, blocked users)
- Donation request CRUD with filtering and pagination
- Atomic donate action so two donors cannot take the same request
- Public donor search and pending request list
- Stripe Checkout with server side payment verification and duplicate protection
- Statistics and chart data endpoints
- AI chatbot endpoint with input limits and rate limiting
- District and upazila data of Bangladesh

## npm packages

express, cors, dotenv, mongodb, jsonwebtoken, stripe, typescript, tsx

## Run locally

```bash
git clone <this repo>
cd donornest-server
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

## Environment variables

See `.env.example`. Real values are never committed.
