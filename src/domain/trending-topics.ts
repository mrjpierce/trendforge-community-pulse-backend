/**
 * Domain model and business logic for TrendingTopics.
 * This layer contains pure functions and domain types.
 */

export interface TopicSignal {
  postCreated: number;
  replies: number;
  likes: number;
}

export interface Topic {
  rank: number;
  topicId: string;
  label: string;
  excerpt: string;
  score: number;
  signals: TopicSignal;
  momentum: "rising" | "steady" | "falling";
}

export interface TimeWindow {
  start: string; // ISO timestamp
  end: string; // ISO timestamp
}

export interface TrendingTopics {
  id: string;
  generatedAt: string; // ISO timestamp
  window: TimeWindow;
  topics: Topic[];
}

export interface CreateTrendingTopicsInput {
  window: TimeWindow;
  topics: Topic[];
}

/**
 * Creates a new TrendingTopics with generated ID and timestamp.
 * @param input - Input data for creating the trending topics
 * @returns A new TrendingTopics instance
 */
export function createNewTrendingTopics(
  input: CreateTrendingTopicsInput
): TrendingTopics {
  const now = new Date().toISOString();
  const id = generateId();

  return {
    id,
    generatedAt: now,
    window: input.window,
    topics: input.topics,
  };
}

/**
 * Generates a unique ID for trending topics.
 * Uses UUID v4 format.
 * @returns A unique string ID
 */
function generateId(): string {
  // Simple UUID v4 generator
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
