/**
 * Typed access to environment variables with validation.
 * Throws readable errors if required environment variables are missing.
 */

export interface EnvConfig {
  EXAMPLE_TABLE_NAME: string;
  STAGE: string;
}

let cachedConfig: EnvConfig | null = null;

/**
 * Get environment configuration with validation.
 * @returns Validated environment configuration
 * @throws Error if required environment variables are missing
 */
export function getEnvConfig(): EnvConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const EXAMPLE_TABLE_NAME = process.env.EXAMPLE_TABLE_NAME;
  const STAGE = process.env.STAGE || "dev";

  if (!EXAMPLE_TABLE_NAME) {
    throw new Error(
      "Missing required environment variable: EXAMPLE_TABLE_NAME"
    );
  }

  cachedConfig = {
    EXAMPLE_TABLE_NAME,
    STAGE,
  };

  return cachedConfig;
}
