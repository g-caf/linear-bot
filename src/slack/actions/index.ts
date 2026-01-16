import type { App } from "@slack/bolt";

export function registerActions(app: App): void {
  app.action("issue_comment", async ({ ack, body, client }) => {
    await ack();

    if (body.type !== "block_actions" || !body.actions[0]) return;

    const action = body.actions[0];
    const issueId = "value" in action ? action.value : undefined;

    // Placeholder - MCP integration will be added later
    console.log("Comment action triggered for issue:", issueId);

    await client.chat.postEphemeral({
      channel: body.channel?.id || body.user.id,
      user: body.user.id,
      text: `💬 Comment functionality coming soon for issue ${issueId}!`,
    });
  });

  app.action("issue_edit", async ({ ack, body, client }) => {
    await ack();

    if (body.type !== "block_actions" || !body.actions[0]) return;

    const action = body.actions[0];
    const issueId = "value" in action ? action.value : undefined;

    // Placeholder - MCP integration will be added later
    console.log("Edit action triggered for issue:", issueId);

    await client.chat.postEphemeral({
      channel: body.channel?.id || body.user.id,
      user: body.user.id,
      text: `✏️ Edit functionality coming soon for issue ${issueId}!`,
    });
  });

  app.action("issue_status", async ({ ack, body, client }) => {
    await ack();

    if (body.type !== "block_actions" || !body.actions[0]) return;

    const action = body.actions[0];
    const value = "selected_option" in action ? action.selected_option?.value : undefined;

    // Placeholder - MCP integration will be added later
    console.log("Status change triggered:", value);

    await client.chat.postEphemeral({
      channel: body.channel?.id || body.user.id,
      user: body.user.id,
      text: `🔄 Status change functionality coming soon!`,
    });
  });
}
