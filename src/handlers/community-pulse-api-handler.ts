/**
 * Community Pulse API handler for API Gateway Lambda integration.
 * Handles GET requests to the /community-pulse endpoint.
 */

import {
  APIGatewayProxyEvent,
  APIGatewayProxyResult,
} from "aws-lambda";

import { DynamoDBTrendingTopicsRepository } from "../persistence/dynamodb-trending-topics-repository";
import { getFeatureFlagValue } from "../services/app-config-service";
import { TrendingTopicsService } from "../services/trending-topics-service";

// Initialize service (reused across invocations)
let service: TrendingTopicsService | null = null;

function getService(): TrendingTopicsService {
  if (!service) {
    const tableName = process.env.TRENDING_TOPICS_TABLE_NAME;
    if (!tableName) {
      throw new Error("TRENDING_TOPICS_TABLE_NAME environment variable is not set");
    }
    const repository = new DynamoDBTrendingTopicsRepository(tableName);
    service = new TrendingTopicsService(repository);
  }
  return service;
}

function createResponse(
  statusCode: number,
  body: unknown | null = null
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
    body: body ? JSON.stringify(body) : "",
  };
}

function createErrorResponse(
  statusCode: number,
  message: string,
  error?: unknown
): APIGatewayProxyResult {
  const errorBody: Record<string, unknown> = {
    error: message,
  };
  if (error) {
    errorBody.details = String(error);
  }
  return createResponse(statusCode, errorBody);
}

export async function handler(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  const requestId = event.requestContext.requestId || "unknown";

  try {
    const { httpMethod, path } = event;

    // Only support GET /community-pulse
    if (httpMethod !== "GET" || path !== "/community-pulse") {
      return createErrorResponse(404, `Route not found: ${httpMethod} ${path}`);
    }

    // Feature flag check: Uses AWS AppConfig with environment variable fallback
    const communityPulseEnabled = await getFeatureFlagValue(
      "communityPulseEnabled"
    );

    if (!communityPulseEnabled) {
      // Return 204 No Content with CORS headers when feature is disabled
      console.log(
        JSON.stringify({
          level: "info",
          message: "Community Pulse feature is disabled",
          requestId,
        })
      );
      return {
        statusCode: 204,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
        body: "",
      };
    }

    const trendingTopicsService = getService();
    const trendingTopics = await trendingTopicsService.getMostRecentTrendingTopics();
    return createResponse(200, trendingTopics);
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "Error handling request",
        requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );

    // Handle known service errors
    if (error instanceof Error) {
      if (error.message.includes("not found")) {
        return createErrorResponse(404, error.message);
      }
      if (error.message.includes("TRENDING_TOPICS_TABLE_NAME")) {
        return createErrorResponse(500, "Server configuration error", error);
      }
    }

    return createErrorResponse(500, "Internal server error", error);
  }
}
