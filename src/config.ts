import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, defaultValue: string): string {
  return process.env[name] ?? defaultValue;
}

export const config = {
  // Slack
  slack: {
    botToken: required("SLACK_BOT_TOKEN"),
    signingSecret: required("SLACK_SIGNING_SECRET"),
    clientId: required("SLACK_CLIENT_ID"),
    clientSecret: required("SLACK_CLIENT_SECRET"),
    appToken: optional("SLACK_APP_TOKEN", ""),
  },

  // Linear
  linear: {
    clientId: required("LINEAR_CLIENT_ID"),
    clientSecret: required("LINEAR_CLIENT_SECRET"),
    authUrl: "https://linear.app/oauth/authorize",
    tokenUrl: "https://api.linear.app/oauth/token",
    mcpUrl: "https://mcp.linear.app/sse",
    scopes: ["read", "write", "issues:create", "comments:create"],
  },

  // Database
  database: {
    url: required("DATABASE_URL"),
  },

  // Security
  encryptionKey: required("ENCRYPTION_KEY"),
  jwtSecret: required("JWT_SECRET"),

  // Server
  port: parseInt(optional("PORT", "3000"), 10),
  baseUrl: required("BASE_URL"),
} as const;

export type Config = typeof config;
