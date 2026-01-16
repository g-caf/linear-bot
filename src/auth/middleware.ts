import { Middleware, SlackCommandMiddlewareArgs, SlackActionMiddlewareArgs } from '@slack/bolt';
import { prisma } from '../db/index.js';
import { generateAuthUrl } from './linear.js';

type CommandMiddleware = Middleware<SlackCommandMiddlewareArgs>;
type ActionMiddleware = Middleware<SlackActionMiddlewareArgs>;

export const requireLinearAuth: CommandMiddleware = async ({ command, client, next }) => {
  const teamId = command.team_id;
  const userId = command.user_id;

  const workspace = await prisma.slackWorkspace.findUnique({
    where: { teamId },
  });

  if (!workspace) {
    await client.chat.postEphemeral({
      channel: command.channel_id,
      user: userId,
      text: 'This workspace is not set up. Please reinstall the app.',
    });
    return;
  }

  const slackUser = await prisma.slackUser.findUnique({
    where: {
      slackUserId_workspaceId: {
        slackUserId: userId,
        workspaceId: workspace.id,
      },
    },
    include: { linearAccount: true },
  });

  if (!slackUser?.linearAccount) {
    const authUrl = generateAuthUrl(userId, teamId);
    await client.chat.postEphemeral({
      channel: command.channel_id,
      user: userId,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: 'You need to connect your Linear account first.',
          },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: {
                type: 'plain_text',
                text: 'Connect Linear',
              },
              url: authUrl,
              style: 'primary',
            },
          ],
        },
      ],
    });
    return;
  }

  await next();
};

export const requireLinearAuthAction: ActionMiddleware = async ({ body, client, next }) => {
  const teamId = body.team?.id;
  const userId = body.user.id;

  if (!teamId) {
    return;
  }

  const workspace = await prisma.slackWorkspace.findUnique({
    where: { teamId },
  });

  if (!workspace) {
    return;
  }

  const slackUser = await prisma.slackUser.findUnique({
    where: {
      slackUserId_workspaceId: {
        slackUserId: userId,
        workspaceId: workspace.id,
      },
    },
    include: { linearAccount: true },
  });

  if (!slackUser?.linearAccount) {
    const authUrl = generateAuthUrl(userId, teamId);
    
    if ('channel' in body && body.channel) {
      await client.chat.postEphemeral({
        channel: body.channel.id as string,
        user: userId,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: 'You need to connect your Linear account first.',
            },
          },
          {
            type: 'actions',
            elements: [
              {
                type: 'button',
                text: {
                  type: 'plain_text',
                  text: 'Connect Linear',
                },
                url: authUrl,
                style: 'primary',
              },
            ],
          },
        ],
      });
    }
    return;
  }

  await next();
};
