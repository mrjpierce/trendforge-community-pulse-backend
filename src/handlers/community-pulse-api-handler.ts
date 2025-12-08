/**
 * Community Pulse API handler for API Gateway Lambda integration.
 * Handles GET requests to the /community-pulse endpoint.
 */

import {
  APIGatewayProxyEvent,
  APIGatewayProxyResult,
} from "aws-lambda";

import { DynamoDBTrendingTopicsRepository } from "../persistence/dynamodb-trending-topics-repository";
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
  body: unknown
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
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
  try {
    const { httpMethod, path } = event;

    // Only support GET /community-pulse
    if (httpMethod !== "GET" || path !== "/community-pulse") {
      return createErrorResponse(404, `Route not found: ${httpMethod} ${path}`);
    }

    const trendingTopicsService = getService();
    const trendingTopics = await trendingTopicsService.getMostRecentTrendingTopics();
    return createResponse(200, trendingTopics);
  } catch (error) {
    console.error("Error handling request:", error);
    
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
