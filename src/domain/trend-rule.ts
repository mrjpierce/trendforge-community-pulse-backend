/**
 * Domain model and business logic for Trend Rules.
 * Trend rules define how trending topics are calculated.
 */

export interface TrendRuleParameters {
  timeWindowMinutes?: number; // Default: 120 (2 hours)
  minEngagementThreshold?: number; // Minimum engagement score to be considered trending
  weightPostCreated?: number; // Weight for post creation events (default: 1.0)
  weightReplies?: number; // Weight for reply events (default: 1.0)
  weightLikes?: number; // Weight for like events (default: 1.0)
  maxTrends?: number; // Maximum number of trends to return (default: 5)
  momentumWindowMinutes?: number; // Window for calculating momentum (default: 60)
}

export interface TrendRule {
  ruleId: string; // Partition key
  enabled: boolean;
  name: string;
  description?: string;
  parameters: TrendRuleParameters;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface CreateTrendRuleInput {
  name: string;
  description?: string;
  parameters: TrendRuleParameters;
}

export interface UpdateTrendRuleInput {
  name?: string;
  description?: string;
  parameters?: TrendRuleParameters;
  enabled?: boolean;
}

/**
 * Creates a new TrendRule with generated ID and timestamps.
 * @param input - Input data for creating the trend rule
 * @returns A new TrendRule instance
 */
export function createNewTrendRule(input: CreateTrendRuleInput): TrendRule {
  const now = new Date().toISOString();
  const ruleId = generateRuleId();

  return {
    ruleId,
    enabled: true,
    name: input.name,
    description: input.description,
    parameters: {
      timeWindowMinutes: 120,
      minEngagementThreshold: 0,
      weightPostCreated: 1.0,
      weightReplies: 1.0,
      weightLikes: 1.0,
      maxTrends: 5,
      momentumWindowMinutes: 60,
      ...input.parameters,
    },
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Updates an existing TrendRule.
 * @param existing - Existing trend rule
 * @param input - Update input
 * @returns Updated trend rule
 */
export function updateTrendRule(
  existing: TrendRule,
  input: UpdateTrendRuleInput
): TrendRule {
  return {
    ...existing,
    ...(input.name !== undefined && { name: input.name }),
    ...(input.description !== undefined && { description: input.description }),
    ...(input.enabled !== undefined && { enabled: input.enabled }),
    ...(input.parameters && {
      parameters: {
        ...existing.parameters,
        ...input.parameters,
      },
    }),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Generates a unique ID for trend rules.
 * Uses UUID v4 format.
 * @returns A unique string ID
 */
function generateRuleId(): string {
  // Simple UUID v4 generator
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

