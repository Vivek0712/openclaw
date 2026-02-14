export type AgentCoreConfig = {
  /** Enable AgentCore Runtime integration */
  enabled?: boolean;
  /** AgentCore Runtime ARN */
  runtimeArn?: string;
  /** AgentCore Memory ARN */
  memoryArn?: string;
  /** AWS region for AgentCore services */
  region?: string;
  /** Optional runtime ID (extracted from ARN if not provided) */
  runtimeId?: string;
  /** Optional memory ID (extracted from ARN if not provided) */
  memoryId?: string;
};

