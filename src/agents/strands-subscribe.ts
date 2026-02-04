/**
 * Strands Session Subscription
 * 
 * Handles streaming and events from Strands agent, converting them
 * to OpenClaw's expected format.
 */

import type { Agent } from "@strands-agents/sdk-typescript";
import type { AgentRunResult } from "./framework/types.js";

export type SubscribeStrandsSessionParams = {
  agent: Agent;
  message: string;
  onBlockReply?: (payload: { text?: string; mediaUrls?: string[] }) => void | Promise<void>;
  onAgentEvent?: (evt: { stream: string; data: Record<string, unknown> }) => void;
};

export async function subscribeStrandsSession(
  params: SubscribeStrandsSessionParams,
): Promise<{
  payloads?: Array<{
    text?: string;
    mediaUrl?: string;
    mediaUrls?: string[];
    replyToId?: string;
    isError?: boolean;
  }>;
  durationMs: number;
  usage?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    total?: number;
  };
}> {
  const { agent, message, onBlockReply, onAgentEvent } = params;
  const startTime = Date.now();
  
  // Invoke agent and stream results
  const stream = agent.stream(message);
  
  const payloads: Array<{
    text?: string;
    mediaUrl?: string;
    mediaUrls?: string[];
    replyToId?: string;
    isError?: boolean;
  }> = [];
  
  let accumulatedText = "";
  let usage: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    total?: number;
  } | undefined;
  
  // Process stream events
  for await (const event of stream) {
    // Handle different event types using instanceof checks (Strands uses classes)
    const eventType = (event as { constructor?: { name?: string } }).constructor?.name || 
                      (event as { type?: string }).type || 
                      "unknown";
    
    // Handle text content from model stream events
    if (eventType === "ModelContentBlockDeltaEvent") {
      const deltaEvent = event as { delta?: { text?: string } };
      if (deltaEvent.delta?.text) {
        accumulatedText += deltaEvent.delta.text;
        
        // Call onBlockReply callback if provided
        if (onBlockReply) {
          await onBlockReply({ text: deltaEvent.delta.text });
        }
      }
    }
    
    // Handle tool call events
    if (eventType === "BeforeToolCallEvent") {
      const toolEvent = event as { toolUse?: { name?: string; toolUseId?: string; input?: unknown } };
      if (toolEvent.toolUse) {
        console.debug(
          `Strands tool call start: ${toolEvent.toolUse.name} (id: ${toolEvent.toolUse.toolUseId})`
        );
        if (onAgentEvent) {
          onAgentEvent({
            stream: "tool_execution_start",
            data: {
              toolCallId: toolEvent.toolUse.toolUseId,
              toolName: toolEvent.toolUse.name,
              args: toolEvent.toolUse.input,
            },
          });
        }
      }
    }
    
    if (eventType === "AfterToolCallEvent") {
      const toolEvent = event as { 
        toolUse?: { name?: string; toolUseId?: string; input?: unknown };
        result?: { status?: string; content?: unknown[] };
      };
      if (toolEvent.toolUse) {
        const isError = toolEvent.result?.status === "error";
        console.debug(
          `Strands tool call end: ${toolEvent.toolUse.name} (id: ${toolEvent.toolUse.toolUseId}, status: ${toolEvent.result?.status || "unknown"})`
        );
        if (onAgentEvent) {
          onAgentEvent({
            stream: "tool_execution_end",
            data: {
              toolCallId: toolEvent.toolUse.toolUseId,
              toolName: toolEvent.toolUse.name,
              args: toolEvent.toolUse.input,
              result: toolEvent.result,
              isError,
            },
          });
        }
      }
    }
    
    // Handle tool stream events (progress updates)
    if (eventType === "ToolStreamEvent") {
      const toolStreamEvent = event as { 
        toolUse?: { name?: string; toolUseId?: string };
        data?: unknown;
      };
      if (toolStreamEvent.toolUse && onAgentEvent) {
        onAgentEvent({
          stream: "tool_execution_update",
          data: {
            toolCallId: toolStreamEvent.toolUse.toolUseId,
            toolName: toolStreamEvent.toolUse.name,
            partialResult: toolStreamEvent.data,
          },
        });
      }
    }
    
    // Handle model metadata (usage information)
    if (eventType === "ModelMetadataEvent") {
      const metadataEvent = event as {
        inputTokens?: number;
        outputTokens?: number;
        cacheReadTokens?: number;
        cacheWriteTokens?: number;
      };
      usage = {
        input: metadataEvent.inputTokens,
        output: metadataEvent.outputTokens,
        cacheRead: metadataEvent.cacheReadTokens,
        cacheWrite: metadataEvent.cacheWriteTokens,
        total: (metadataEvent.inputTokens || 0) + (metadataEvent.outputTokens || 0),
      };
    }
    
    // Handle agent lifecycle events
    if (eventType === "BeforeInvocationEvent" && onAgentEvent) {
      onAgentEvent({
        stream: "lifecycle",
        data: { phase: "start" },
      });
    }
    
    if (eventType === "AfterInvocationEvent") {
      const afterEvent = event as { error?: unknown };
      if (onAgentEvent) {
        onAgentEvent({
          stream: "lifecycle",
          data: {
            phase: afterEvent.error ? "error" : "end",
            error: afterEvent.error,
          },
        });
      }
    }
    
    // Handle AgentResult (final result)
    if (eventType === "AgentResult") {
      const result = event as { 
        message?: { content?: Array<{ text?: string }> };
        toString?: () => string;
      };
      if (result.message?.content) {
        // Extract text from final message
        const textContent = result.message.content
          .filter((c: { text?: string }) => c.text)
          .map((c: { text?: string }) => c.text)
          .join("");
        if (textContent) {
          accumulatedText += textContent;
        }
      } else if (result.toString) {
        const text = result.toString();
        if (text) {
          accumulatedText += text;
        }
      }
    }
  }
  
  // Add final text payload
  if (accumulatedText.trim()) {
    payloads.push({ text: accumulatedText.trim() });
  }
  
  const durationMs = Date.now() - startTime;
  
  return {
    payloads,
    durationMs,
    usage,
  };
}

