/**
 * Service layer that orchestrates domain logic and persistence for TrendingTopics.
 * This layer coordinates between the domain and repository layers.
 */

import {
  createNewTrendingTopics,
  CreateTrendingTopicsInput,
  TrendingTopics,
} from "../domain/trending-topics";
import { DynamoDBTrendingTopicsRepository } from "../persistence/dynamodb-trending-topics-repository";

export class TrendingTopicsService {
  private readonly repository: DynamoDBTrendingTopicsRepository;

  constructor(repository: DynamoDBTrendingTopicsRepository) {
    this.repository = repository;
  }

  /**
   * Creates new trending topics.
   * @param input - Input data for creating the trending topics
   * @returns The created trending topics
   */
  async createTrendingTopics(
    input: CreateTrendingTopicsInput
  ): Promise<TrendingTopics> {
    const trendingTopics = createNewTrendingTopics(input);
    await this.repository.putTrendingTopics(trendingTopics);
    return trendingTopics;
  }

  /**
   * Retrieves trending topics by ID.
   * @param id - The ID of the trending topics
   * @returns The trending topics if found
   * @throws Error if trending topics not found
   */
  async getTrendingTopics(id: string): Promise<TrendingTopics> {
    const trendingTopics = await this.repository.getTrendingTopicsById(id);
    if (!trendingTopics) {
      throw new Error(`Trending topics with id ${id} not found`);
    }
    return trendingTopics;
  }

  /**
   * Lists all trending topics.
   * @returns Array of all trending topics
   */
  async listTrendingTopics(): Promise<TrendingTopics[]> {
    return this.repository.listTrendingTopics();
  }

  /**
   * Gets the most recent trending topics.
   * @returns The most recent trending topics
   * @throws Error if no trending topics exist
   */
  async getMostRecentTrendingTopics(): Promise<TrendingTopics> {
    const trendingTopics = await this.repository.getMostRecentTrendingTopics();
    if (!trendingTopics) {
      throw new Error("No trending topics found");
    }
    return trendingTopics;
  }
}
