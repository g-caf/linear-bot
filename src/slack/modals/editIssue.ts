import type { AllMiddlewareArgs, SlackViewMiddlewareArgs } from "@slack/bolt";
import type { WebClient } from "@slack/web-api";

export const EDIT_ISSUE_CALLBACK_ID = "edit_issue_modal";

interface IssueData {
  id: string;
  title: string;
  teamId: string;
  teamName: string;
  projectId?: string;
  projectName?: string;
  assigneeId?: string;
  assigneeName?: string;
  priority: number;
  description?: string;
}

export async function openEditIssueModal({
  client,
  triggerId,
  issueData,
}: {
  client: WebClient;
  triggerId: string;
  issueData: IssueData;
}): Promise<void> {
  await client.views.open({
    trigger_id: triggerId,
    view: {
      type: "modal",
      callback_id: EDIT_ISSUE_CALLBACK_ID,
      private_metadata: JSON.stringify({ issueId: issueData.id }),
      title: {
        type: "plain_text",
        text: "Edit Linear Issue",
      },
      submit: {
        type: "plain_text",
        text: "Save",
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
            initial_value: issueData.title,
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
            initial_option: {
              text: { type: "plain_text", text: issueData.teamName },
              value: issueData.teamId,
            },
            placeholder: {
              type: "plain_text",
              text: "Select a team",
            },
            options: [
              {
                text: { type: "plain_text", text: issueData.teamName },
                value: issueData.teamId,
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
            ...(issueData.projectId && issueData.projectName
              ? {
                  initial_option: {
                    text: { type: "plain_text", text: issueData.projectName },
                    value: issueData.projectId,
                  },
                }
              : {}),
            placeholder: {
              type: "plain_text",
              text: "Select a project (optional)",
            },
            options: issueData.projectId
              ? [
                  {
                    text: { type: "plain_text", text: issueData.projectName || "Current project" },
                    value: issueData.projectId,
                  },
                ]
              : [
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
            ...(issueData.assigneeId && issueData.assigneeName
              ? {
                  initial_option: {
                    text: { type: "plain_text", text: issueData.assigneeName },
                    value: issueData.assigneeId,
                  },
                }
              : {}),
            placeholder: {
              type: "plain_text",
              text: "Select an assignee (optional)",
            },
            options: issueData.assigneeId
              ? [
                  {
                    text: { type: "plain_text", text: issueData.assigneeName || "Current assignee" },
                    value: issueData.assigneeId,
                  },
                ]
              : [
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
            initial_option: getPriorityOption(issueData.priority),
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
            ...(issueData.description ? { initial_value: issueData.description } : {}),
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

function getPriorityOption(priority: number): { text: { type: "plain_text"; text: string }; value: string } {
  const priorityMap: Record<number, string> = {
    0: "No priority",
    1: "Urgent",
    2: "High",
    3: "Medium",
    4: "Low",
  };
  return {
    text: { type: "plain_text", text: priorityMap[priority] || "No priority" },
    value: String(priority),
  };
}

type ViewSubmissionArgs = SlackViewMiddlewareArgs & AllMiddlewareArgs;

export async function handleEditIssueSubmission({
  ack,
  view,
  client,
  body,
}: ViewSubmissionArgs): Promise<void> {
  await ack();

  const metadata = JSON.parse(view.private_metadata || "{}");
  const issueId = metadata.issueId;

  const values = view.state.values;
  const title = values.title_block.title_input.value;
  const teamId = values.team_block.team_select.selected_option?.value;
  const projectId = values.project_block.project_select?.selected_option?.value;
  const assigneeId = values.assignee_block.assignee_select?.selected_option?.value;
  const priority = values.priority_block.priority_select?.selected_option?.value;
  const description = values.description_block.description_input?.value;

  // Placeholder - MCP integration will be added later
  console.log("Updating issue:", {
    issueId,
    title,
    teamId,
    projectId,
    assigneeId,
    priority,
    description,
  });

  await client.chat.postMessage({
    channel: body.user.id,
    text: `✅ Issue update coming soon! Updated: "${title}"`,
  });
}
