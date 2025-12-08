/**
 * Loads stage-based configuration from JSON files.
 * Handles missing files gracefully by returning empty config.
 */

import * as fs from "fs";
import * as path from "path";

export interface StageConfig {
  environment?: Record<string, string>;
}

/**
 * Load configuration for a specific stage.
 * @param stage - The deployment stage (e.g., 'local', 'dev', 'staging', 'prod')
 * @returns Stage configuration object
 */
export function loadStageConfig(stage: string): StageConfig {
  const configPath = path.join(__dirname, "../config", `${stage}.json`);

  if (!fs.existsSync(configPath)) {
    console.warn(`Config file not found for stage ${stage}: ${configPath}`);
    return {};
  }

  try {
    const configContent = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(configContent) as StageConfig;
  } catch (error) {
    console.error(`Error loading config for stage ${stage}:`, error);
    return {};
  }
}
