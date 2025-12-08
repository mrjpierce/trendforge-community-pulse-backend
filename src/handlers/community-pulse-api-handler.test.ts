/**
 * Unit tests for Community Pulse API handler
 */

import { APIGatewayProxyEvent } from "aws-lambda";

// Mock dependencies before importing handler
jest.mock("../services/app-config-service");
jest.mock("../services/trending-topics-service");
jest.mock("../persistence/dynamodb-trending-topics-repository");

import { getFeatureFlagValue } from "../services/app-config-service";
import { TrendingTopicsService } from "../services/trending-topics-service";

const mockGetFeatureFlagValue = getFeatureFlagValue as jest.MockedFunction<
  typeof getFeatureFlagValue
>;
const mockTrendingTopicsService = TrendingTopicsService as jest.MockedClass<
  typeof TrendingTopicsService
>;

describe("community-pulse-api-handler", () => {
  const mockEvent: APIGatewayProxyEvent = {
    httpMethod: "GET",
    path: "/community-pulse",
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    headers: {},
    multiValueHeaders: {},
    body: null,
    isBase64Encoded: false,
    stageVariables: null,
    requestContext: {
      requestId: "test-request-id",
      accountId: "123456789012",
      apiId: "test-api-id",
      protocol: "HTTP/1.1",
      httpMethod: "GET",
      path: "/community-pulse",
      stage: "dev",
      requestTime: "01/Jan/2025:00:00:00 +0000",
      requestTimeEpoch: 1704067200000,
      authorizer: {},
      identity: {
        accessKey: null,
        accountId: null,
        apiKey: null,
        apiKeyId: null,
        caller: null,
        clientCert: null,
        cognitoAuthenticationProvider: null,
        cognitoAuthenticationType: null,
        cognitoIdentityId: null,
        cognitoIdentityPoolId: null,
        principalOrgId: null,
        sourceIp: "127.0.0.1",
        user: null,
        userAgent: "test-agent",
        userArn: null,
      },
      resourceId: "test-resource-id",
      resourcePath: "/community-pulse",
    },
    resource: "/community-pulse",
  };

  const mockTrendingTopics = {
    id: "944178da-780b-4ca5-848f-0b628afe2023",
    generatedAt: "2025-01-18T20:00:00.000Z",
    window: {
      start: "2025-01-18T18:00:00.000Z",
      end: "2025-01-18T20:00:00.000Z",
    },
    topics: [
      {
        rank: 1,
        topicId: "topic-ai-agents",
        label: "AI Agents",
        excerpt: "Discussion around autonomous AI agents and task planning frameworks.",
        score: 42.7,
        signals: {
          postCreated: 14,
          replies: 37,
          likes: 91,
        },
        momentum: "rising" as const,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Set required environment variable
    process.env.TRENDING_TOPICS_TABLE_NAME = "test-table";
  });

  afterEach(() => {
    delete process.env.TRENDING_TOPICS_TABLE_NAME;
  });

  describe("when communityPulseEnabled is true", () => {
    it("should return 200 with trending topics data", async () => {
      // Arrange
      mockGetFeatureFlagValue.mockResolvedValue(true);

      const mockGetMostRecentTrendingTopics = jest
        .fn()
        .mockResolvedValue(mockTrendingTopics);

      const mockServiceInstance = {
        getMostRecentTrendingTopics: mockGetMostRecentTrendingTopics,
      } as unknown as TrendingTopicsService;

      mockTrendingTopicsService.mockImplementation(() => mockServiceInstance);

      // Import handler after mocks are set up
      const { handler } = await import("./community-pulse-api-handler");

      // Act
      const result = await handler(mockEvent);

      // Assert
      expect(result.statusCode).toBe(200);
      expect(result.headers).toBeDefined();
      expect(result.headers!["Content-Type"]).toBe("application/json");
      expect(result.headers!["Access-Control-Allow-Origin"]).toBe("*");
      expect(JSON.parse(result.body || "{}")).toEqual(mockTrendingTopics);
      expect(mockGetFeatureFlagValue).toHaveBeenCalledWith(
        "communityPulseEnabled"
      );
      expect(mockGetMostRecentTrendingTopics).toHaveBeenCalled();
    });
  });

  describe("when communityPulseEnabled is false", () => {
    it("should return 204 No Content with CORS headers", async () => {
      // Arrange
      mockGetFeatureFlagValue.mockResolvedValue(false);
      const consoleLogSpy = jest.spyOn(console, "log").mockImplementation();

      // Import handler after mocks are set up
      const { handler } = await import("./community-pulse-api-handler");

      // Act
      const result = await handler(mockEvent);

      // Assert
      expect(result.statusCode).toBe(204);
      expect(result.headers).toBeDefined();
      expect(result.headers!["Content-Type"]).toBe("application/json");
      expect(result.headers!["Access-Control-Allow-Origin"]).toBe("*");
      expect(result.headers!["Access-Control-Allow-Methods"]).toBe("GET, OPTIONS");
      expect(result.body).toBe("");
      expect(mockGetFeatureFlagValue).toHaveBeenCalledWith(
        "communityPulseEnabled"
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('"message":"Community Pulse feature is disabled"')
      );

      consoleLogSpy.mockRestore();
    });
  });
});

