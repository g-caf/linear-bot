import { Installation, InstallationQuery } from '@slack/bolt';
import { prisma } from '../db/index.js';
import { encrypt, decrypt } from './encryption.js';

export const installationStore = {
  storeInstallation: async (installation: Installation): Promise<void> => {
    const teamId = installation.team?.id;
    if (!teamId) {
      throw new Error('Team ID is required for installation');
    }

    const encryptedBotToken = encrypt(installation.bot?.token ?? '');

    await prisma.slackWorkspace.upsert({
      where: { teamId },
      update: {
        teamName: installation.team?.name,
        botToken: encryptedBotToken,
        botUserId: installation.bot?.userId,
        updatedAt: new Date(),
      },
      create: {
        teamId,
        teamName: installation.team?.name,
        botToken: encryptedBotToken,
        botUserId: installation.bot?.userId,
      },
    });
  },

  fetchInstallation: async (
    installQuery: InstallationQuery<boolean>
  ): Promise<Installation> => {
    const teamId = installQuery.teamId;
    if (!teamId) {
      throw new Error('Team ID is required');
    }

    const workspace = await prisma.slackWorkspace.findUnique({
      where: { teamId },
    });

    if (!workspace) {
      throw new Error(`No installation found for team ${teamId}`);
    }

    const decryptedBotToken = decrypt(workspace.botToken);

    return {
      team: { id: workspace.teamId, name: workspace.teamName ?? undefined },
      enterprise: undefined,
      user: { id: '', token: undefined, scopes: [] },
      bot: {
        token: decryptedBotToken,
        userId: workspace.botUserId ?? '',
        scopes: [],
        id: '',
      },
      tokenType: 'bot',
      isEnterpriseInstall: false,
    } as unknown as Installation;
  },

  deleteInstallation: async (
    installQuery: InstallationQuery<boolean>
  ): Promise<void> => {
    const teamId = installQuery.teamId;
    if (!teamId) {
      throw new Error('Team ID is required');
    }

    await prisma.slackWorkspace.delete({
      where: { teamId },
    });
  },
};

export async function getWorkspaceByTeamId(teamId: string) {
  return prisma.slackWorkspace.findUnique({
    where: { teamId },
  });
}

export async function getBotTokenForWorkspace(teamId: string): Promise<string | null> {
  const workspace = await getWorkspaceByTeamId(teamId);
  if (!workspace) {
    return null;
  }
  return decrypt(workspace.botToken);
}
