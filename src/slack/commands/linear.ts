import type { AllMiddlewareArgs, SlackCommandMiddlewareArgs } from "@slack/bolt";
import { openCreateIssueModal } from "../modals/createIssue.js";
import { LinearMcpClient } from "../../linear/client.js";
import { getLinearToken, generateAuthUrl } from "../../auth/linear.js";
import { getWorkspaceByTeamId } from "../../auth/slack.js";
import { formatIssueForSlack, formatSearchResultsForSlack } from "../../linear/formatters.js";

type CommandArgs = SlackCommandMiddlewareArgs & AllMiddlewareArgs;

const HELP_MESSAGE = `
*Linear Bot Commands*

\`/linear connect\` - Connect your Linear account
\`/linear my\` - List your open issues
\`/linear create\` - Create a new issue
\`/linear search <query>\` - Search for issues
\`/linear issue <ID>\` - View issue details (e.g., \`/linear issue ENG-123\`)
\`/linear comment <ID> <message>\` - Add a comment to an issue
\`/linear help\` - Show this help message

*Examples:*
• \`/linear my\` - Show your assigned open issues
• \`/linear create\` - Opens a modal to create a new issue
• \`/linear search bug in login\` - Search for issues matching "bug in login"
• \`/linear issue ENG-456\` - View details of issue ENG-456
• \`/linear comment ENG-456 Fixed in latest release\` - Add a comment
`.trim();

async function getLinearClientForUser(
  slackUserId: string,
  slackTeamId: string
): Promise<{ client: LinearMcpClient } | { authUrl: string }> {
  const workspace = await getWorkspaceByTeamId(slackTeamId);
  if (!workspace) {
    return { authUrl: generateAuthUrl(slackUserId, slackTeamId) };
  }

  const token = await getLinearToken(slackUserId, workspace.id);
  if (!token) {
    return { authUrl: generateAuthUrl(slackUserId, slackTeamId) };
  }

  return { client: new LinearMcpClient(token) };
}

export async function handleLinearCommand({
  command,
  ack,
  respond,
  client,
}: CommandArgs): Promise<void> {
  await ack();

  const args = command.text.trim().split(/\s+/);
  const subcommand = args[0]?.toLowerCase() || "help";
  const subArgs = args.slice(1);

  switch (subcommand) {
    case "connect":
      await handleConnect({
        respond,
        slackUserId: command.user_id,
        slackTeamId: command.team_id,
      });
      break;

    case "my":
    case "mine":
    case "issues":
      await handleMyIssues({
        respond,
        slackUserId: command.user_id,
        slackTeamId: command.team_id,
      });
      break;

    case "create":
      await handleCreate({ client, triggerId: command.trigger_id });
      break;

    case "search":
      await handleSearch({
        respond,
        query: subArgs.join(" "),
        slackUserId: command.user_id,
        slackTeamId: command.team_id,
      });
      break;

    case "issue":
      await handleIssue({
        respond,
        issueId: subArgs[0],
        slackUserId: command.user_id,
        slackTeamId: command.team_id,
      });
      break;

    case "comment":
      await handleComment({
        respond,
        issueId: subArgs[0],
        message: subArgs.slice(1).join(" "),
        slackUserId: command.user_id,
        slackTeamId: command.team_id,
      });
      break;

    case "help":
    default:
      await respond({
        text: HELP_MESSAGE,
        response_type: "ephemeral",
      });
      break;
  }
}

async function handleConnect({
  respond,
  slackUserId,
  slackTeamId,
}: {
  respond: CommandArgs["respond"];
  slackUserId: string;
  slackTeamId: string;
}): Promise<void> {
  const authUrl = generateAuthUrl(slackUserId, slackTeamId);
  await respond({
    text: `🔗 Connect your Linear account to get started:\n<${authUrl}|Click here to authorize Linear>`,
    response_type: "ephemeral",
  });
}

async function handleMyIssues({
  respond,
  slackUserId,
  slackTeamId,
}: {
  respond: CommandArgs["respond"];
  slackUserId: string;
  slackTeamId: string;
}): Promise<void> {
  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await respond({
      text: `🔗 Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      response_type: "ephemeral",
    });
    return;
  }

  try {
    const issuesResult = await result.client.getMyIssues(15);
    const content = issuesResult.content;
    let issues: any[] = [];

    if (Array.isArray(content) && content.length > 0 && content[0].type === "text") {
      const parsed = JSON.parse(content[0].text);
      issues = parsed.issues || parsed || [];
    }

    if (issues.length === 0) {
      await respond({
        text: "🎉 You have no open issues assigned to you!",
        response_type: "ephemeral",
      });
      return;
    }

    const blocks = formatSearchResultsForSlack(issues);
    await respond({
      text: `Your open issues (${issues.length})`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Your Open Issues* (${issues.length})`,
          },
        },
        { type: "divider" },
        ...blocks.slice(1), // Skip the header from formatSearchResultsForSlack
      ],
      response_type: "ephemeral",
    });
  } catch (error) {
    console.error("Error fetching my issues:", error);
    await respond({
      text: `❌ Failed to fetch your issues: ${error instanceof Error ? error.message : "Unknown error"}`,
      response_type: "ephemeral",
    });
  } finally {
    await result.client.close();
  }
}

