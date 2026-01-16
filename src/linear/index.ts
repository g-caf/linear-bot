import { LinearMcpClient } from "./client.js";

export {
  LinearMcpClient,
  CreateIssueParams,
  UpdateIssueParams,
  SearchIssuesParams,
  AddCommentParams,
} from "./client.js";

export {
  formatIssueForSlack,
  formatSearchResultsForSlack,
  formatIssuePreview,
} from "./formatters.js";

export function createLinearClient(accessToken: string) {
  return new LinearMcpClient(accessToken);
}
