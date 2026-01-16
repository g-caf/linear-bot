import type { UpdateIssueParams } from "../../linear/client.js";

export interface ParsedUpdateIntent {
  issueId: string;
  updates: Partial<Omit<UpdateIssueParams, "id">>;
  rawText: string;
  confidence: "high" | "medium" | "low";
}

export interface ParsedIntent {
  action: "update" | "my_issues" | "search" | "issue" | "create" | "help" | "connect" | "unknown";
  update?: ParsedUpdateIntent;
  query?: string;
  issueId?: string;
}

// Priority mappings - very forgiving
const PRIORITY_PATTERNS: Record<string, number> = {
  // Urgent (1)
  "urgent": 1, "asap": 1, "critical": 1, "emergency": 1, "p0": 1, "p1": 1,
  "highest": 1, "blocker": 1, "blocking": 1, "immediately": 1, "now": 1,
  // High (2)
  "high": 2, "important": 2, "p2": 2, "hi": 2, "soon": 2,
  // Medium (3)
  "medium": 3, "normal": 3, "default": 3, "p3": 3, "med": 3, "moderate": 3,
  // Low (4)
  "low": 4, "minor": 4, "p4": 4, "backlog": 4, "whenever": 4, "someday": 4,
  // No priority (0)
  "none": 0, "no priority": 0, "clear priority": 0,
};

// Status mappings - very forgiving
const STATUS_PATTERNS: Record<string, string[]> = {
  // Maps normalized name to variations users might say
  "backlog": ["backlog", "icebox", "later", "someday", "not started"],
  "todo": ["todo", "to do", "to-do", "unstarted", "not started", "open", "new", "ready"],
  "in progress": ["in progress", "inprogress", "in-progress", "started", "working", "active", "doing", "wip", "work in progress"],
  "in review": ["in review", "review", "reviewing", "pr", "pull request", "code review", "waiting for review"],
  "done": ["done", "complete", "completed", "finished", "closed", "resolved", "fixed", "shipped", "deployed", "merged"],
  "canceled": ["canceled", "cancelled", "cancel", "wontfix", "won't fix", "wont fix", "duplicate", "invalid", "obsolete"],
};

// Common action verbs for updates
const UPDATE_VERBS = [
  "set", "change", "update", "make", "mark", "move", "assign", "reassign",
  "give", "transfer", "put", "add", "remove", "clear", "unset",
  "close", "complete", "finish", "done", "resolve", "fix", "ship",
  "start", "begin", "open", "reopen",
  "block", "unblock", "link", "relate",
  "label", "tag", "prioritize", "deprioritize",
  "schedule", "due", "estimate",
];

// Extract issue ID from text (e.g., ENG-123, PROJ-456)
function extractIssueId(text: string): string | null {
  const match = text.match(/\b([A-Z]{2,10}-\d+)\b/i);
  return match ? match[1].toUpperCase() : null;
}

// Extract Slack user mention
function extractSlackUser(text: string): string | null {
  const match = text.match(/<@([A-Z0-9]+)>/i);
  return match ? match[1] : null;
}

// Fuzzy match a word against patterns
function fuzzyMatch(input: string, patterns: string[]): string | null {
  const normalized = input.toLowerCase().trim();

  // Exact match first
  if (patterns.includes(normalized)) {
    return normalized;
  }

  // Starts with match
  for (const pattern of patterns) {
    if (pattern.startsWith(normalized) || normalized.startsWith(pattern)) {
      return pattern;
    }
  }

  // Contains match
  for (const pattern of patterns) {
    if (pattern.includes(normalized) || normalized.includes(pattern)) {
      return pattern;
    }
  }

  return null;
}

// Find priority from text
function extractPriority(text: string): number | null {
  const normalized = text.toLowerCase();

  for (const [pattern, priority] of Object.entries(PRIORITY_PATTERNS)) {
    // Match as whole word
    const regex = new RegExp(`\\b${pattern}\\b`, "i");
    if (regex.test(normalized)) {
      return priority;
    }
  }

  return null;
}

