/**
 * Trending Aggregation Lambda handler.
 * Triggered by EventBridge scheduled rule to calculate trending topics.
 * Reads engagement events from S3 and writes results to DynamoDB.
 */

import { EventBridgeEvent } from "aws-lambda";

import { DynamoDBTrendRulesRepository } from "../persistence/dynamodb-trend-rules-repository";
import { DynamoDBTrendingTopicsRepository } from "../persistence/dynamodb-trending-topics-repository";
import { S3EngagementReader } from "../services/s3-engagement-reader";
import { TrendAggregationService } from "../services/trend-aggregation-service";
import { TrendingTopicsService } from "../services/trending-topics-service";

// Initialize services (reused across invocations)
let aggregationService: TrendAggregationService | null = null;
let rulesRepository: DynamoDBTrendRulesRepository | null = null;
let trendingTopicsService: TrendingTopicsService | null = null;
let s3Reader: S3EngagementReader | null = null;

function getServices() {
  if (!aggregationService) {
    aggregationService = new TrendAggregationService();
  }

  if (!rulesRepository) {
    const rulesTableName = process.env.TREND_RULES_TABLE_NAME;
    if (!rulesTableName) {
      throw new Error("TREND_RULES_TABLE_NAME environment variable is not set");
    }
    rulesRepository = new DynamoDBTrendRulesRepository(rulesTableName);
  }

  if (!trendingTopicsService) {
    const topicsTableName = process.env.TRENDING_TOPICS_TABLE_NAME;
    if (!topicsTableName) {
      throw new Error("TRENDING_TOPICS_TABLE_NAME environment variable is not set");
    }
    const topicsRepository = new DynamoDBTrendingTopicsRepository(topicsTableName);
    trendingTopicsService = new TrendingTopicsService(topicsRepository);
  }

  if (!s3Reader) {
    const bucketName = process.env.USER_ENGAGEMENT_BUCKET_NAME;
    if (!bucketName) {
      throw new Error("USER_ENGAGEMENT_BUCKET_NAME environment variable is not set");
    }
    s3Reader = new S3EngagementReader(bucketName);
  }

  return {
    aggregationService,
    rulesRepository,
    trendingTopicsService,
    s3Reader,
  };
}

export async function handler(
  event: EventBridgeEvent<"Scheduled Event", unknown>
): Promise<void> {
  const requestId = event.id || "unknown";

  try {
    console.log(
      JSON.stringify({
        level: "info",
        message: "Starting trending aggregation",
        requestId,
        time: event.time,
      })
    );

    const {
      aggregationService,
      rulesRepository,
      trendingTopicsService,
      s3Reader,
    } = getServices();

    // Get enabled trend rules
    const rules = await rulesRepository.getEnabledTrendRules();
    if (rules.length === 0) {
      console.log(
        JSON.stringify({
          level: "info",
          message: "No enabled trend rules found, skipping aggregation",
          requestId,
        })
      );
      return;
    }

    // Use the first enabled rule (can be extended to support multiple rules)
    const rule = rules[0];
    console.log(
      JSON.stringify({
        level: "info",
        message: "Using trend rule",
        requestId,
        ruleId: rule.ruleId,
      })
    );

    // Create time window based on rule parameters
    const timeWindow = aggregationService.createTimeWindow(rule);
    const windowDates = {
      start: new Date(timeWindow.start),
      end: new Date(timeWindow.end),
    };

    console.log(
      JSON.stringify({
        level: "info",
        message: "Reading engagement events from S3",
        requestId,
        window: timeWindow,
      })
    );

    // Read engagement events from S3
    const events = await s3Reader.readEngagementEvents(windowDates);

    console.log(
      JSON.stringify({
        level: "info",
        message: "Read engagement events",
        requestId,
        eventCount: events.length,
      })
    );

    if (events.length === 0) {
      console.log(
        JSON.stringify({
          level: "info",
          message: "No engagement events found in time window, skipping aggregation",
          requestId,
        })
      );
      return;
    }

    // Aggregate engagement by topic
    const aggregation = aggregationService.aggregateEngagement(events, rule);

    console.log(
      JSON.stringify({
        level: "info",
        message: "Aggregated engagement",
        requestId,
        topicCount: aggregation.size,
      })
    );

    // Calculate trending topics
    const topics = aggregationService.calculateTrendingTopics(aggregation, rule);

    console.log(
      JSON.stringify({
        level: "info",
        message: "Calculated trending topics",
        requestId,
        topicCount: topics.length,
      })
    );

    if (topics.length === 0) {
      console.log(
        JSON.stringify({
          level: "info",
          message: "No trending topics found, skipping write",
          requestId,
        })
      );
      return;
    }

    // Create and store trending topics
    const trendingTopics = await trendingTopicsService.createTrendingTopics({
      window: timeWindow,
      topics,
    });

    console.log(
      JSON.stringify({
        level: "info",
        message: "Successfully created trending topics",
        requestId,
        trendingTopicsId: trendingTopics.id,
      })
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "Error in trending aggregation",
        requestId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
    );
    throw error;
  }
}

