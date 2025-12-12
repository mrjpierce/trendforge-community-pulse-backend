/**
 * Service for aggregating engagement events and calculating trending topics.
 */

import { EngagementEvent } from "../domain/engagement-event";
import { TrendRule } from "../domain/trend-rule";
import {
  Topic,
  TimeWindow,
} from "../domain/trending-topics";

export interface AggregatedEngagement {
  topicId: string;
  postCreated: number;
  replies: number;
  likes: number;
  totalScore: number;
}

export class TrendAggregationService {
  /**
   * Aggregates engagement events by topic and calculates trending scores.
   * @param events - Engagement events to aggregate
   * @param rule - Trend rule with parameters for calculation
   * @returns Aggregated engagement data by topic
   */
  aggregateEngagement(
    events: EngagementEvent[],
    rule: TrendRule
  ): Map<string, AggregatedEngagement> {
    const aggregation = new Map<string, AggregatedEngagement>();

    for (const event of events) {
      // Extract topic ID from event (may need to derive from postId or other fields)
      const topicId = this.extractTopicId(event);
      if (!topicId) {
        continue;
      }

      // Initialize aggregation for topic if not exists
      if (!aggregation.has(topicId)) {
        aggregation.set(topicId, {
          topicId,
          postCreated: 0,
          replies: 0,
          likes: 0,
          totalScore: 0,
        });
      }

      const agg = aggregation.get(topicId)!;

      // Count events by type
      if (event.data.eventType === "POST_CREATED") {
        agg.postCreated += 1;
      } else if (event.data.eventType === "REPLY_CREATED") {
        agg.replies += 1;
      } else if (event.data.eventType === "LIKE_CREATED") {
        agg.likes += 1;
      }

      // Calculate weighted score
      const weights = rule.parameters;
      agg.totalScore =
        agg.postCreated * (weights.weightPostCreated || 1.0) +
        agg.replies * (weights.weightReplies || 1.0) +
        agg.likes * (weights.weightLikes || 1.0);
    }

    return aggregation;
  }

  /**
   * Calculates trending topics from aggregated engagement data.
   * @param aggregation - Aggregated engagement data by topic
   * @param rule - Trend rule with parameters
   * @param previousAggregation - Optional previous aggregation for momentum calculation
   * @returns Array of trending topics sorted by score
   */
  calculateTrendingTopics(
    aggregation: Map<string, AggregatedEngagement>,
    rule: TrendRule,
    previousAggregation?: Map<string, AggregatedEngagement>
  ): Topic[] {
    const minThreshold = rule.parameters.minEngagementThreshold || 0;
    const maxTrends = rule.parameters.maxTrends || 5;

    console.log(
      JSON.stringify({
        level: "info",
        message: "Calculating trending topics",
        minThreshold,
        maxTrends,
        aggregationSize: aggregation.size,
      })
    );

    // Convert to array and filter by threshold
    const topics: Topic[] = [];
    const filteredOut: Array<{ topicId: string; score: number; threshold: number }> = [];
    
    for (const [topicId, agg] of aggregation.entries()) {
      console.log(
        JSON.stringify({
          level: "debug",
          message: "Evaluating topic",
          topicId,
          score: agg.totalScore,
          threshold: minThreshold,
          signals: {
            postCreated: agg.postCreated,
            replies: agg.replies,
            likes: agg.likes,
          },
        })
      );

      if (agg.totalScore < minThreshold) {
        filteredOut.push({ topicId, score: agg.totalScore, threshold: minThreshold });
        continue;
      }

      // Calculate momentum
      const momentum = this.calculateMomentum(
        agg,
        previousAggregation?.get(topicId)
      );

      // For MVP, we'll use placeholder values for label and excerpt
      // These should be fetched from the platform in future iterations
      topics.push({
        rank: 0, // Will be set after sorting
        topicId,
        label: `Topic ${topicId}`, // Placeholder
        excerpt: `Engaging discussion about ${topicId}`, // Placeholder
        score: agg.totalScore,
        signals: {
          postCreated: agg.postCreated,
          replies: agg.replies,
          likes: agg.likes,
        },
        momentum,
      });
    }

    // Sort by score (descending) and assign ranks
    topics.sort((a, b) => b.score - a.score);
    topics.forEach((topic, index) => {
      topic.rank = index + 1;
    });

    console.log(
      JSON.stringify({
        level: "info",
        message: "Topic filtering results",
        topicsBeforeFilter: aggregation.size,
        topicsAfterThreshold: topics.length,
        filteredOutCount: filteredOut.length,
        filteredOut: filteredOut,
        finalTopics: topics.map((t) => ({
          topicId: t.topicId,
          score: t.score,
          rank: t.rank,
        })),
      })
    );

    // Return top N trends
    return topics.slice(0, maxTrends);
  }

  /**
   * Extracts topic ID from an engagement event.
   * For MVP, we'll derive it from postId or use a placeholder.
   * In production, this should come from the platform's topic mapping.
   */
  private extractTopicId(event: EngagementEvent): string | null {
    // If topicId is directly in the event, use it
    if (event.data.post?.topicId) {
      return event.data.post.topicId;
    }

    // For MVP, derive topic from postId (simplified approach)
    // In production, this should query the platform's topic mapping
    if (event.data.post?.postId) {
      // Extract a topic identifier from postId
      // This is a placeholder - should be replaced with actual topic mapping
      return `topic-${event.data.post.postId.split("-")[0]}`;
    }

    return null;
  }

  /**
   * Calculates momentum based on current vs previous engagement.
   */
  private calculateMomentum(
    current: AggregatedEngagement,
    previous?: AggregatedEngagement
  ): "rising" | "steady" | "falling" {
    if (!previous) {
      return "steady";
    }

    const scoreDelta = current.totalScore - previous.totalScore;
    const percentChange = previous.totalScore > 0
      ? (scoreDelta / previous.totalScore) * 100
      : 0;

    if (percentChange > 10) {
      return "rising";
    } else if (percentChange < -10) {
      return "falling";
    } else {
      return "steady";
    }
  }

  /**
   * Creates a time window for aggregation based on rule parameters.
   */
  createTimeWindow(rule: TrendRule): TimeWindow {
    const windowMinutes = rule.parameters.timeWindowMinutes || 120;
    const end = new Date();
    const start = new Date(end.getTime() - windowMinutes * 60 * 1000);

    return {
      start: start.toISOString(),
      end: end.toISOString(),
    };
  }
}

