/**
 * Service for managing feature flags.
 * Currently uses environment variables. Designed to be replaced with AWS AppConfig later
 * without changing business logic.
 */

/**
 * Gets the feature flag value from environment variable.
 * Designed to be replaced with AWS AppConfig later - business logic should not change.
 *
 * @param _flagName - The name of the feature flag to retrieve (currently unused, for future AppConfig compatibility)
 * @returns The feature flag value (true if enabled, false otherwise)
 */
export async function getFeatureFlagValue(_flagName: string): Promise<boolean> {
  // Using environment variable for now
  // Can be replaced with AWS AppConfig later without changing business logic
  const enabled = process.env.COMMUNITY_PULSE_ENABLED?.toLowerCase() === "true";
  return enabled;
}

