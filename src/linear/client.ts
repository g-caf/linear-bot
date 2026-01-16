import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

export interface CreateIssueParams {
  teamId: string;
  title: string;
  description?: string;
  priority?: number;
  assigneeId?: string;
  projectId?: string;
  stateId?: string;
  [key: string]: unknown;
}

export interface UpdateIssueParams {
  id: string;
  title?: string;
  description?: string;
  priority?: number;
  state?: string;
  assignee?: string;
  delegate?: string;
  labels?: string[];
  project?: string;
  cycle?: string;
  milestone?: string;
  parentId?: string;
  dueDate?: string;
  estimate?: number;
  links?: string[];
  blocks?: string[];
  blockedBy?: string[];
  relatedTo?: string[];
  duplicateOf?: string;
  [key: string]: unknown;
}

export interface SearchIssuesParams {
  query: string;
  teamId?: string;
  assigneeId?: string;
  limit?: number;
  [key: string]: unknown;
}

export interface AddCommentParams {
  issueId: string;
  body: string;
  [key: string]: unknown;
}

export class LinearMcpClient {
  private client: Client | null = null;

  constructor(private accessToken: string) {}

  private async getClient(): Promise<Client> {
    if (this.client) return this.client;

    const transport = new SSEClientTransport(
      new URL("https://mcp.linear.app/sse"),
      {
        requestInit: {
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
          },
        },
      }
    );

    this.client = new Client({ name: "linear-slack-bot", version: "1.0.0" }, {});
    await this.client.connect(transport);
    return this.client;
  }

  async createIssue(params: CreateIssueParams): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "create_issue",
      arguments: params,
    });
    return result;
  }

  async updateIssue(params: UpdateIssueParams): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "update_issue",
      arguments: params,
    });
    return result;
  }

  async searchIssues(params: SearchIssuesParams): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "search_issues",
      arguments: params,
    });
    return result;
  }

  async getIssue(issueId: string): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "get_issue",
      arguments: { issueId },
    });
    return result;
  }

  async addComment(params: AddCommentParams): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "create_comment",
      arguments: params,
    });
    return result;
  }

  async getTeams(): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "get_teams",
      arguments: {},
    });
    return result;
  }

  async getViewer(): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "get_viewer",
      arguments: {},
    });
    return result;
  }

  async getMyIssues(limit: number = 10): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "list_issues",
      arguments: {
        assignee: "me",
        limit,
        includeArchived: false,
      },
    });
    return result;
  }

  async listStatuses(team?: string): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "list_issue_statuses",
      arguments: team ? { team } : {},
    });
    return result;
  }

  async listUsers(team?: string): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "list_users",
      arguments: team ? { team } : {},
    });
    return result;
  }

  async listLabels(team?: string): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "list_issue_labels",
      arguments: team ? { team } : {},
    });
    return result;
  }

  async listProjects(): Promise<any> {
    const client = await this.getClient();
    const result = await client.callTool({
      name: "list_projects",
      arguments: { limit: 50 },
    });
    return result;
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
  }
}
