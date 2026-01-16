import express, { Request, Response, NextFunction } from 'express';
import pkg from '@slack/bolt';
const { App, ExpressReceiver } = pkg;
import { config } from './config.js';
import routes from './routes/index.js';
import { registerCommands } from './slack/commands/index.js';
import { registerActions } from './slack/actions/index.js';
import { registerMentions } from './slack/mentions/index.js';

const PORT = process.env.PORT || 3000;

const receiver = new ExpressReceiver({
  signingSecret: config.slack.signingSecret,
  endpoints: '/slack/events',
});

const app = new App({
  token: config.slack.botToken,
  receiver,
});

registerCommands(app);
registerActions(app);
registerMentions(app);

const expressApp = receiver.app;

expressApp.use(express.json());

expressApp.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

expressApp.use(routes);

expressApp.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

(async () => {
  await app.start(PORT);
  console.log(`⚡️ Linear-Slack Bot is running on port ${PORT}`);
})();

export { app, expressApp };
