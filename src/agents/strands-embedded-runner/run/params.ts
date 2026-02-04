/**
 * Parameters for running a Strands agent
 * 
 * Mirrors RunEmbeddedPiAgentParams structure for compatibility
 */

import type { BaseAgentRunParams } from "../../framework/types.js";
import type { OpenClawConfig } from "../../../config/config.js";
import type { ImageContent } from "@mariozechner/pi-ai";
import type { AgentStreamParams } from "../../../commands/agent/types.js";
import type { BlockReplyChunking } from "../../pi-embedded-subscribe.js";
import type { SkillSnapshot } from "../../skills.js";

export type RunEmbeddedStrandsAgentParams = BaseAgentRunParams & {
  framework: "strands";
  sessionFile: string;
  workspaceDir: string;
  agentDir?: string;
  config?: OpenClawConfig;
  skillsSnapshot?: SkillSnapshot;
  prompt: string;
  images?: ImageContent[];
  provider?: string;
  model?: string;
  timeoutMs: number;
  runId: string;
  abortSignal?: AbortSignal;
  onBlockReply?: (payload: {
    text?: string;
    mediaUrls?: string[];
  }) => void | Promise<void>;
  onBlockReplyFlush?: () => void | Promise<void>;
  blockReplyChunking?: BlockReplyChunking;
  onAgentEvent?: (evt: { stream: string; data: Record<string, unknown> }) => void;
  extraSystemPrompt?: string;
  streamParams?: AgentStreamParams;
};

