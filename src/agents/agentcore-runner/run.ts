/**
 * AgentCore Runtime Runner
 * 
 * Invokes agents hosted on Amazon Bedrock AgentCore Runtime
 */

import { BedrockAgentCoreClient, InvokeAgentRuntimeCommand } from '@aws-sdk/client-bedrock-agentcore';
import type { AgentRunResult } from '../framework/types.js';

export interface RunAgentCoreParams {
  sessionId: string;
  sessionKey?: string;
  prompt?: string; // message is passed as 'prompt' in the framework
  message?: string; // fallback for compatibility
  runtimeArn: string;
  memoryArn?: string;
  region: string;
  onBlockReply?: (reply: { type: string; text?: string }) => void;
  timeoutMs?: number;
  // Allow additional params from AgentRunParams
  [key: string]: unknown;
}

/**
 * Extract runtime ID from ARN
 * Format: arn:aws:bedrock-agentcore:region:account:agent-runtime/runtime-id
 */
function extractRuntimeId(arn: string): string {
  const parts = arn.split('/');
  return parts[parts.length - 1] || arn;
}

/**
 * Extract memory ID from ARN
 * Format: arn:aws:bedrock-agentcore:region:account:memory/memory-id
 */
function extractMemoryId(arn: string): string {
  const parts = arn.split('/');
  return parts[parts.length - 1] || arn;
}

/**
 * Run agent on AgentCore Runtime
 */
export async function runAgentCoreAgent(
  params: RunAgentCoreParams,
): Promise<AgentRunResult> {
  // Extract message from 'prompt' (framework convention) or 'message' (fallback)
  const message = (params.prompt || (params as any).message || '') as string;
  const { sessionId, sessionKey, runtimeArn, memoryArn, region, onBlockReply, timeoutMs } = params;
  
  const client = new BedrockAgentCoreClient({ region });
  const runtimeId = extractRuntimeId(runtimeArn);
  const memoryId = memoryArn ? extractMemoryId(memoryArn) : undefined;

  try {
    // Use provided sessionId or generate one
    let activeSessionId = sessionId || sessionKey;
    
    if (!activeSessionId || activeSessionId === '') {
      // Generate a unique session ID if not provided
      activeSessionId = `session-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    }

    // Prepare invocation payload - AgentCore expects JSON object with "prompt" key
    // Following official pattern: { "prompt": "user message" }
    const payload = JSON.stringify({ prompt: message });
    const payloadBytes = new TextEncoder().encode(payload);

    // Invoke AgentCore Runtime
    // Note: Based on Strands docs, use agentRuntimeArn (full ARN) and runtimeSessionId
    const invokeCommand = new InvokeAgentRuntimeCommand({
      agentRuntimeArn: runtimeArn, // Use full ARN, not just ID
      runtimeSessionId: activeSessionId,
      qualifier: 'DEFAULT', // Use default qualifier
      payload: payloadBytes, // Use Uint8Array, not JSON string
    });

    // Set timeout if provided
    const commandOptions: { requestTimeout?: number } = {};
    if (timeoutMs) {
      commandOptions.requestTimeout = timeoutMs;
    }

    const response = await client.send(invokeCommand, commandOptions);
    
    // Parse response - AgentCore returns a ReadableStream
    let responseText = '';
    if (response.response) {
      // Transform the stream to string (as shown in Strands example)
      responseText = await response.response.transformToString();
    }

    // Try to parse as JSON if possible, otherwise use as text
    let parsedResponse: any;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = { response: responseText };
    }

    // Handle streaming (if applicable)
    // Note: AgentCore streaming is handled via the response stream
    if (onBlockReply && response.response) {
      // For streaming, we'd need to process chunks as they arrive
      // For now, send the complete response
      onBlockReply({
        type: 'assistant',
        text: responseText,
      });
    }

    // Extract response text
    const finalResponseText = parsedResponse.response || parsedResponse.text || responseText || '';
    const status = parsedResponse.status || 'success';

    // Return in OpenClaw format (matching EmbeddedPiRunResult structure)
    return {
      payloads: [
        {
          type: 'assistant',
          text: finalResponseText,
        },
      ],
      usage: parsedResponse.usage || {},
      meta: {
        status,
        sessionId: activeSessionId,
        framework: 'agentcore',
        runtimeArn,
        memoryArn,
        ...(parsedResponse.meta as Record<string, unknown> || {}),
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`AgentCore invocation failed: ${errorMessage}`);
  }
}

