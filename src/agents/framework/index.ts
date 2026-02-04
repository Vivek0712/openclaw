/**
 * Agent Framework Router
 * 
 * Routes agent execution to the appropriate framework (Pi or Strands)
 * based on configuration or explicit parameter.
 */

import type { AgentRunParams, AgentRunResult, AgentFramework } from "./types.js";
import { runEmbeddedPiAgent } from "../pi-embedded-runner/run.js";
import type { RunEmbeddedPiAgentParams } from "../pi-embedded-runner/run/params.js";
// Strands runner imported dynamically to avoid breaking if SDK isn't installed
import type { RunEmbeddedStrandsAgentParams } from "../strands-embedded-runner/run/params.js";

/**
 * Run an agent using the specified framework
 */
export async function runAgent(params: AgentRunParams): Promise<AgentRunResult> {
  if (params.framework === "strands") {
    // Dynamically import Strands runner to avoid module load errors if SDK isn't available
    const { runEmbeddedStrandsAgent } = await import("../strands-embedded-runner/run.js");
    return runEmbeddedStrandsAgent(params as RunEmbeddedStrandsAgentParams);
  } else {
    // Default to Pi for backward compatibility
    return runEmbeddedPiAgent(params as RunEmbeddedPiAgentParams);
  }
}

/**
 * Resolve which framework to use based on configuration
 */
export function resolveAgentFramework(
  config?: { agents?: { defaults?: { framework?: AgentFramework } } },
  explicit?: AgentFramework,
): AgentFramework {
  if (explicit) {
    return explicit;
  }
  
  const configured = config?.agents?.defaults?.framework;
  if (configured === "strands" || configured === "pi") {
    return configured;
  }
  
  // Default to Pi for backward compatibility
  return "pi";
}

export type { AgentFramework, AgentRunParams, AgentRunResult } from "./types.js";

