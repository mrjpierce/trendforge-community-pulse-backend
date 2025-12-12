/**
 * Service for reading engagement events from S3.
 * Handles time-window based queries using S3 prefix patterns.
 */

import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { Readable } from "stream";

import { EngagementEvent, parseEngagementEvent } from "../domain/engagement-event";

export interface TimeWindow {
  start: Date;
  end: Date;
}

export class S3EngagementReader {
  private readonly s3Client: S3Client;
  private readonly bucketName: string;

  constructor(bucketName: string) {
    this.bucketName = bucketName;
    this.s3Client = new S3Client({
      region: process.env.AWS_REGION || "us-east-1",
    });
  }

  /**
   * Reads engagement events from S3 for a given time window.
   * Uses S3 prefix pattern: year={year}/month={month}/day={day}/hour={hour}/
   * @param window - Time window to read events for
   * @returns Array of engagement events
   */
  async readEngagementEvents(window: TimeWindow): Promise<EngagementEvent[]> {
    console.log(
      JSON.stringify({
        level: "info",
        message: "Starting to read engagement events from S3",
        bucket: this.bucketName,
        window: {
          start: window.start.toISOString(),
          end: window.end.toISOString(),
        },
      })
    );

    const prefixes = this.generatePrefixes(window);
    console.log(
      JSON.stringify({
        level: "info",
        message: "Generated S3 prefixes",
        prefixCount: prefixes.length,
        prefixes,
      })
    );

    const allEvents: EngagementEvent[] = [];

    for (let i = 0; i < prefixes.length; i++) {
      const prefix = prefixes[i];
      console.log(
        JSON.stringify({
          level: "info",
          message: "Reading events from prefix",
          prefixIndex: i + 1,
          totalPrefixes: prefixes.length,
          prefix,
        })
      );

      try {
        const events = await this.readEventsFromPrefix(prefix);
        console.log(
          JSON.stringify({
            level: "info",
            message: "Read events from prefix",
            prefix,
            eventCount: events.length,
          })
        );
        allEvents.push(...events);
      } catch (error) {
        console.warn(
          JSON.stringify({
            level: "warn",
            message: "Failed to read events from prefix",
            prefix,
            error: error instanceof Error ? error.message : String(error),
          })
        );
        // Continue with other prefixes even if one fails
      }
    }

    console.log(
      JSON.stringify({
        level: "info",
        message: "Finished reading all prefixes",
        totalEventsBeforeFilter: allEvents.length,
      })
    );

    // Filter events by actual timestamp (in case of cross-hour boundaries)
    const filteredEvents = allEvents.filter((event) => {
      const eventTime = new Date(event.timeStamp);
      return eventTime >= window.start && eventTime <= window.end;
    });

    console.log(
      JSON.stringify({
        level: "info",
        message: "Filtered events by time window",
        eventsBeforeFilter: allEvents.length,
        eventsAfterFilter: filteredEvents.length,
      })
    );

    return filteredEvents;
  }

  /**
   * Generates S3 prefixes for all hours in the time window.
   */
  private generatePrefixes(window: TimeWindow): string[] {
    const prefixes: string[] = [];
    const current = new Date(window.start);

    while (current <= window.end) {
      const year = current.getUTCFullYear();
      const month = String(current.getUTCMonth() + 1).padStart(2, "0");
      const day = String(current.getUTCDate()).padStart(2, "0");
      const hour = String(current.getUTCHours()).padStart(2, "0");

      prefixes.push(`year=${year}/month=${month}/day=${day}/hour=${hour}/`);

      // Move to next hour
      current.setUTCHours(current.getUTCHours() + 1);
    }

    return prefixes;
  }

  /**
   * Reads all events from a specific S3 prefix.
   */
  private async readEventsFromPrefix(prefix: string): Promise<EngagementEvent[]> {
    const events: EngagementEvent[] = [];

    console.log(
      JSON.stringify({
        level: "info",
        message: "Listing objects in prefix",
        prefix,
        bucket: this.bucketName,
      })
    );

    // List all objects with this prefix
    let continuationToken: string | undefined;
    let objectCount = 0;
    do {
      const listCommand = new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      });

      const listResult = await this.s3Client.send(listCommand);

      if (!listResult.Contents || listResult.Contents.length === 0) {
        console.log(
          JSON.stringify({
            level: "info",
            message: "No objects found in prefix",
            prefix,
          })
        );
        break;
      }

      objectCount += listResult.Contents.length;
      console.log(
        JSON.stringify({
          level: "info",
          message: "Found objects in prefix",
          prefix,
          objectCount: listResult.Contents.length,
          totalObjectsSoFar: objectCount,
        })
      );

