/**
 * Admin Lambda handler for managing trend rules.
 * Provides CRUD operations for trend rules via API Gateway.
 */

import {
  APIGatewayProxyEvent,
  APIGatewayProxyResult,
} from "aws-lambda";

import {
  CreateTrendRuleInput,
  UpdateTrendRuleInput,
  createNewTrendRule,
  updateTrendRule,
} from "../domain/trend-rule";
import { DynamoDBTrendRulesRepository } from "../persistence/dynamodb-trend-rules-repository";

// Initialize repository (reused across invocations)
let repository: DynamoDBTrendRulesRepository | null = null;

function getRepository(): DynamoDBTrendRulesRepository {
  if (!repository) {
    const tableName = process.env.TREND_RULES_TABLE_NAME;
    if (!tableName) {
      throw new Error("TREND_RULES_TABLE_NAME environment variable is not set");
    }
    repository = new DynamoDBTrendRulesRepository(tableName);
  }
  return repository;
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
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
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
    const repo = getRepository();

    // Handle OPTIONS for CORS
    if (httpMethod === "OPTIONS") {
      return createResponse(200);
    }

    // Route: GET /admin/trend-rules - List all rules
    if (httpMethod === "GET" && path === "/admin/trend-rules") {
      const rules = await repo.listTrendRules();
      return createResponse(200, rules);
    }

    // Route: GET /admin/trend-rules/{ruleId} - Get specific rule
    if (httpMethod === "GET" && path.startsWith("/admin/trend-rules/")) {
      const ruleId = path.split("/").pop();
      if (!ruleId) {
        return createErrorResponse(400, "Missing ruleId in path");
      }
      const rule = await repo.getTrendRuleById(ruleId);
      if (!rule) {
        return createErrorResponse(404, `Trend rule with id ${ruleId} not found`);
      }
      return createResponse(200, rule);
    }

    // Route: POST /admin/trend-rules - Create new rule
    if (httpMethod === "POST" && path === "/admin/trend-rules") {
      if (!event.body) {
        return createErrorResponse(400, "Request body is required");
      }
      const input = JSON.parse(event.body) as CreateTrendRuleInput;
      const rule = createNewTrendRule(input);
      await repo.putTrendRule(rule);
      return createResponse(201, rule);
    }

    // Route: PUT /admin/trend-rules/{ruleId} - Update rule
    if (httpMethod === "PUT" && path.startsWith("/admin/trend-rules/")) {
      const ruleId = path.split("/").pop();
      if (!ruleId) {
        return createErrorResponse(400, "Missing ruleId in path");
      }
      if (!event.body) {
        return createErrorResponse(400, "Request body is required");
      }
      const existing = await repo.getTrendRuleById(ruleId);
      if (!existing) {
        return createErrorResponse(404, `Trend rule with id ${ruleId} not found`);
      }
      const input = JSON.parse(event.body) as UpdateTrendRuleInput;
      const updated = updateTrendRule(existing, input);
      await repo.putTrendRule(updated);
      return createResponse(200, updated);
    }

    // Route: DELETE /admin/trend-rules/{ruleId} - Delete rule
    if (httpMethod === "DELETE" && path.startsWith("/admin/trend-rules/")) {
      const ruleId = path.split("/").pop();
      if (!ruleId) {
        return createErrorResponse(400, "Missing ruleId in path");
      }
      const existing = await repo.getTrendRuleById(ruleId);
      if (!existing) {
        return createErrorResponse(404, `Trend rule with id ${ruleId} not found`);
      }
      await repo.deleteTrendRule(ruleId);
      return createResponse(204);
    }

    return createErrorResponse(404, `Route not found: ${httpMethod} ${path}`);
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
      if (error.message.includes("TREND_RULES_TABLE_NAME")) {
        return createErrorResponse(500, "Server configuration error", error);
      }
    }

    return createErrorResponse(500, "Internal server error", error);
  }
}

