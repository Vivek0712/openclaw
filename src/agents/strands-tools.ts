/**
 * Strands Tools Adapter
 * 
 * Converts OpenClaw tools to Strands-compatible tools and includes
 * native Strands vended tools.
 */

import type { Tool } from "@strands-agents/sdk-typescript";
import { createOpenClawCodingTools } from "./pi-tools.js";
import type { AnyAgentTool } from "@mariozechner/pi-agent-core";
import { adaptPiToolToStrands } from "./strands-tool-adapter.js";

export async function createStrandsTools(options?: {
  config?: unknown; // OpenClawConfig
  agentDir?: string;
  workspaceDir?: string;
  sessionKey?: string;
  // ... other options
}): Promise<Tool[]> {
  const strandsTools: Tool[] = [];
  
  // Add native Strands vended tools
  // These are production-ready tools provided by the Strands SDK
  try {
    // Dynamically import vended tools to avoid breaking if SDK structure changes
    const bashModule = await import("@strands-agents/sdk/vended_tools/bash").catch(() => null);
    if (bashModule?.bash) {
      strandsTools.push(bashModule.bash);
    }
    
    const fileEditorModule = await import("@strands-agents/sdk/vended_tools/file_editor").catch(() => null);
    if (fileEditorModule?.fileEditor) {
      strandsTools.push(fileEditorModule.fileEditor);
    }
    
    const httpRequestModule = await import("@strands-agents/sdk/vended_tools/http_request").catch(() => null);
    if (httpRequestModule?.httpRequest) {
      strandsTools.push(httpRequestModule.httpRequest);
    }
    
    const notebookModule = await import("@strands-agents/sdk/vended_tools/notebook").catch(() => null);
    if (notebookModule?.notebook) {
      strandsTools.push(notebookModule.notebook);
    }
  } catch (error) {
    // Log warning but continue - vended tools are optional
    console.warn("Failed to load some Strands vended tools:", error);
  }
  
  // Get OpenClaw tools (Pi format) and convert to Strands format
  const piTools = createOpenClawCodingTools({
    config: options?.config as any,
    agentDir: options?.agentDir,
    workspaceDir: options?.workspaceDir,
    sessionKey: options?.sessionKey,
  });
  
  // Convert each Pi tool to Strands format
  for (const piTool of piTools) {
    const strandsTool = await adaptPiToolToStrands(piTool);
    if (strandsTool) {
      strandsTools.push(strandsTool);
    }
  }
  
  return strandsTools;
}

