# Manual Testing Plan - Community Pulse Infrastructure

This document provides a simplified end-to-end testing plan for the Community Pulse infrastructure deployed to AWS in a dev environment.

## Setup

### 1. AWS CLI Configuration
- AWS CLI installed and configured with appropriate credentials
- Access to the dev AWS account
- Permissions to read/write DynamoDB, S3, invoke Lambda, put events to EventBridge

### 2. Export Environment Variables

```bash
# Copy and paste this entire block to set all environment variables at once
export API_URL=$(aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text) && \
export TREND_RULES_TABLE=$(aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs[?OutputKey=='TrendRulesTableName'].OutputValue" --output text) && \
export TRENDING_TOPICS_TABLE=$(aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs[?OutputKey=='TrendingTopicsTableName'].OutputValue" --output text) && \
export USER_ENGAGEMENT_BUCKET=$(aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs[?OutputKey=='UserEngagementBucketName'].OutputValue" --output text) && \
export FIREHOSE_STREAM=$(aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs[?OutputKey=='FirehoseDeliveryStreamName'].OutputValue" --output text) && \
echo "✓ Environment variables exported:" && \
echo "  API_URL=$API_URL" && \
echo "  TREND_RULES_TABLE=$TREND_RULES_TABLE" && \
echo "  TRENDING_TOPICS_TABLE=$TRENDING_TOPICS_TABLE" && \
echo "  USER_ENGAGEMENT_BUCKET=$USER_ENGAGEMENT_BUCKET" && \
echo "  FIREHOSE_STREAM=$FIREHOSE_STREAM"
```

## End-to-End Test

This test verifies the complete flow from engagement events to trending topics API, ensuring that trend rules are configured to not filter out all mock engagement data.

### Step 1: Create a Trend Rule with Appropriate Threshold

**Important**: Set `minEngagementThreshold` to `0` to ensure mock engagement data is not filtered out.

```bash
# Create a trend rule that won't filter out low-engagement test data
RESPONSE=$(curl -s -X POST "${API_URL}admin/trend-rules" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Trending Rule",
    "description": "Rule for testing with mock engagement data",
    "parameters": {
      "timeWindowMinutes": 120,
      "minEngagementThreshold": 0,
      "weightPostCreated": 1.0,
      "weightReplies": 1.0,
      "weightLikes": 1.0,
      "maxTrends": 5,
      "momentumWindowMinutes": 60
    }
  }')

# Extract ruleId from response
RULE_ID=$(echo $RESPONSE | grep -o '"ruleId":"[^"]*"' | cut -d'"' -f4)
echo "Created trend rule: $RULE_ID"
echo "Full response: $RESPONSE"
```

**Expected Result**: 
- Status code: `201 Created`
- Response contains `ruleId`
- Rule has `enabled: true`
- `minEngagementThreshold` is `0`

### Step 2: Send Mock Engagement Events

Send multiple engagement events for different topics to generate trending data:

```bash
# Send events for different topics and event types
echo "Sending 15 engagement events across 3 topics..."

for i in {1..15}; do
  # Distribute events across 3 topics (topic-1, topic-2, topic-3)
  TOPIC_NUM=$((i % 3 + 1))
  
  # Mix event types: mostly POST_CREATED, some REPLY_CREATED and LIKE_CREATED
  if [ $((i % 5)) -eq 0 ]; then
    EVENT_TYPE="REPLY_CREATED"
  elif [ $((i % 7)) -eq 0 ]; then
    EVENT_TYPE="LIKE_CREATED"
  else
    EVENT_TYPE="POST_CREATED"
  fi
  
  aws events put-events \
    --entries "[{
      \"Source\": \"trendforge.platform\",
      \"DetailType\": \"Engagement Event\",
      \"Detail\": \"{\\\"version\\\":\\\"1.0\\\",\\\"id\\\":\\\"evt-test-$i\\\",\\\"source\\\":\\\"trendforge.platform\\\",\\\"timeStamp\\\":\\\"$(date -u +%Y-%m-%dT%H:%M:%S.000Z)\\\",\\\"data\\\":{\\\"eventType\\\":\\\"$EVENT_TYPE\\\",\\\"post\\\":{\\\"postId\\\":\\\"post-$i\\\",\\\"authorId\\\":\\\"user-$i\\\",\\\"topicId\\\":\\\"topic-$TOPIC_NUM\\\"},\\\"actor\\\":{\\\"userId\\\":\\\"user-$i\\\",\\\"role\\\":\\\"member\\\"}}}\"
    }]"
  
  sleep 0.5
done

echo "✓ Sent 15 engagement events"
```

**Expected Result**: 
- All events return `200 OK` with `EventId` in response
- Events are distributed across topics and event types

### Step 3: Wait for Firehose to Flush to S3

```bash
echo "Waiting 90 seconds for Firehose to flush events to S3..."
sleep 90

# Verify events are in S3
OBJECT_COUNT=$(aws s3 ls s3://$USER_ENGAGEMENT_BUCKET --recursive 2>/dev/null | wc -l)
echo "Found $OBJECT_COUNT object(s) in S3"

if [ "$OBJECT_COUNT" -eq 0 ]; then
  echo "⚠️  No objects found. Wait a bit longer or check Firehose status."
  exit 1
fi

# Show recent objects
aws s3 ls s3://$USER_ENGAGEMENT_BUCKET --recursive --human-readable | tail -5
```

**Expected Result**: 
- Objects appear in S3 after waiting
- Objects are in time-based prefix structure: `year=YYYY/month=MM/day=DD/hour=HH/`

### Step 4: Trigger Trending Aggregation

