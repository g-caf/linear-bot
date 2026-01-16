import type { App, AppMentionEvent, SayFn } from "@slack/bolt";
import { LinearMcpClient } from "../../linear/client.js";
import { getLinearToken, generateAuthUrl } from "../../auth/linear.js";
import { getWorkspaceByTeamId } from "../../auth/slack.js";
import { formatIssueForSlack, formatSearchResultsForSlack } from "../../linear/formatters.js";
import { parseIntent, ParsedUpdateIntent, STATUS_PATTERNS } from "./parser.js";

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

const HELP_MESSAGE = `
*Hey! I'm your Linear assistant.* Just @ me naturally:

*View your issues:*
• "show me my issues" / "what's on my plate" / "my tickets"

*Look up an issue:*
• "ENG-123" / "show me ENG-123"

*Update issues:*
• "close ENG-123" / "mark ENG-123 done" / "ENG-123 is done"
• "assign ENG-123 to @person" / "I'll take ENG-123"
• "set ENG-123 priority high" / "ENG-123 is urgent"
• "start ENG-123" / "working on ENG-123"
• "ENG-123 due tomorrow"
• "add ENG-123 to project X" / "move ENG-123 to project X"
• "add ENG-123 to sprint Y" / "ENG-123 cycle Y"

*Search:*
• "search login bug" / "find auth issues"

*Other:*
• "connect" / "help"
`.trim();

export function registerMentions(app: App): void {
  app.event("app_mention", async ({ event, say }) => {
    const slackUserId = event.user;
    const slackTeamId = event.team ?? "";
    const text = event.text;

    if (!slackUserId) {
      return;
    }

    const intent = parseIntent(text);

    try {
      switch (intent.action) {
        case "help":
          await say({ text: HELP_MESSAGE, thread_ts: event.ts });
          break;

        case "connect":
          const authUrl = generateAuthUrl(slackUserId!, slackTeamId);
          await say({
            text: `Connect your Linear account to get started:\n<${authUrl}|Click here to authorize Linear>`,
            thread_ts: event.ts,
          });
          break;

        case "my_issues":
          await handleMyIssues(event, say, slackUserId, slackTeamId!);
          break;

        case "issue":
          if (intent.issueId) {
            await handleIssue(event, say, slackUserId, slackTeamId!, intent.issueId);
          }
          break;

        case "search":
          if (intent.query) {
            await handleSearch(event, say, slackUserId, slackTeamId!, intent.query);
          } else {
            await say({
              text: "What would you like to search for? Just tell me what you're looking for.",
              thread_ts: event.ts,
            });
          }
          break;

        case "update":
          if (intent.update) {
            await handleUpdate(event, say, slackUserId, slackTeamId!, intent.update);
          }
          break;

        case "create":
          await say({
            text: "To create an issue, use `/linear create` which will open a form for you. (Natural language issue creation coming soon!)",
            thread_ts: event.ts,
          });
          break;

        case "unknown":
        default:
          await say({
            text: `I'm not sure what you need. Here's what I can do:\n\n${HELP_MESSAGE}`,
            thread_ts: event.ts,
          });
          break;
      }
    } catch (error) {
      console.error("Error handling mention:", error);
      await say({
        text: `Something went wrong: ${error instanceof Error ? error.message : "Unknown error"}`,
        thread_ts: event.ts,
      });
    }
  });
}

async function handleMyIssues(
  event: AppMentionEvent,
  say: SayFn,
  slackUserId: string,
  slackTeamId: string
): Promise<void> {
  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await say({
      text: `Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      thread_ts: event.ts,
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
      await say({
        text: "You have no open issues assigned to you! Nice work!",
        thread_ts: event.ts,
      });
      return;
    }

    const blocks = formatSearchResultsForSlack(issues);
    await say({
      text: `Your open issues (${issues.length})`,
      blocks: [
        {
          type: "section",
          text: { type: "mrkdwn", text: `*Your Open Issues* (${issues.length})` },
        },
        { type: "divider" },
        ...blocks.slice(1),
      ],
      thread_ts: event.ts,
    });
  } catch (error) {
    console.error("Error fetching my issues:", error);
    await say({
      text: `Failed to fetch your issues: ${error instanceof Error ? error.message : "Unknown error"}`,
      thread_ts: event.ts,
    });
  } finally {
    await result.client.close();
  }
}

async function handleIssue(
  event: AppMentionEvent,
  say: SayFn,
  slackUserId: string,
  slackTeamId: string,
  issueId: string
): Promise<void> {
  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await say({
      text: `Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      thread_ts: event.ts,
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
      await say({ text: `Issue ${issueId} not found`, thread_ts: event.ts });
      return;
    }

    const blocks = formatIssueForSlack(issue);
    await say({ text: `Issue ${issueId}`, blocks, thread_ts: event.ts });
  } catch (error) {
    console.error("Error fetching issue:", error);
    await say({
      text: `Failed to fetch issue: ${error instanceof Error ? error.message : "Unknown error"}`,
      thread_ts: event.ts,
    });
  } finally {
    await result.client.close();
  }
}

