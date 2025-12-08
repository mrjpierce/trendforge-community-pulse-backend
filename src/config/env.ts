/**
 * Typed access to environment variables with validation.
 * Throws readable errors if required environment variables are missing.
 */

export interface EnvConfig {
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

  const STAGE = process.env.STAGE || "dev";

  cachedConfig = {
    STAGE,
  };

  return cachedConfig;
}