async function handleCreate({
  client,
  triggerId,
}: {
  client: CommandArgs["client"];
  triggerId: string;
}): Promise<void> {
  await openCreateIssueModal({ client, triggerId });
}

async function handleSearch({
  respond,
  query,
  slackUserId,
  slackTeamId,
}: {
  respond: CommandArgs["respond"];
  query: string;
  slackUserId: string;
  slackTeamId: string;
}): Promise<void> {
  if (!query) {
    await respond({
      text: "Please provide a search query. Usage: `/linear search <query>`",
      response_type: "ephemeral",
    });
    return;
  }

  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await respond({
      text: `🔗 Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      response_type: "ephemeral",
    });
    return;
  }

  try {
    const searchResult = await result.client.searchIssues({ query, limit: 10 });
    const content = searchResult.content;
    let issues: any[] = [];

    if (Array.isArray(content) && content.length > 0 && content[0].type === "text") {
      const parsed = JSON.parse(content[0].text);
      issues = parsed.issues || parsed || [];
    }

    const blocks = formatSearchResultsForSlack(issues);
    await respond({
      text: `Search results for "${query}"`,
      blocks,
      response_type: "ephemeral",
    });
  } catch (error) {
    console.error("Error searching issues:", error);
    await respond({
      text: `❌ Failed to search issues: ${error instanceof Error ? error.message : "Unknown error"}`,
      response_type: "ephemeral",
    });
  } finally {
    await result.client.close();
  }
}

async function handleIssue({
  respond,
  issueId,
  slackUserId,
  slackTeamId,
}: {
  respond: CommandArgs["respond"];
  issueId: string | undefined;
  slackUserId: string;
  slackTeamId: string;
}): Promise<void> {
  if (!issueId) {
    await respond({
      text: "Please provide an issue ID. Usage: `/linear issue <ID>`",
      response_type: "ephemeral",
    });
    return;
  }

  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await respond({
      text: `🔗 Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      response_type: "ephemeral",
    });
    return;
  }

  try {
    const issueResult = await result.client.getIssue(issueId);
    const content = issueResult.content;
    let issue: any = null;

    if (Array.isArray(content) && content.length > 0 && content[0].type === "text") {
      const parsed = JSON.parse(content[0].text);
      issue = parsed.issue || parsed;
    }

    if (!issue) {
      await respond({
        text: `❌ Issue ${issueId} not found`,
        response_type: "ephemeral",
      });
      return;
    }

    const blocks = formatIssueForSlack(issue);
    await respond({
      text: `Issue ${issueId}`,
      blocks,
      response_type: "ephemeral",
    });
  } catch (error) {
    console.error("Error fetching issue:", error);
    await respond({
      text: `❌ Failed to fetch issue: ${error instanceof Error ? error.message : "Unknown error"}`,
      response_type: "ephemeral",
    });
  } finally {
    await result.client.close();
  }
}

async function handleComment({
  respond,
  issueId,
  message,
  slackUserId,
  slackTeamId,
}: {
  respond: CommandArgs["respond"];
  issueId: string | undefined;
  message: string;
  slackUserId: string;
  slackTeamId: string;
}): Promise<void> {
  if (!issueId || !message) {
    await respond({
      text: "Please provide an issue ID and message. Usage: `/linear comment <ID> <message>`",
      response_type: "ephemeral",
    });
    return;
  }

  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await respond({
      text: `🔗 Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      response_type: "ephemeral",
    });
    return;
  }

  try {
    await result.client.addComment({ issueId, body: message });
    await respond({
      text: `✅ Comment added to ${issueId}: "${message}"`,
      response_type: "ephemeral",
    });
  } catch (error) {
    console.error("Error adding comment:", error);
    await respond({
      text: `❌ Failed to add comment: ${error instanceof Error ? error.message : "Unknown error"}`,
      response_type: "ephemeral",
    });
  } finally {
    await result.client.close();
  }
}
