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

export function createLinearClient(accessToken: string): LinearMcpClient {
  return new LinearMcpClient(accessToken);
}
