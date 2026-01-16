import { config } from '../config.js';
import { prisma } from '../db/index.js';
import { encrypt, decrypt } from './encryption.js';
import { createSignedState, verifyState } from './state.js';
import type { LinearAccount } from '@prisma/client';

export const LINEAR_AUTH_URL = 'https://linear.app/oauth/authorize';
export const LINEAR_TOKEN_URL = 'https://api.linear.app/oauth/token';
export const LINEAR_SCOPES = ['read', 'write', 'issues:create', 'comments:create'];

export function generateAuthUrl(slackUserId: string, slackTeamId: string): string {
  const state = createSignedState({ slackUserId, slackTeamId });

  const params = new URLSearchParams({
    client_id: config.linear.clientId,
    redirect_uri: `${config.baseUrl}/oauth/linear/callback`,
    response_type: 'code',
    scope: LINEAR_SCOPES.join(','),
    state,
    prompt: 'consent',
  });

  return `${LINEAR_AUTH_URL}?${params.toString()}`;
}

export async function handleCallback(
  code: string,
  state: string
): Promise<{ slackUserId: string; slackTeamId: string }> {
  const stateData = verifyState(state);

  const tokenResponse = await fetch(LINEAR_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.linear.clientId,
      client_secret: config.linear.clientSecret,
      redirect_uri: `${config.baseUrl}/oauth/linear/callback`,
      code,
    }),
  });

  if (!tokenResponse.ok) {
    const error = await tokenResponse.text();
    throw new Error(`Failed to exchange code for token: ${error}`);
  }

  const tokens = (await tokenResponse.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    token_type: string;
    scope?: string;
  };

  const userResponse = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokens.access_token}`,
    },
    body: JSON.stringify({
      query: '{ viewer { id email name } }',
    }),
  });

  if (!userResponse.ok) {
    throw new Error('Failed to fetch Linear user info');
  }

  const userData = (await userResponse.json()) as {
    data: { viewer: { id: string; email: string; name: string } };
  };
  const linearUser = userData.data.viewer;

  const workspace = await prisma.slackWorkspace.findUnique({
    where: { teamId: stateData.slackTeamId },
  });

  if (!workspace) {
    throw new Error('Slack workspace not found');
  }

  const slackUser = await prisma.slackUser.upsert({
    where: {
      slackUserId_workspaceId: {
        slackUserId: stateData.slackUserId,
        workspaceId: workspace.id,
      },
    },
    update: {},
    create: {
      slackUserId: stateData.slackUserId,
      workspaceId: workspace.id,
    },
  });

  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000)
    : null;

  await prisma.linearAccount.upsert({
    where: { slackUserId: slackUser.id },
    update: {
      linearUserId: linearUser.id,
      linearEmail: linearUser.email,
      linearName: linearUser.name,
      accessToken: encrypt(tokens.access_token),
      refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
      tokenExpiresAt: expiresAt,
      scopes: tokens.scope ?? LINEAR_SCOPES.join(','),
    },
    create: {
      slackUserId: slackUser.id,
      linearUserId: linearUser.id,
      linearEmail: linearUser.email,
      linearName: linearUser.name,
      accessToken: encrypt(tokens.access_token),
      refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
      tokenExpiresAt: expiresAt,
      scopes: tokens.scope ?? LINEAR_SCOPES.join(','),
    },
  });

  return stateData;
}

export async function getLinearToken(
  slackUserId: string,
  workspaceId: string
): Promise<string | null> {
  const slackUser = await prisma.slackUser.findUnique({
    where: {
      slackUserId_workspaceId: {
        slackUserId,
        workspaceId,
      },
    },
    include: { linearAccount: true },
  });

  if (!slackUser?.linearAccount) {
    return null;
  }

  const account = slackUser.linearAccount;

  if (await shouldRefreshToken(account)) {
    const refreshedAccount = await refreshTokenIfNeeded(account);
    if (refreshedAccount) {
      return decrypt(refreshedAccount.accessToken);
    }
  }

  return decrypt(account.accessToken);
}

async function shouldRefreshToken(account: LinearAccount): Promise<boolean> {
  if (!account.tokenExpiresAt) {
    return false;
  }
  const bufferMs = 5 * 60 * 1000;
  return new Date(account.tokenExpiresAt).getTime() - bufferMs < Date.now();
}

export async function refreshTokenIfNeeded(
  linearAccount: LinearAccount
): Promise<LinearAccount | null> {
  if (!linearAccount.refreshToken) {
    return null;
  }

  if (!await shouldRefreshToken(linearAccount)) {
    return linearAccount;
  }

  const refreshToken = decrypt(linearAccount.refreshToken);

  const tokenResponse = await fetch(LINEAR_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.linear.clientId,
      client_secret: config.linear.clientSecret,
      refresh_token: refreshToken,
    }),
  });

  if (!tokenResponse.ok) {
    console.error('Failed to refresh Linear token');
    return null;
  }

  const tokens = (await tokenResponse.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000)
    : null;

  return prisma.linearAccount.update({
    where: { id: linearAccount.id },
    data: {
      accessToken: encrypt(tokens.access_token),
      refreshToken: tokens.refresh_token
        ? encrypt(tokens.refresh_token)
        : linearAccount.refreshToken,
      tokenExpiresAt: expiresAt,
    },
  });
}