// Find status from text
function extractStatus(text: string): string | null {
  const normalized = text.toLowerCase();

  for (const [status, patterns] of Object.entries(STATUS_PATTERNS)) {
    for (const pattern of patterns) {
      const regex = new RegExp(`\\b${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, "i");
      if (regex.test(normalized)) {
        return status;
      }
    }
  }

  return null;
}

// Extract date from text
function extractDate(text: string): string | null {
  const normalized = text.toLowerCase();

  // Relative dates
  const today = new Date();

  if (/\b(today)\b/.test(normalized)) {
    return today.toISOString().split("T")[0];
  }

  if (/\b(tomorrow)\b/.test(normalized)) {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  }

  // "next week", "in a week"
  if (/\b(next week|in a week|in one week)\b/.test(normalized)) {
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    return nextWeek.toISOString().split("T")[0];
  }

  // "in X days"
  const daysMatch = normalized.match(/\bin\s+(\d+)\s+days?\b/);
  if (daysMatch) {
    const days = parseInt(daysMatch[1], 10);
    const future = new Date(today);
    future.setDate(future.getDate() + days);
    return future.toISOString().split("T")[0];
  }

  // Specific date formats: "Jan 15", "January 15", "1/15", "2024-01-15"
  const datePatterns = [
    /\b(\d{4}-\d{2}-\d{2})\b/,
    /\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/,
  ];

  for (const pattern of datePatterns) {
    const match = normalized.match(pattern);
    if (match) {
      try {
        const parsed = new Date(match[1]);
        if (!isNaN(parsed.getTime())) {
          return parsed.toISOString().split("T")[0];
        }
      } catch {
        // Invalid date, continue
      }
    }
  }

  return null;
}

// Extract estimate from text
function extractEstimate(text: string): number | null {
  const normalized = text.toLowerCase();

  // "X points", "X pts"
  const pointsMatch = normalized.match(/\b(\d+)\s*(?:points?|pts?)\b/);
  if (pointsMatch) {
    return parseInt(pointsMatch[1], 10);
  }

  // "estimate X", "estimated X"
  const estimateMatch = normalized.match(/\bestimate[d]?\s*(?:of\s*)?(\d+)\b/);
  if (estimateMatch) {
    return parseInt(estimateMatch[1], 10);
  }

  return null;
}

// Extract labels from text
function extractLabels(text: string): string[] | null {
  const normalized = text.toLowerCase();

  // "label: bug", "labels: bug, feature"
  const labelMatch = normalized.match(/\blabels?[:\s]+([^,]+(?:,\s*[^,]+)*)/);
  if (labelMatch) {
    return labelMatch[1].split(",").map(l => l.trim()).filter(Boolean);
  }

  // "tag as bug", "tag with feature"
  const tagMatch = normalized.match(/\btag(?:ged)?\s+(?:as|with)\s+(\w+)/);
  if (tagMatch) {
    return [tagMatch[1]];
  }

  return null;
}

// Extract project from text
function extractProject(text: string): string | null {
  const normalized = text.toLowerCase();

  // "add to project X", "move to project X", "project: X"
  const projectPatterns = [
    /\b(?:add|move|put)\s+(?:to|in|into)\s+(?:project\s+)?["']?([^"'\n,]+?)["']?\s*(?:project)?$/i,
    /\bproject[:\s]+["']?([^"'\n,]+?)["']?\s*$/i,
    /\b(?:add|move|put)\s+(?:to|in|into)\s+["']([^"']+)["']/i,
  ];

  for (const pattern of projectPatterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }

  return null;
}

// Extract cycle/sprint from text
function extractCycle(text: string): string | null {
  const normalized = text.toLowerCase();

  // "add to sprint X", "move to cycle X", "sprint: X"
  const cyclePatterns = [
    /\b(?:add|move|put)\s+(?:to|in|into)\s+(?:sprint|cycle)\s+["']?([^"'\n,]+?)["']?\s*$/i,
    /\b(?:sprint|cycle)[:\s]+["']?([^"'\n,]+?)["']?\s*$/i,
  ];

  for (const pattern of cyclePatterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }

  return null;
}

// Check if text looks like an update intent
function isUpdateIntent(text: string): boolean {
  const normalized = text.toLowerCase();
  const hasIssueId = extractIssueId(text) !== null;

  if (!hasIssueId) return false;

  // Check for update verbs
  for (const verb of UPDATE_VERBS) {
    if (new RegExp(`\\b${verb}\\b`, "i").test(normalized)) {
      return true;
    }
  }

  // Check for status words
  if (extractStatus(text)) return true;

  // Check for priority words with context
  if (extractPriority(text) !== null && /\b(priority|urgent|set|make)\b/i.test(normalized)) {
    return true;
  }

  // Check for assignment patterns
  if (/\b(assign|give|to)\b.*<@/i.test(text)) return true;

  // Check for "ENG-123 is done" pattern
  if (/[A-Z]+-\d+\s+(is|are|should be|needs to be)\s+/i.test(text)) return true;

  // Check for project patterns
  if (/\b(project|add to|move to|put in)\b/i.test(normalized)) return true;

  // Check for cycle/sprint patterns
  if (/\b(sprint|cycle)\b/i.test(normalized)) return true;

  return false;
}

// Parse update intent from text
function parseUpdateIntent(text: string): ParsedUpdateIntent | null {
  const issueId = extractIssueId(text);
  if (!issueId) return null;

  const updates: Partial<Omit<UpdateIssueParams, "id">> = {};
  let confidence: "high" | "medium" | "low" = "low";
  const normalized = text.toLowerCase();

  // Extract status
  const status = extractStatus(text);
  if (status) {
    updates.state = status;
    confidence = "high";
  }

  // Extract priority
  const priority = extractPriority(text);
  if (priority !== null) {
    updates.priority = priority;
    confidence = confidence === "high" ? "high" : "medium";
  }

  // Extract assignee (Slack user)
  const slackUser = extractSlackUser(text);
  if (slackUser && /\b(assign|give|transfer|to|for)\b/i.test(normalized)) {
    updates.assignee = slackUser;
    confidence = "high";
  }

  // Check for "assign to me" / "take" / "I'll take"
  if (/\b(assign(?:ed)?\s+to\s+me|i'?ll?\s+take|taking|mine)\b/i.test(normalized)) {
    updates.assignee = "me";
    confidence = "high";
  }

  // Check for unassign
  if (/\b(unassign|remove\s+assign|clear\s+assign|no\s+one)\b/i.test(normalized)) {
    updates.assignee = "";
    confidence = "high";
  }

  // Extract due date
  const dueDate = extractDate(text);
  if (dueDate && /\b(due|deadline|by|until|before)\b/i.test(normalized)) {
    updates.dueDate = dueDate;
    confidence = confidence === "low" ? "medium" : confidence;
  }

  // Extract estimate
  const estimate = extractEstimate(text);
  if (estimate !== null) {
    updates.estimate = estimate;
    confidence = confidence === "low" ? "medium" : confidence;
  }

  // Extract labels
  const labels = extractLabels(text);
  if (labels) {
    updates.labels = labels;
    confidence = confidence === "low" ? "medium" : confidence;
  }

  // Extract project
  const project = extractProject(text);
  if (project) {
    updates.project = project;
    confidence = "high";
  }

  // Extract cycle/sprint
  const cycle = extractCycle(text);
  if (cycle) {
    updates.cycle = cycle;
    confidence = "high";
  }

  // If we found any updates, return the intent
  if (Object.keys(updates).length > 0) {
    return {
      issueId,
      updates,
      rawText: text,
      confidence,
    };
  }

  return null;
}

// Main parser function
export function parseIntent(text: string): ParsedIntent {
  // Remove the bot mention from the text
  const cleanText = text.replace(/<@[A-Z0-9]+>/gi, "").trim();
  const normalized = cleanText.toLowerCase();

  // Check for update intent first (most complex)
  if (isUpdateIntent(cleanText)) {
    const updateIntent = parseUpdateIntent(cleanText);
    if (updateIntent && Object.keys(updateIntent.updates).length > 0) {
      return { action: "update", update: updateIntent };
    }
  }

  // My issues patterns
  if (
    normalized.match(/\b(my|mine)\b.*\b(issues?|tickets?|tasks?|work|todos?)\b/) ||
    normalized.match(/\b(issues?|tickets?|tasks?)\b.*\b(assigned|for me|mine)\b/) ||
    normalized.match(/^(show|list|get|what'?s?|whats)\b.*\b(my|mine)\b/) ||
    normalized.match(/^(what'?s?\s+)?on\s+my\s+(plate|list|queue)/) ||
    normalized.match(/^my\s+(issues?|tickets?|tasks?|work)$/) ||
    normalized === "my issues" ||
    normalized === "my tickets" ||
    normalized === "my tasks"
  ) {
    return { action: "my_issues" };
  }

  // Issue lookup patterns (e.g., "show me ENG-123", "what's ENG-456", just "ENG-123")
  const issueId = extractIssueId(cleanText);
  if (issueId && !isUpdateIntent(cleanText)) {
    // Just an issue ID or simple lookup
    return { action: "issue", issueId };
  }

  // Search patterns
  if (
    normalized.match(/^(search|find|look\s*(?:ing)?\s*for|looking\s*for)\b/) ||
    normalized.match(/\b(issues?|tickets?)\b.*(about|related\s*to|for|with|containing|matching)\b/)
  ) {
    const searchQuery = cleanText
      .replace(/^(search|find|look\s*(?:ing)?\s*for|looking\s*for)\s*(?:for|issues?|tickets?)?\s*/i, "")
      .replace(/\b(issues?|tickets?)\b.*(about|related\s*to|for|with)\s*/i, "")
      .trim();
    return { action: "search", query: searchQuery || undefined };
  }

  // Create patterns
  if (normalized.match(/^(create|new|add|make|open)\b.*\b(issue|ticket|task|bug|feature)\b/)) {
    return { action: "create" };
  }

  // Connect patterns
  if (normalized.match(/\b(connect|link|auth|login|setup|configure)\b.*\b(linear|account)?\b/)) {
    return { action: "connect" };
  }

  // Help patterns
  if (
    normalized.match(/\b(help|what\s+can\s+you\s+do|commands?|how\s+do|usage|guide)\b/) ||
    normalized === "?" ||
    normalized === "help"
  ) {
    return { action: "help" };
  }

  // Default: treat as search if there's meaningful text
  if (cleanText.length > 2) {
    return { action: "search", query: cleanText };
  }

  return { action: "unknown" };
}

// Export helpers for use in handlers
export { extractIssueId, extractSlackUser, STATUS_PATTERNS, PRIORITY_PATTERNS };