```bash
# Create test event payload for Lambda
cat > /tmp/test-event.json <<EOF
{
  "version": "0",
  "id": "test-event-id",
  "detail-type": "Scheduled Event",
  "source": "aws.events",
  "account": "$(aws sts get-caller-identity --query Account --output text)",
  "time": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "region": "$(aws configure get region)",
  "resources": ["arn:aws:events:$(aws configure get region):$(aws sts get-caller-identity --query Account --output text):rule/TrendingAggregationSchedule"],
  "detail": {}
}
EOF

# Invoke the Lambda
echo "Invoking trending aggregation Lambda..."
aws lambda invoke \
  --function-name dev-trending-aggregation-handler \
  --payload file:///tmp/test-event.json \
  --cli-binary-format raw-in-base64-out \
  /tmp/response.json

echo "Lambda response:"
cat /tmp/response.json
echo ""
```

**Expected Result**: 
- Status code: `200 OK`
- No errors in response
- Check CloudWatch logs for detailed execution

### Step 5: Verify Trending Topics Were Created

```bash
# Query for most recent trending topics
echo "Querying for trending topics..."
RESULT=$(aws dynamodb query \
  --table-name "$TRENDING_TOPICS_TABLE" \
  --index-name GeneratedAtIndex \
  --key-condition-expression "gsiPk = :pk" \
  --expression-attribute-values '{":pk":{"S":"LATEST"}}' \
  --no-scan-index-forward \
  --limit 1 \
  --output json)

# Check if topics were created
TOPIC_COUNT=$(echo $RESULT | grep -o '"topics"' | wc -l)

if [ "$TOPIC_COUNT" -eq 0 ]; then
  echo "⚠️  No trending topics found in DynamoDB"
  echo "Check Lambda logs to see why topics were filtered out"
  echo "Common issues:"
  echo "  - minEngagementThreshold is too high"
  echo "  - Events don't have valid topicId"
  echo "  - Time window doesn't match event timestamps"
  exit 1
fi

echo "✓ Trending topics found!"
echo "$RESULT" | grep -A 50 '"topics"' | head -30
```

**Expected Result**: 
- Query returns trending topics in `Items[0].topics`
- At least one topic is present
- Topics have `rank`, `topicId`, `score`, `signals`, `momentum`

### Step 6: Verify API Returns Trending Topics

```bash
echo "Testing Community Pulse API..."
API_RESPONSE=$(curl -s -X GET "${API_URL}community-pulse" \
  -H "Content-Type: application/json")

echo "API Response:"
echo "$API_RESPONSE" | head -50

# Check if response contains topics
if echo "$API_RESPONSE" | grep -q '"topics"'; then
  TOPIC_COUNT=$(echo "$API_RESPONSE" | grep -o '"rank"' | wc -l)
  echo ""
  echo "✓ API returned $TOPIC_COUNT trending topic(s)"
else
  echo ""
  echo "⚠️  API response does not contain topics"
  echo "Response: $API_RESPONSE"
  exit 1
fi
```

**Expected Result**: 
- Status code: `200 OK`
- Response contains `topics` array
- At least one topic is returned
- Topics match what was written to DynamoDB

## Troubleshooting

### No Trending Topics Generated

**Symptoms**: Step 5 shows no topics in DynamoDB

**Common Causes**:
1. **Threshold too high**: Check your trend rule's `minEngagementThreshold`
   ```bash
   curl -s -X GET "${API_URL}admin/trend-rules/$RULE_ID" | grep -o '"minEngagementThreshold":[0-9]*'
   ```
   If it's > 0, update it:
   ```bash
   curl -X PUT "${API_URL}admin/trend-rules/$RULE_ID" \
     -H "Content-Type: application/json" \
     -d '{"parameters": {"minEngagementThreshold": 0}}'
   ```

2. **Events not in time window**: Check Lambda logs for the time window used
   ```bash
   aws logs tail /aws/lambda/dev-trending-aggregation-handler --follow
   ```

3. **Events missing topicId**: Verify events have `data.post.topicId` field

### Events Not Appearing in S3

**Symptoms**: Step 3 shows 0 objects

**Check**:
- Wait longer (Firehose buffers for 60 seconds or 1 MB)
- Verify Firehose stream is active:
  ```bash
  aws firehose describe-delivery-stream --delivery-stream-name $FIREHOSE_STREAM --query "DeliveryStreamDescription.DeliveryStreamStatus"
  ```
- Check EventBridge rule is routing to Firehose:
  ```bash
  aws events list-targets-by-rule --rule EngagementEventRule
  ```

### Lambda Execution Errors

**Check CloudWatch Logs**:
```bash
aws logs tail /aws/lambda/dev-trending-aggregation-handler --follow
```

Look for:
- "No enabled trend rules found" → Create/enable a trend rule
- "No engagement events found" → Send events and wait for Firehose
- "Failed to parse event" → Check event format matches expected structure

## Quick Reference Commands

```bash
# Get all stack outputs
aws cloudformation describe-stacks --stack-name BackendStack --query "Stacks[0].Outputs" --output table

# List all trend rules
curl -s -X GET "${API_URL}admin/trend-rules" | jq '.'

# Get most recent trending topics
aws dynamodb query --table-name "$TRENDING_TOPICS_TABLE" --index-name GeneratedAtIndex --key-condition-expression "gsiPk = :pk" --expression-attribute-values '{":pk":{"S":"LATEST"}}' --no-scan-index-forward --limit 1 --output json | jq '.'

# Check S3 bucket contents
aws s3 ls s3://$USER_ENGAGEMENT_BUCKET --recursive --human-readable

# View Lambda logs
aws logs tail /aws/lambda/dev-trending-aggregation-handler --follow
```
