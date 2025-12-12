/**
 * DynamoDB repository for TrendRules persistence.
 * Uses AWS SDK v3 DynamoDB DocumentClient for type-safe operations.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  DeleteCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

import { TrendRule } from "../domain/trend-rule";

export class DynamoDBTrendRulesRepository {
  private readonly docClient: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(tableName: string) {
    this.tableName = tableName;

    // Use default AWS SDK credential chain (IAM role in Lambda)
    const client = new DynamoDBClient({
      region: process.env.AWS_REGION || "us-east-1",
    });
    this.docClient = DynamoDBDocumentClient.from(client);
  }

  /**
   * Stores a trend rule in DynamoDB.
   * @param trendRule - The trend rule to store
   */
  async putTrendRule(trendRule: TrendRule): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: trendRule,
      })
    );
  }

  /**
   * Retrieves a trend rule by ID from DynamoDB.
   * @param ruleId - The ID of the trend rule to retrieve
   * @returns The trend rule if found, null otherwise
   */
  async getTrendRuleById(ruleId: string): Promise<TrendRule | null> {
    const result = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { ruleId },
      })
    );

    if (!result.Item) {
      return null;
    }

    return result.Item as TrendRule;
  }

  /**
   * Lists all trend rules from DynamoDB.
   * @returns Array of all trend rules
   */
  async listTrendRules(): Promise<TrendRule[]> {
    const result = await this.docClient.send(
      new ScanCommand({
        TableName: this.tableName,
      })
    );

    return (result.Items || []) as TrendRule[];
  }

  /**
   * Gets all enabled trend rules.
   * @returns Array of enabled trend rules
   */
  async getEnabledTrendRules(): Promise<TrendRule[]> {
    const allRules = await this.listTrendRules();
    return allRules.filter((rule) => rule.enabled);
  }

  /**
   * Deletes a trend rule by ID.
   * @param ruleId - The ID of the trend rule to delete
   */
  async deleteTrendRule(ruleId: string): Promise<void> {
    await this.docClient.send(
      new DeleteCommand({
        TableName: this.tableName,
        Key: { ruleId },
      })
    );
  }
}

