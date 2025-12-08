import * as path from "path";

import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import { Construct } from "constructs";

import { loadStageConfig } from "./config-loader";

export interface BackendStackProps extends cdk.StackProps {
  stage: string;
}

export class BackendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    const { stage } = props;
    
    // Normalize stage name to lowercase with hyphens
    const normalizedStage = stage.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    
    // Load stage-specific configuration
    const stageConfig = loadStageConfig(stage);

    // DynamoDB Table for Trending Topics
    const trendingTopicsTable = new dynamodb.Table(this, "TrendingTopicsTable", {
      tableName: `${normalizedStage}-trending-topics`,
      partitionKey: {
        name: "id",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For development convenience
    });

    // Global Secondary Index for querying by most recent generatedAt
    trendingTopicsTable.addGlobalSecondaryIndex({
      indexName: "GeneratedAtIndex",
      partitionKey: {
        name: "gsiPk",
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: "generatedAt",
        type: dynamodb.AttributeType.STRING,
      },
    });


    // Get environment variables from stage-specific config
    const lambdaEnv = stageConfig.environment || {};

    // Lambda function for Community Pulse API
    const communityPulseApiHandler = new lambdaNodejs.NodejsFunction(
      this,
      "CommunityPulseApiHandler",
      {
        functionName: `${normalizedStage}-community-pulse-api-handler`,
        runtime: lambda.Runtime.NODEJS_20_X,
        entry: path.join(
          __dirname,
          "../../src/handlers/community-pulse-api-handler.ts"
        ),
        handler: "handler",
        bundling: {
          minify: true,
          sourceMap: true,
          target: "es2022",
        },
        environment: {
          ...lambdaEnv,
          TRENDING_TOPICS_TABLE_NAME: trendingTopicsTable.tableName,
          MAX_TRENDS: "5",
          COMMUNITY_PULSE_ENABLED: "true",
        },
      }
    );

    // Grant Lambda permissions to DynamoDB (read-only)
    trendingTopicsTable.grantReadData(communityPulseApiHandler);

    // API Gateway REST API
    const api = new apigateway.RestApi(this, "BackendApi", {
      restApiName: `${normalizedStage}-backend-api`,
      description: `Backend API for ${stage} stage`,
      deployOptions: {
        stageName: stage,
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: true,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: ["Content-Type", "X-Amz-Date", "Authorization", "X-Api-Key"],
      },
    });

    // Community Pulse endpoint
    const communityPulseResource = api.root.addResource("community-pulse");
    communityPulseResource.addMethod(
      "ANY",
      new apigateway.LambdaIntegration(communityPulseApiHandler, {
        proxy: true,
      })
    );

    // Outputs
    new cdk.CfnOutput(this, "ApiUrl", {
      value: api.url,
      description: "API Gateway base URL",
      exportName: `${normalizedStage}-backend-api-url`,
    });

    new cdk.CfnOutput(this, "TrendingTopicsTableName", {
      value: trendingTopicsTable.tableName,
      description: "DynamoDB table name for trending topics",
      exportName: `${normalizedStage}-trending-topics-table-name`,
    });
  }
}
