# Linear Slack Bot

A Slack bot that integrates with Linear's official MCP server to provide full issue management from Slack.

## Features

- `/linear create` - Create new Linear issues via modal
- `/linear search <query>` - Search existing issues
- `/linear issue <ABC-123>` - View/edit issue details
- `/linear comment <ABC-123> <text>` - Add comments to issues
- `/linear connect` - Link your Linear account
- Message action: Create issues from any Slack message

## Prerequisites

- Node.js 20+
- PostgreSQL database
- Slack workspace admin access
- Linear workspace admin access

## Setup

### 1. Create Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and create a new app
2. Under **OAuth & Permissions**, add these Bot Token Scopes:
   - `commands`
   - `chat:write`
   - `chat:write.public`
   - `users:read`
   - `im:write`
3. Under **Slash Commands**, create `/linear`
4. Under **Interactivity & Shortcuts**, enable and set Request URL to `https://your-domain.com/slack/events`
5. Install the app to your workspace
6. Copy the Bot Token, Signing Secret, Client ID, and Client Secret

### 2. Create Linear OAuth App

1. Go to [Linear Settings > API > OAuth Applications](https://linear.app/settings/api)
2. Create a new OAuth application
3. Set redirect URI to `https://your-domain.com/oauth/linear/callback`
4. Request scopes: `read`, `write`
5. Copy the Client ID and Client Secret

### 3. Configure Environment

```bash
cp .env.example .env
```

Fill in all values in `.env`:

```
SLACK_BOT_TOKEN=xoxb-...
SLACK_SIGNING_SECRET=...
SLACK_CLIENT_ID=...
SLACK_CLIENT_SECRET=...
LINEAR_CLIENT_ID=...
LINEAR_CLIENT_SECRET=...
DATABASE_URL=postgresql://...
ENCRYPTION_KEY=<32-byte-hex-key>
JWT_SECRET=<random-secret>
BASE_URL=https://your-domain.com
PORT=3000
```

Generate encryption key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Install Dependencies & Setup Database

```bash
npm install
npx prisma generate
npx prisma db push
```

### 5. Run

Development:
```bash
npm run dev
```

Production:
```bash
npm run build
npm start
```

## Usage

### Connect Linear Account

Each Slack user must connect their Linear account:
```
/linear connect
```

### Create Issues

From command:
```
/linear create
```

Or use the message action menu on any Slack message → "Create Linear Issue"

### Search Issues

```
/linear search broken login
```

### View Issue

```
/linear issue ENG-123
```

### Comment on Issue

```
/linear comment ENG-123 This is fixed in the latest deploy
```

## Architecture

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Slack     │────▶│  This Bot        │────▶│  Linear MCP     │
│  Workspace  │     │  (Node/Express)  │     │  Server         │
└─────────────┘     └──────────────────┘     └─────────────────┘
                            │
                            ▼
                    ┌──────────────┐
                    │  PostgreSQL  │
                    │  (tokens)    │
                    └──────────────┘
```

## Project Structure

```
src/
├── index.ts          # Entry point
├── config.ts         # Environment configuration
├── types/            # TypeScript types
├── db/               # Prisma client
├── auth/             # OAuth & encryption
│   ├── encryption.ts
│   ├── linear.ts
│   ├── slack.ts
│   └── state.ts
├── linear/           # Linear MCP client
│   ├── client.ts
│   ├── formatters.ts
│   └── index.ts
├── slack/            # Slack Bolt app
│   ├── app.ts
│   ├── commands/
│   ├── modals/
│   └── actions/
└── routes/           # Express routes
    ├── index.ts
    └── oauth.ts
```

## Deployment

### Render / Fly.io / Railway

1. Push code to GitHub
2. Connect repo to your platform
3. Set environment variables
4. Deploy

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
RUN npx prisma generate
CMD ["npm", "start"]
```

## License

MIT
