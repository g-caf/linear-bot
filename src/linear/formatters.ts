interface LinearIssue {
  id: string;
  identifier: string;
  title: string;
  description?: string;
  priority?: number;
  state?: { name: string; color?: string };
  assignee?: { name: string; email?: string };
  team?: { name: string; key: string };
  url?: string;
  createdAt?: string;
  updatedAt?: string;
}

const PRIORITY_LABELS: Record<number, string> = {
  0: "No priority",
  1: "Urgent",
  2: "High",
  3: "Medium",
  4: "Low",
};

const PRIORITY_EMOJI: Record<number, string> = {
  0: "⚪",
  1: "🔴",
  2: "🟠",
  3: "🟡",
  4: "🟢",
};

export function formatIssueForSlack(issue: LinearIssue): any[] {
  const priorityLabel = PRIORITY_LABELS[issue.priority ?? 0] ?? "Unknown";
  const priorityEmoji = PRIORITY_EMOJI[issue.priority ?? 0] ?? "⚪";

  const blocks: any[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*<${issue.url}|${issue.identifier}: ${issue.title}>*`,
      },
    },
    {
      type: "section",
      fields: [
        {
          type: "mrkdwn",
          text: `*Status:*\n${issue.state?.name ?? "Unknown"}`,
        },
        {
          type: "mrkdwn",
          text: `*Priority:*\n${priorityEmoji} ${priorityLabel}`,
        },
        {
          type: "mrkdwn",
          text: `*Assignee:*\n${issue.assignee?.name ?? "Unassigned"}`,
        },
        {
          type: "mrkdwn",
          text: `*Team:*\n${issue.team?.name ?? "Unknown"}`,
        },
      ],
    },
  ];

  if (issue.description) {
    const truncatedDescription =
      issue.description.length > 300
        ? issue.description.substring(0, 297) + "..."
        : issue.description;

    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Description:*\n${truncatedDescription}`,
      },
    });
  }

  blocks.push({
    type: "context",
    elements: [
      {
        type: "mrkdwn",
        text: `Created: ${issue.createdAt ? new Date(issue.createdAt).toLocaleDateString() : "Unknown"} | Updated: ${issue.updatedAt ? new Date(issue.updatedAt).toLocaleDateString() : "Unknown"}`,
      },
    ],
  });

  return blocks;
}

export function formatSearchResultsForSlack(issues: LinearIssue[]): any[] {
  if (issues.length === 0) {
    return [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "No issues found matching your search.",
        },
      },
    ];
  }

  const blocks: any[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Found ${issues.length} issue${issues.length === 1 ? "" : "s"}:*`,
      },
    },
    { type: "divider" },
  ];

  for (const issue of issues) {
    const priorityEmoji = PRIORITY_EMOJI[issue.priority ?? 0] ?? "⚪";
    const status = issue.state?.name ?? "Unknown";
    const assignee = issue.assignee?.name ?? "Unassigned";

    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `${priorityEmoji} *<${issue.url}|${issue.identifier}>* ${issue.title}\n_${status}_ · ${assignee}`,
      },
    });
  }

  return blocks;
}

export function formatIssuePreview(issue: LinearIssue): string {
  const priorityEmoji = PRIORITY_EMOJI[issue.priority ?? 0] ?? "⚪";
  const status = issue.state?.name ?? "Unknown";
  const assignee = issue.assignee?.name ?? "Unassigned";

  return `${priorityEmoji} ${issue.identifier}: ${issue.title} [${status}] (${assignee})`;
}
