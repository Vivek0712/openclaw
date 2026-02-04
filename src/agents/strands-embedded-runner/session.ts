/**
 * Strands Session Management
 * 
 * Handles loading and saving conversation history from/to OpenClaw session files.
 * Since Strands TypeScript SDK doesn't support session management yet, we implement
 * it ourselves using OpenClaw's session file format.
 */

import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Load conversation history from OpenClaw session file
 * 
 * Session files are JSONL format where each line is a JSON object:
 * - { type: "session", id: "...", cwd: "..." } - session header
 * - { type: "message", message: { role: "user"|"assistant", content: [...] } } - messages
 */
export async function loadStrandsSessionHistory(
  sessionFile: string,
): Promise<Array<{ role: string; content: Array<{ type: string; text?: string }> }>> {
  try {
    const raw = await fs.readFile(sessionFile, "utf-8");
    const lines = raw.split(/\r?\n/).filter(Boolean);
    
    const messages: Array<{ role: string; content: Array<{ type: string; text?: string }> }> = [];
    
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as {
          type?: string;
          message?: {
            role?: string;
            content?: unknown;
          };
        };
        
        if (entry.type === "message" && entry.message) {
          const role = entry.message.role;
          if (role === "user" || role === "assistant") {
            // Convert OpenClaw message format to Strands format
            const content = entry.message.content;
            let strandsContent: Array<{ type: string; text?: string }>;
            
            if (Array.isArray(content)) {
              strandsContent = content.map((block: unknown) => {
                if (typeof block === "object" && block !== null) {
                  const obj = block as { type?: string; text?: string };
                  return {
                    type: obj.type || "text",
                    text: obj.text || "",
                  };
                }
                return { type: "text", text: String(block) };
              });
            } else if (typeof content === "string") {
              strandsContent = [{ type: "text", text: content }];
            } else {
              strandsContent = [{ type: "text", text: "" }];
            }
            
            messages.push({
              role,
              content: strandsContent,
            });
          }
        }
      } catch {
        // Skip invalid JSON lines
        continue;
      }
    }
    
    return messages;
  } catch (error) {
    // If file doesn't exist or can't be read, return empty history
    if ((error as { code?: string })?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

/**
 * Save conversation history to OpenClaw session file
 * 
 * Creates or updates the session file with the current conversation state.
 */
export async function saveStrandsSessionHistory(
  sessionFile: string,
  sessionId: string,
  workspaceDir: string,
  messages: Array<{ role: string; content: unknown }>,
): Promise<void> {
  try {
    // Ensure directory exists
    await fs.mkdir(path.dirname(sessionFile), { recursive: true });
    
    // Check if file exists to determine if we need to write header
    const hadFile = await fs.access(sessionFile).then(() => true).catch(() => false);
    
    const lines: string[] = [];
    
    // Write session header if file is new
    if (!hadFile) {
      lines.push(
        JSON.stringify({
          type: "session",
          id: sessionId,
          cwd: workspaceDir,
        }),
      );
    }
    
    // Convert Strands messages to OpenClaw format and write
    for (const message of messages) {
      const content = Array.isArray(message.content)
        ? message.content.map((block: unknown) => {
            if (typeof block === "object" && block !== null) {
              const obj = block as { type?: string; text?: string };
              return {
                type: obj.type || "text",
                text: obj.text || "",
              };
            }
            return { type: "text", text: String(block) };
          })
        : [{ type: "text", text: String(message.content) }];
      
      lines.push(
        JSON.stringify({
          type: "message",
          message: {
            role: message.role,
            content,
          },
        }),
      );
    }
    
    // Write all lines to file
    await fs.writeFile(sessionFile, lines.join("\n") + "\n", "utf-8");
  } catch (error) {
    // Log error but don't fail the agent run if session save fails
    console.error(`Failed to save Strands session history: ${error instanceof Error ? error.message : String(error)}`);
  }
}

