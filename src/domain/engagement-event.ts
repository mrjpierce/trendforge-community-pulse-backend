/**
 * Domain model for engagement events.
 * Based on the EventBridge event structure from the platform.
 */

export interface EngagementEvent {
  version: string;
  id: string;
  source: string;
  timeStamp: string;
  data: EngagementEventData;
}

export interface EngagementEventData {
  eventType: EngagementEventType;
  post?: {
    postId: string;
    authorId: string;
    topicId?: string; // Optional topic identifier
  };
  actor: {
    userId: string;
    role: string;
  };
}

export type EngagementEventType =
  | "POST_CREATED"
  | "REPLY_CREATED"
  | "LIKE_CREATED"
  | "POST_VIEWED"
  | "TOPIC_VIEWED";

/**
 * Parses an engagement event from JSON.
 * @param json - JSON string or object
 * @returns Parsed engagement event
 */
export function parseEngagementEvent(json: string | unknown): EngagementEvent {
  const obj = typeof json === "string" ? JSON.parse(json) : json;
  return obj as EngagementEvent;
}

/**
 * Checks if an event type represents a creation event (counts toward engagement).
 */
export function isCreationEvent(eventType: EngagementEventType): boolean {
  return eventType === "POST_CREATED" || eventType === "REPLY_CREATED" || eventType === "LIKE_CREATED";
}