async function handleSearch(
  event: AppMentionEvent,
  say: SayFn,
  slackUserId: string,
  slackTeamId: string,
  query: string
): Promise<void> {
  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await say({
      text: `Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      thread_ts: event.ts,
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

    if (issues.length === 0) {
      await say({ text: `No issues found for "${query}"`, thread_ts: event.ts });
      return;
    }

    const blocks = formatSearchResultsForSlack(issues);
    await say({
      text: `Search results for "${query}"`,
      blocks,
      thread_ts: event.ts,
    });
  } catch (error) {
    console.error("Error searching issues:", error);
    await say({
      text: `Failed to search issues: ${error instanceof Error ? error.message : "Unknown error"}`,
      thread_ts: event.ts,
    });
  } finally {
    await result.client.close();
  }
}

async function handleUpdate(
  event: AppMentionEvent,
  say: SayFn,
  slackUserId: string,
  slackTeamId: string,
  updateIntent: ParsedUpdateIntent
): Promise<void> {
  const result = await getLinearClientForUser(slackUserId, slackTeamId);
  if ("authUrl" in result) {
    await say({
      text: `Please connect your Linear account first:\n<${result.authUrl}|Click here to authorize Linear>`,
      thread_ts: event.ts,
    });
    return;
  }

  try {
    const { issueId, updates } = updateIntent;

    // Handle "assign to me" - need to resolve to actual user
    if (updates.assignee === "me") {
      updates.assignee = "me"; // Linear MCP accepts "me" directly
    }

    // If assignee is a Slack user ID, we need to look them up
    // For now, we'll try to use their display name or pass through
    if (updates.assignee && typeof updates.assignee === 'string' && /^U[A-Z0-9]+$/.test(updates.assignee)) {
      // It's a Slack user ID - Linear MCP should handle lookup by name
      // We'll leave it for now and can enhance later with Slack->Linear user mapping
    }

    // Build a human-readable summary of changes
    const changesSummary = buildChangesSummary(updates);

    // Confirm what we're about to do for medium/low confidence
    if (updateIntent.confidence !== "high") {
      await say({
        text: `I'll update *${issueId}*: ${changesSummary}\n\n_Updating..._`,
        thread_ts: event.ts,
      });
    }

    // Perform the update
    const updateResult = await result.client.updateIssue({
      id: issueId,
      ...updates,
    });

    // Check for errors in result
    const content = updateResult.content;
    if (Array.isArray(content) && content.length > 0 && content[0].type === "text") {
      const responseText = content[0].text;
      if (responseText.toLowerCase().includes("error")) {
        await say({
          text: `Failed to update ${issueId}: ${responseText}`,
          thread_ts: event.ts,
        });
        return;
      }
    }

    // Success message
    await say({
      text: `Updated *${issueId}*: ${changesSummary}`,
      thread_ts: event.ts,
    });
  } catch (error) {
    console.error("Error updating issue:", error);
    await say({
      text: `Failed to update issue: ${error instanceof Error ? error.message : "Unknown error"}`,
      thread_ts: event.ts,
    });
  } finally {
    await result.client.close();
  }
}

function buildChangesSummary(updates: Record<string, any>): string {
  const parts: string[] = [];

  if (updates.state) {
    parts.push(`status → *${updates.state}*`);
  }

  if (updates.priority !== undefined) {
    const priorityNames = ["No priority", "Urgent", "High", "Medium", "Low"];
    parts.push(`priority → *${priorityNames[updates.priority] || updates.priority}*`);
  }

  const assignee = updates.assignee;
  if (assignee && typeof assignee === 'string') {
    if (assignee === "me") {
      parts.push("assigned to *you*");
    } else if (assignee === "") {
      parts.push("*unassigned*");
    } else if (/^U[A-Z0-9]+$/.test(assignee)) {
      parts.push(`assigned to <@${assignee}>`);
    } else {
      parts.push(`assigned to *${assignee}*`);
    }
  }

  if (updates.dueDate) {
    parts.push(`due date → *${updates.dueDate}*`);
  }

  if (updates.estimate !== undefined) {
    parts.push(`estimate → *${updates.estimate} points*`);
  }

  if (updates.labels && updates.labels.length > 0) {
    parts.push(`labels → *${updates.labels.join(", ")}*`);
  }

  if (updates.project) {
    parts.push(`project → *${updates.project}*`);
  }

  if (updates.cycle) {
    parts.push(`cycle → *${updates.cycle}*`);
  }

  return parts.length > 0 ? parts.join(", ") : "no changes detected";
}
