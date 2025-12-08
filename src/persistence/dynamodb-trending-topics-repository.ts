/**
 * DynamoDB repository for TrendingTopics persistence.
 * Uses AWS SDK v3 DynamoDB DocumentClient for type-safe operations.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

import { TrendingTopics } from "../domain/trending-topics";

export class DynamoDBTrendingTopicsRepository {
  private readonly docClient: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(tableName: string) {
    this.tableName = tableName;
    
    const clientConfig = {
      endpoint: process.env.AWS_ENDPOINT_URL,
      region: process.env.AWS_REGION || "us-east-1",
      credentials: process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined,
    };
    
    const client = new DynamoDBClient(clientConfig);
    this.docClient = DynamoDBDocumentClient.from(client);
  }

  /**
   * Stores trending topics in DynamoDB.
   * @param trendingTopics - The trending topics to store
   */
  async putTrendingTopics(trendingTopics: TrendingTopics): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...trendingTopics,
          gsiPk: "LATEST",
        },
      })
    );
  }

  /**
   * Retrieves trending topics by ID from DynamoDB.
   * @param id - The ID of the trending topics to retrieve
   * @returns The trending topics if found, null otherwise
   */
  async getTrendingTopicsById(id: string): Promise<TrendingTopics | null> {
    const result = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { id },
      })
    );

    if (!result.Item) {
      return null;
    }

    return result.Item as TrendingTopics;
  }

  /**
   * Lists all trending topics from DynamoDB.
   * @returns Array of all trending topics
   */
  async listTrendingTopics(): Promise<TrendingTopics[]> {
    const result = await this.docClient.send(
      new ScanCommand({
        TableName: this.tableName,
      })
    );

    return (result.Items || []) as TrendingTopics[];
  }

  /**
   * Gets the most recent trending topics.
   * @returns The most recent trending topics, or null if none exist
   */
  async getMostRecentTrendingTopics(): Promise<TrendingTopics | null> {
    const result = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: "GeneratedAtIndex",
        KeyConditionExpression: "gsiPk = :pk",
        ExpressionAttributeValues: {
          ":pk": "LATEST",
        },
        // Query in descending order (most recent first)
        ScanIndexForward: false,
        // Only fetch the first (most recent) item
        Limit: 1,
      })
    );

    if (!result.Items || result.Items.length === 0) {
      return null;
    }

    // Remove the GSI key before returning
    const item = result.Items[0] as TrendingTopics & { gsiPk?: string };
    const { gsiPk, ...trendingTopics } = item;
    return trendingTopics as TrendingTopics;
  }
}
