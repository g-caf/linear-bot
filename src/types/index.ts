export interface LinearIssue {
  id: string;
  identifier: string;
  title: string;
  description?: string;
  priority: number;
  state: {
    id: string;
    name: string;
    color: string;
  };
  assignee?: {
    id: string;
    name: string;
    email: string;
  };
  team: {
    id: string;
    name: string;
    key: string;
  };
  project?: {
    id: string;
    name: string;
  };
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinearTeam {
  id: string;
  name: string;
  key: string;
}

export interface LinearUser {
  id: string;
  name: string;
  email: string;
}

export interface LinearProject {
  id: string;
  name: string;
  state: string;
}

export interface SlackUserContext {
  slackUserId: string;
  slackTeamId: string;
  linearAccountId?: string;
  linearToken?: string;
}

export interface OAuthState {
  slackUserId: string;
  slackTeamId: string;
  returnTo?: string;
  exp: number;
}
