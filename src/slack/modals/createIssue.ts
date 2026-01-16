import type { AllMiddlewareArgs, SlackViewMiddlewareArgs } from "@slack/bolt";
import type { WebClient } from "@slack/web-api";
import { LinearMcpClient } from "../../linear/client.js";
import { getLinearToken } from "../../auth/linear.js";
import { getWorkspaceByTeamId } from "../../auth/slack.js";

export const CREATE_ISSUE_CALLBACK_ID = "create_issue_modal";

export async function openCreateIssueModal({
  client,
  triggerId,
}: {
  client: WebClient;
  triggerId: string;
}): Promise<void> {
  await client.views.open({
    trigger_id: triggerId,
    view: {
      type: "modal",
      callback_id: CREATE_ISSUE_CALLBACK_ID,
      title: {
        type: "plain_text",
        text: "Create Linear Issue",
      },
      submit: {
        type: "plain_text",
        text: "Create",
      },
      close: {
        type: "plain_text",
        text: "Cancel",
      },
      blocks: [
        {
          type: "input",
          block_id: "title_block",
          label: {
            type: "plain_text",
            text: "Title",
          },
          element: {
            type: "plain_text_input",
            action_id: "title_input",
            placeholder: {
              type: "plain_text",
              text: "Enter issue title",
            },
          },
        },
        {
          type: "input",
          block_id: "team_block",
          label: {
            type: "plain_text",
            text: "Team",
          },
          element: {
            type: "static_select",
            action_id: "team_select",
            placeholder: {
              type: "plain_text",
              text: "Select a team",
            },
            options: [
              {
                text: { type: "plain_text", text: "Loading teams..." },
                value: "placeholder",
              },
            ],
          },
        },
        {
          type: "input",
          block_id: "project_block",
          optional: true,
          label: {
            type: "plain_text",
            text: "Project",
          },
          element: {
            type: "static_select",
            action_id: "project_select",
            placeholder: {
              type: "plain_text",
              text: "Select a project (optional)",
            },
            options: [
              {
                text: { type: "plain_text", text: "Loading projects..." },
                value: "placeholder",
              },
            ],
          },
        },
        {
          type: "input",
          block_id: "assignee_block",
          optional: true,
          label: {
            type: "plain_text",
            text: "Assignee",
          },
          element: {
            type: "static_select",
            action_id: "assignee_select",
            placeholder: {
              type: "plain_text",
              text: "Select an assignee (optional)",
            },
            options: [
              {
                text: { type: "plain_text", text: "Loading users..." },
                value: "placeholder",
              },
            ],
          },
        },
        {
          type: "input",
          block_id: "priority_block",
          optional: true,
          label: {
            type: "plain_text",
            text: "Priority",
          },
          element: {
            type: "static_select",
            action_id: "priority_select",
            placeholder: {
              type: "plain_text",
              text: "Select priority",
            },
            options: [
              { text: { type: "plain_text", text: "No priority" }, value: "0" },
              { text: { type: "plain_text", text: "Urgent" }, value: "1" },
              { text: { type: "plain_text", text: "High" }, value: "2" },
              { text: { type: "plain_text", text: "Medium" }, value: "3" },
              { text: { type: "plain_text", text: "Low" }, value: "4" },
            ],
          },
        },
        {
          type: "input",
          block_id: "description_block",
          optional: true,
          label: {
            type: "plain_text",
            text: "Description",
          },
          element: {
            type: "plain_text_input",
            action_id: "description_input",
            multiline: true,
            placeholder: {
              type: "plain_text",
              text: "Enter issue description (optional)",
            },
          },
        },
      ],
    },
  });
}

type ViewSubmissionArgs = SlackViewMiddlewareArgs & AllMiddlewareArgs;

export async function handleCreateIssueSubmission({
  ack,
  view,
  client,
  body,
}: ViewSubmissionArgs): Promise<void> {
  await ack();

  const slackUserId = body.user.id;
  const slackTeamId = body.team?.id;

  if (!slackTeamId) {
    await client.chat.postMessage({
      channel: slackUserId,
      text: "❌ Unable to determine workspace. Please try again.",
    });
    return;
  }

  const workspace = await getWorkspaceByTeamId(slackTeamId);
  if (!workspace) {
    await client.chat.postMessage({
      channel: slackUserId,
      text: "❌ Workspace not found. Please reinstall the app.",
    });
    return;
  }

  const token = await getLinearToken(slackUserId, workspace.id);
  if (!token) {
    await client.chat.postMessage({
      channel: slackUserId,
      text: "❌ Your Linear account is not connected. Use `/linear connect` first.",
    });
    return;
  }

  const values = view.state.values;
  const title = values.title_block.title_input.value;
  const teamId = values.team_block.team_select.selected_option?.value;
  const projectId = values.project_block.project_select?.selected_option?.value;
  const assigneeId = values.assignee_block.assignee_select?.selected_option?.value;
  const priority = values.priority_block.priority_select?.selected_option?.value;
  const description = values.description_block.description_input?.value;

  if (!title || !teamId || teamId === "placeholder") {
    await client.chat.postMessage({
      channel: slackUserId,
      text: "❌ Title and team are required to create an issue.",
    });
    return;
  }

  const linearClient = new LinearMcpClient(token);

  try {
    const result = await linearClient.createIssue({
      teamId,
      title,
      description: description ?? undefined,
      priority: priority ? parseInt(priority, 10) : undefined,
      assigneeId: assigneeId && assigneeId !== "placeholder" ? assigneeId : undefined,
      projectId: projectId && projectId !== "placeholder" ? projectId : undefined,
    });

    const content = result.content;
    let issue: any = null;

    if (Array.isArray(content) && content.length > 0 && content[0].type === "text") {
      const parsed = JSON.parse(content[0].text);
      issue = parsed.issue || parsed;
    }

    if (issue?.url && issue?.identifier) {
      await client.chat.postMessage({
        channel: slackUserId,
        text: `✅ Issue created: <${issue.url}|${issue.identifier}: ${title}>`,
      });
    } else {
      await client.chat.postMessage({
        channel: slackUserId,
        text: `✅ Issue "${title}" created successfully!`,
      });
    }
  } catch (error) {
    console.error("Error creating issue:", error);
    await client.chat.postMessage({
      channel: slackUserId,
      text: `❌ Failed to create issue: ${error instanceof Error ? error.message : "Unknown error"}`,
    });
  } finally {
    await linearClient.close();
  }
}
