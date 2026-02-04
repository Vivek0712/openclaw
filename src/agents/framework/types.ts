/**
 * Agent Framework Abstraction
 * 
 * This module defines the common interface for different agent frameworks
 * (Pi, Strands, etc.) to allow OpenClaw to support multiple frameworks.
 */

import type { EmbeddedPiRunResult, EmbeddedPiRunMeta } from "../pi-embedded-runner/types.js";

/**
 * Common result type that all frameworks must return
 */
export type AgentRunResult = EmbeddedPiRunResult;

/**
 * Common metadata type for agent runs
 */
export type AgentRunMeta = EmbeddedPiRunMeta;

/**
 * Framework identifier
 */
export type AgentFramework = "pi" | "strands";

/**
 * Parameters common to all agent frameworks
 */
export type BaseAgentRunParams = {
  sessionKey?: string;
  sessionId?: string;
  message: string;
  agentDir?: string;
  workspaceDir?: string;
  config?: unknown; // OpenClawConfig
  // ... other common params
};

/**
 * Framework-specific run parameters
 */
export type PiAgentRunParams = BaseAgentRunParams & {
  framework: "pi";
  // Pi-specific params
};

export type StrandsAgentRunParams = BaseAgentRunParams & {
  framework: "strands";
  // Strands-specific params
};

export type AgentRunParams = PiAgentRunParams | StrandsAgentRunParams;

