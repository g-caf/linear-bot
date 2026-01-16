import { Router } from 'express';
import oauthRouter from './oauth.js';
import slackRouter from './slack.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/oauth', oauthRouter);
router.use('/slack', slackRouter);

export default router;
