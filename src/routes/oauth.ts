import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../config.js';
import { prisma } from '../db/index.js';
import { encrypt } from '../auth/encryption.js';

const router = Router();

const LINEAR_AUTH_URL = 'https://linear.app/oauth/authorize';
const LINEAR_TOKEN_URL = 'https://api.linear.app/oauth/token';
const LINEAR_USER_URL = 'https://api.linear.app/graphql';

interface OAuthState {
  slackUserId: string;
  slackTeamId: string;
  nonce: string;
}

function generateState(slackUserId: string, slackTeamId: string): string {
  const state: OAuthState = {
    slackUserId,
    slackTeamId,
    nonce: crypto.randomBytes(16).toString('hex'),
  };
  return jwt.sign(state, config.encryptionKey, { expiresIn: '10m' });
}

function verifyState(state: string): OAuthState | null {
  try {
    return jwt.verify(state, config.encryptionKey) as OAuthState;
  } catch {
    return null;
  }
}

router.get('/linear/connect', (req: Request, res: Response) => {
  const { slackUserId, slackTeamId } = req.query;

  if (!slackUserId || !slackTeamId) {
    res.status(400).json({ error: 'Missing slackUserId or slackTeamId' });
    return;
  }

  const state = generateState(slackUserId as string, slackTeamId as string);

  const params = new URLSearchParams({
    client_id: config.linear.clientId,
    redirect_uri: `${config.baseUrl}/oauth/linear/callback`,
    response_type: 'code',
    scope: 'read,write',
    state,
  });

  res.redirect(`${LINEAR_AUTH_URL}?${params.toString()}`);
});

router.get('/linear/callback', async (req: Request, res: Response) => {
  const { code, state, error } = req.query;

  if (error) {
    console.error('OAuth error:', error);
    res.status(400).send('Authorization denied');
    return;
  }

  if (!code || !state) {
    res.status(400).send('Missing code or state parameter');
    return;
  }

  const stateData = verifyState(state as string);
  if (!stateData) {
    res.status(400).send('Invalid or expired state');
    return;
  }

  try {
    const tokenResponse = await fetch(LINEAR_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.linear.clientId,
        client_secret: config.linear.clientSecret,
        code: code as string,
        redirect_uri: `${config.baseUrl}/oauth/linear/callback`,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      res.status(500).send('Failed to exchange code for token');
      return;
    }

    const tokens = await tokenResponse.json() as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };

    const userResponse = await fetch(LINEAR_USER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.access_token}`,
      },
      body: JSON.stringify({
        query: `query { viewer { id email name } }`,
      }),
    });

    const userData = await userResponse.json() as {
      data?: { viewer: { id: string; email: string; name: string } };
    };
    const linearUser = userData.data?.viewer;

    let slackUser = await prisma.slackUser.findFirst({
      where: {
        slackUserId: stateData.slackUserId,
        workspace: { teamId: stateData.slackTeamId },
      },
      include: { workspace: true },
    });

    if (!slackUser) {
      const workspace = await prisma.slackWorkspace.findUnique({
        where: { teamId: stateData.slackTeamId },
      });

      if (!workspace) {
        res.status(400).send('Workspace not found. Please install the app first.');
        return;
      }

      slackUser = await prisma.slackUser.create({
        data: {
          slackUserId: stateData.slackUserId,
          workspaceId: workspace.id,
        },
        include: { workspace: true },
      });
    }

    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

    await prisma.linearAccount.upsert({
      where: { slackUserId: slackUser.id },
      update: {
        linearUserId: linearUser?.id ?? '',
        linearEmail: linearUser?.email,
        linearName: linearUser?.name,
        accessToken: encrypt(tokens.access_token),
        refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope,
      },
      create: {
        slackUserId: slackUser.id,
        linearUserId: linearUser?.id ?? '',
        linearEmail: linearUser?.email,
        linearName: linearUser?.name,
        accessToken: encrypt(tokens.access_token),
        refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope,
      },
    });

    await prisma.auditLog.create({
      data: {
        slackTeamId: stateData.slackTeamId,
        slackUserId: stateData.slackUserId,
        action: 'linear_oauth_complete',
        details: { linearUserId: linearUser?.id },
      },
    });

    res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>Linear Connected</title></head>
        <body style="font-family: system-ui; text-align: center; padding: 50px;">
          <h1>✓ Linear Connected</h1>
          <p>Your Linear account has been connected. You can close this window.</p>
        </body>
      </html>
    `);
  } catch (err) {
    console.error('OAuth callback error:', err);
    res.status(500).send('An error occurred during authentication');
  }
});

export default router;
