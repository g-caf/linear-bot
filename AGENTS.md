# Linear Slack Bot - Agent Instructions

## Build & Run Commands

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Push schema to database
npx prisma db push

# Development (with hot reload)
npm run dev

# Production build
npm run build

# Production run
npm start
```

## Type Check

```bash
npx tsc --noEmit
```

## Project Structure

- `src/index.ts` - Entry point, Express + Slack Bolt app
- `src/config.ts` - Environment variable loading
- `src/db/` - Prisma database client
- `src/auth/` - OAuth flows for Slack and Linear, encryption
- `src/linear/` - MCP client for Linear API
- `src/slack/` - Slack Bolt commands, modals, actions
- `src/routes/` - Express routes for OAuth callbacks

## Key Files

- `prisma/schema.prisma` - Database schema
- `.env.example` - Required environment variables

## Testing Locally

1. Copy `.env.example` to `.env` and fill in values
2. Use ngrok for Slack webhook: `ngrok http 3000`
3. Update Slack app URLs to ngrok URL
4. Run `npm run dev`