      // Read each object
      for (const object of listResult.Contents) {
        if (!object.Key) {
          continue;
        }

        console.log(
          JSON.stringify({
            level: "info",
            message: "Reading object",
            key: object.Key,
            size: object.Size,
          })
        );

        const getCommand = new GetObjectCommand({
          Bucket: this.bucketName,
          Key: object.Key,
        });

        const getResult = await this.s3Client.send(getCommand);
        const body = getResult.Body as Readable;

        // Read and parse the content
        const chunks: Buffer[] = [];
        for await (const chunk of body) {
          chunks.push(chunk);
        }
        const content = Buffer.concat(chunks).toString("utf-8");

        console.log(
          JSON.stringify({
            level: "info",
            message: "Read object content",
            key: object.Key,
            contentLength: content.length,
            lineCount: content.split("\n").length,
          })
        );

        // Parse events (Firehose writes EventBridge events in NDJSON format)
        // Each line may contain one or more EventBridge events
        const lines = content.split("\n").filter((line) => line.trim());
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
          const line = lines[lineIndex];
          
          // Process all JSON objects on this line (handle concatenated events)
          let currentPos = 0;
          while (currentPos < line.length) {
            // Skip whitespace
            while (currentPos < line.length && /\s/.test(line[currentPos])) {
              currentPos++;
            }
            
            if (currentPos >= line.length) {
              break;
            }
            
            // Find the start of a JSON object
            if (line[currentPos] !== '{') {
              console.warn(
                `Unexpected character at position ${currentPos} in ${object.Key} line ${lineIndex + 1}: ${line[currentPos]}`
              );
              break;
            }
            
            // Find the end of this JSON object
            let jsonEnd = currentPos;
            let braceCount = 0;
            let inString = false;
            let escapeNext = false;
            
            for (let i = currentPos; i < line.length; i++) {
              const char = line[i];
              
              if (escapeNext) {
                escapeNext = false;
                continue;
              }
              
              if (char === '\\') {
                escapeNext = true;
                continue;
              }
              
              if (char === '"' && !escapeNext) {
                inString = !inString;
                continue;
              }
              
              if (!inString) {
                if (char === '{') {
                  braceCount++;
                } else if (char === '}') {
                  braceCount--;
                  if (braceCount === 0) {
                    jsonEnd = i + 1;
                    break;
                  }
                }
              }
            }
            
            if (braceCount !== 0) {
              // Incomplete JSON object, skip this line
              console.warn(
                `Incomplete JSON object in ${object.Key} line ${lineIndex + 1} at position ${currentPos}`
              );
              break;
            }
            
            // Extract and parse this JSON object
            const jsonString = line.substring(currentPos, jsonEnd);
            
            try {
              // Parse the EventBridge event structure
              const parsedLine = JSON.parse(jsonString);
            
            // Check if this is an EventBridge event (has 'detail' field) or direct engagement event
            let engagementEventData: unknown;
            if (parsedLine.detail !== undefined) {
              // This is an EventBridge event - extract the detail
              // The detail can be either a JSON string or already parsed object
              if (typeof parsedLine.detail === "string") {
                try {
                  engagementEventData = JSON.parse(parsedLine.detail);
                } catch (parseError) {
                  // If detail parsing fails, log and skip
                  console.warn(
                    `Failed to parse detail field from ${object.Key} line ${lineIndex + 1}:`,
                    parseError instanceof Error ? parseError.message : String(parseError),
                    `Detail preview: ${parsedLine.detail.substring(0, 200)}`
                  );
                  continue;
                }
              } else {
                engagementEventData = parsedLine.detail;
              }
            } else if (parsedLine.version && parsedLine.data) {
              // This is already an engagement event structure
              engagementEventData = parsedLine;
            } else {
              // Unknown format, skip
              console.warn(
                `Unknown event format in ${object.Key} line ${lineIndex + 1}, skipping. Keys: ${Object.keys(parsedLine).join(', ')}`
              );
              continue;
            }
            
              // Parse as engagement event
              const event = parseEngagementEvent(engagementEventData);
              events.push(event);
              
              // Move to next JSON object on this line
              currentPos = jsonEnd;
            } catch (error) {
              console.warn(
                `Failed to parse event from ${object.Key} line ${lineIndex + 1} at position ${currentPos}:`,
                error instanceof Error ? error.message : String(error),
                `JSON preview: ${jsonString.substring(0, 500)}`
              );
              // Move past this JSON object and try the next one
              currentPos = jsonEnd;
            }
          }
        }
      }

      continuationToken = listResult.NextContinuationToken;
    } while (continuationToken);

    console.log(
      JSON.stringify({
        level: "info",
        message: "Finished reading prefix",
        prefix,
        totalObjects: objectCount,
        totalEvents: events.length,
      })
    );

    return events;
  }
}

