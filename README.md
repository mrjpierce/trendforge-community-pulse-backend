# TrendForge Community Pulse Backend

Backend API for the TrendForge Community Pulse feature.

[Design Document](./.docs/DESIGN_DOCUMENT.md)

## Quick Start

   ```bash
   npm install
   npm run build
   npx cdk bootstrap
   npm run cdk:deploy
   ```


## Development

### Local Development Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Build TypeScript**:
   ```bash
   npm run build
   ```

3. **Run linter**:
   ```bash
   npm run lint
   ```

4. **Format code**:
   ```bash
   npm run format
   ```

5. **Run tests**:
   ```bash
   npm test
   ```

   Or in watch mode:
   ```bash
   npm run test:watch
   ```

## Deployment

### First Time Setup

1. **Bootstrap CDK** (if not already done in your AWS account/region):
   ```bash
   npx cdk bootstrap
   ```

2. **Synthesize CloudFormation template** (to verify it's correct):
   ```bash
   npm run cdk:synth
   ```

### Deploy to AWS

**Deploy to dev stage** (default):
```bash
npm run cdk:deploy
```

**Deploy to a specific stage**:
```bash
STAGE=staging npm run cdk:deploy
```

**Deploy with stage context**:
```bash
npx cdk deploy --context stage=prod
```

### View Deployment Changes

Before deploying, see what will change:
```bash
npm run cdk:diff
```

### Destroy Stack

To remove all resources:
```bash
npm run cdk:destroy
```

## Testing the API

### Get API URL

After deployment, get the API Gateway URL:
```bash
aws cloudformation describe-stacks \
  --stack-name BackendStack \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" \
  --output text
```

### Test the Endpoint

```bash
# Replace <API_URL> with the actual URL from above
curl https://<API_URL>/community-pulse
```

### Test with Verbose Output

```bash
curl -v https://<API_URL>/community-pulse
```

## Adding Test Data to DynamoDB

### Get Table Name

```bash
aws cloudformation describe-stacks \
  --stack-name BackendStack \
  --query "Stacks[0].Outputs[?OutputKey=='TrendingTopicsTableName'].OutputValue" \
  --output text
```

### Insert Test Data

Create a file `test-data.json`:

```json
{
  "id": "944178da-780b-4ca5-848f-0b628afe2023",
  "generatedAt": "2025-01-18T20:00:00.000Z",
  "window": {
    "start": "2025-01-18T18:00:00.000Z",
    "end": "2025-01-18T20:00:00.000Z"
  },
  "topics": [
    {
      "rank": 1,
      "topicId": "topic-ai-agents",
      "label": "AI Agents",
      "excerpt": "Discussion around autonomous AI agents and task planning frameworks.",
      "score": 42.7,
      "signals": {
        "postCreated": 14,
        "replies": 37,
        "likes": 91
      },
      "momentum": "rising"
    },
    {
      "rank": 2,
      "topicId": "topic-llm-ops",
      "label": "LLM Ops",
      "excerpt": "How teams are deploying and monitoring LLMs in production.",
      "score": 31.2,
      "signals": {
        "postCreated": 7,
        "replies": 19,
        "likes": 52
      },
      "momentum": "steady"
    }
  ],
  "gsiPk": "LATEST"
}
```

Then insert it (replace `dev-trending-topics` with your actual table name):

```bash
aws dynamodb put-item \
  --table-name dev-trending-topics \
  --item file://test-data.json
```

Or use the AWS Console to paste the JSON directly into the table.
