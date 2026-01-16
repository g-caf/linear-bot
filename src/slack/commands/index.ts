import type { App } from "@slack/bolt";
import { handleLinearCommand } from "./linear.js";

export function registerCommands(app: App): void {
  app.command("/linear", handleLinearCommand);
}
