import * as path from "path";

import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";
import * as firehose from "aws-cdk-lib/aws-kinesisfirehose";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as iam from "aws-cdk-lib/aws-iam";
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

    // DynamoDB Table for Trend Rules
    const trendRulesTable = new dynamodb.Table(this, "TrendRulesTable", {
      tableName: `${normalizedStage}-trend-rules`,
      partitionKey: {
        name: "ruleId",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For development convenience
    });

    // S3 Bucket for User Engagement Data
    const userEngagementBucket = new s3.Bucket(this, "UserEngagementBucket", {
      bucketName: `${normalizedStage}-user-engagement`,
      versioned: false,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For development convenience
      autoDeleteObjects: true, // For development convenience
    });

    // EventBridge Event Bus (using default bus)
    const eventBus = events.EventBus.fromEventBusName(
      this,
      "DefaultEventBus",
      "default"
    );

    // Kinesis Data Firehose Delivery Stream
    const firehoseDeliveryStream = new firehose.DeliveryStream(
      this,
      "UserEngagementFirehose",
      {
        deliveryStreamName: `${normalizedStage}-user-engagement-firehose`,
        destination: new firehose.S3Bucket(userEngagementBucket, {
          dataOutputPrefix: "year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/hour=!{timestamp:HH}/",
          errorOutputPrefix: "errors/",
          bufferingInterval: cdk.Duration.seconds(60),
          bufferingSize: cdk.Size.mebibytes(1),
        }),
      }
    );

    // EventBridge Rule: Route engagement events to Firehose
    const engagementEventRule = new events.Rule(this, "EngagementEventRule", {
      eventBus,
      eventPattern: {
        source: ["trendforge.platform"],
      },
      description: "Routes engagement events to Kinesis Data Firehose",
    });

    // Grant EventBridge permission to put records to Firehose
    firehoseDeliveryStream.grantPutRecords(
      new iam.ServicePrincipal("events.amazonaws.com")
    );

    // Add Firehose as target
    engagementEventRule.addTarget(
      new targets.FirehoseDeliveryStream(firehoseDeliveryStream)
    );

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

    // Admin Lambda function
    const adminHandler = new lambdaNodejs.NodejsFunction(
      this,
      "AdminHandler",
      {
        functionName: `${normalizedStage}-admin-handler`,
        runtime: lambda.Runtime.NODEJS_20_X,
        entry: path.join(
          __dirname,
          "../../src/handlers/admin-handler.ts"
        ),
        handler: "handler",
        bundling: {
          minify: true,
          sourceMap: true,
          target: "es2022",
        },
        environment: {
          ...lambdaEnv,
          TREND_RULES_TABLE_NAME: trendRulesTable.tableName,
          STAGE: normalizedStage,
        },
      }
    );

    // Grant Admin Lambda permissions to Trend Rules DynamoDB
    trendRulesTable.grantReadWriteData(adminHandler);

    // Admin endpoint
    const adminResource = api.root.addResource("admin");
    const trendRulesResource = adminResource.addResource("trend-rules");
    trendRulesResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(adminHandler, { proxy: true })
    );
    trendRulesResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(adminHandler, { proxy: true })
    );

    const trendRuleByIdResource = trendRulesResource.addResource("{ruleId}");
    trendRuleByIdResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(adminHandler, { proxy: true })
    );
    trendRuleByIdResource.addMethod(
      "PUT",
      new apigateway.LambdaIntegration(adminHandler, { proxy: true })
    );
    trendRuleByIdResource.addMethod(
      "DELETE",
      new apigateway.LambdaIntegration(adminHandler, { proxy: true })
    );

    // Trending Aggregation Lambda function
    const trendingAggregationHandler = new lambdaNodejs.NodejsFunction(
      this,
      "TrendingAggregationHandler",
      {
        functionName: `${normalizedStage}-trending-aggregation-handler`,
        runtime: lambda.Runtime.NODEJS_20_X,
        entry: path.join(
          __dirname,
          "../../src/handlers/trending-aggregation-handler.ts"
        ),
        handler: "handler",
        timeout: cdk.Duration.minutes(15), // Allow time for S3 reads and processing
        memorySize: 512, // Increased memory for processing multiple S3 files
        bundling: {
          minify: true,
          sourceMap: true,
          target: "es2022",
        },
        environment: {
          ...lambdaEnv,
          TREND_RULES_TABLE_NAME: trendRulesTable.tableName,
          TRENDING_TOPICS_TABLE_NAME: trendingTopicsTable.tableName,
          USER_ENGAGEMENT_BUCKET_NAME: userEngagementBucket.bucketName,
          STAGE: normalizedStage,
          DEFAULT_AGGREGATION_WINDOW_MINUTES: "120",
        },
      }
    );

    // Grant Trending Aggregation Lambda permissions
    trendRulesTable.grantReadData(trendingAggregationHandler);
    trendingTopicsTable.grantWriteData(trendingAggregationHandler);
    userEngagementBucket.grantRead(trendingAggregationHandler);

    // EventBridge Scheduled Rule: Trigger aggregation every 2 hours
    const aggregationScheduleRule = new events.Rule(
      this,
      "TrendingAggregationSchedule",
      {
        schedule: events.Schedule.rate(cdk.Duration.hours(2)),
        description: "Triggers trending topic aggregation",
      }
    );

    aggregationScheduleRule.addTarget(
      new targets.LambdaFunction(trendingAggregationHandler)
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

    new cdk.CfnOutput(this, "TrendRulesTableName", {
      value: trendRulesTable.tableName,
      description: "DynamoDB table name for trend rules",
      exportName: `${normalizedStage}-trend-rules-table-name`,
    });

    new cdk.CfnOutput(this, "UserEngagementBucketName", {
      value: userEngagementBucket.bucketName,
      description: "S3 bucket name for user engagement data",
      exportName: `${normalizedStage}-user-engagement-bucket-name`,
    });

    new cdk.CfnOutput(this, "FirehoseDeliveryStreamName", {
      value: firehoseDeliveryStream.deliveryStreamName,
      description: "Kinesis Data Firehose delivery stream name",
      exportName: `${normalizedStage}-user-engagement-firehose-name`,
    });
  }
}
