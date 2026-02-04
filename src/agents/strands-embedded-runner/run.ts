/**
 * Strands Agent Runner
 * 
 * Implements agent execution using the Strands Agents SDK.
 * This is a parallel implementation to runEmbeddedPiAgent.
 */

import type { RunEmbeddedStrandsAgentParams } from "./run/params.js";
import type { AgentRunResult } from "../framework/types.js";
// Strands SDK imports - loaded dynamically to avoid breaking if package isn't installed
import { resolveStrandsModel } from "./model.js";
import { createStrandsTools } from "../strands-tools.js";
import { subscribeStrandsSession } from "../strands-subscribe.js";
import { loadStrandsSessionHistory, saveStrandsSessionHistory } from "./session.js";
import * as fs from "node:fs/promises";

/**
 * Run an embedded Strands agent
 * 
 * This function mirrors the behavior of runEmbeddedPiAgent but uses
 * the Strands Agents SDK instead of pi-agent.
 */
export async function runEmbeddedStrandsAgent(
  params: RunEmbeddedStrandsAgentParams,
): Promise<AgentRunResult> {
  const { prompt, sessionFile, config, agentDir, workspaceDir, sessionKey, sessionId } = params;
  
  try {
    // Dynamically import Strands SDK from npm package
    let AgentClass: any;
    try {
      const sdk = await import("@strands-agents/sdk");
      AgentClass = sdk.Agent;
    } catch (error) {
      throw new Error(
        `Strands SDK not found. Please install @strands-agents/sdk: npm install @strands-agents/sdk. ` +
        `Alternatively, use Pi framework instead. ` +
        `Error: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    
    // Load conversation history from session file
    const hadSessionFile = await fs.access(sessionFile).then(() => true).catch(() => false);
    const existingMessages = hadSessionFile ? await loadStrandsSessionHistory(sessionFile) : [];
    
    // Resolve model from OpenClaw config
    const { model: strandsModel, provider, modelId } = await resolveStrandsModel({
      config,
      agentDir,
      provider: params.provider,
      model: params.model,
    });
    
    // Create tools (adapted from OpenClaw tools + native Strands vended tools)
    const tools = await createStrandsTools({
      config,
      agentDir,
      workspaceDir,
      sessionKey,
    });
    
    // Verify tools are loaded
    if (tools.length === 0) {
      console.warn("Warning: No tools available for Strands agent. Agent will run without tools.");
    } else {
      const toolNames = tools.map((t) => t.name).join(", ");
      console.debug(`Strands agent loaded ${tools.length} tools: ${toolNames}`);
    }
    
    // Create Strands agent with existing conversation history
    const agent = new AgentClass({
      model: strandsModel,
      tools,
      messages: existingMessages, // Initialize with session history
      printer: false, // We handle output ourselves
    });
    
    // Subscribe to events and convert to OpenClaw format
    const result = await subscribeStrandsSession({
      agent,
      message: prompt,
      onBlockReply: params.onBlockReply,
      onAgentEvent: params.onAgentEvent,
    });
    
    // Save updated conversation history to session file
    if (agent.messages && Array.isArray(agent.messages)) {
      await saveStrandsSessionHistory(sessionFile, sessionId, workspaceDir, agent.messages);
    }
    
    // Convert Strands result to OpenClaw format
    return {
      payloads: result.payloads,
      meta: {
        durationMs: result.durationMs,
        agentMeta: {
          sessionId: sessionId || sessionKey || "unknown",
          provider,
          model: modelId,
          usage: result.usage,
        },
      },
    };
  } catch (error) {
    // Convert Strands errors to OpenClaw format
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      payloads: [
        {
          text: `Error: ${errorMessage}`,
          isError: true,
        },
      ],
      meta: {
        durationMs: 0,
        agentMeta: {
          sessionId: sessionId || sessionKey || "unknown",
          provider: "unknown",
          model: "unknown",
        },
        error: {
          kind: "unknown",
          message: errorMessage,
        },
      },
    };
  }
}

