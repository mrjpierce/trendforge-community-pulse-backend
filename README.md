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

## Testing

In absence of a stage env var `dev` is used as a prefix for the infrastructure. Testing can be done by deploying to aws and then following the manual testing steps

[Manual Testing](./.docs/MANUAL_TESTING_PLAN.md)