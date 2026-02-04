/**
 * Strands Model Resolver
 * 
 * Converts OpenClaw model configuration to Strands model instances.
 * Supports all Strands TypeScript model providers:
 * - BedrockModel (AWS Bedrock)
 * - OpenAIModel (OpenAI)
 */

import type { OpenClawConfig } from "../../config/config.js";
// Strands SDK imports - loaded dynamically to avoid breaking if package isn't installed
import { resolveConfiguredModelRef } from "../model-selection.js";
import { getApiKeyForModel } from "../model-auth.js";
import { DEFAULT_MODEL, DEFAULT_PROVIDER } from "../defaults.js";
import { normalizeProviderId } from "../model-selection.js";

// Types - loaded dynamically
type StrandsModel = any; // Will be resolved from SDK
type BedrockModelOptions = any; // Will be resolved from SDK

export type StrandsModelConfig = {
  model: StrandsModel;
  provider: string;
  modelId: string;
};

/**
 * Resolve a Strands model from OpenClaw configuration
 */
export async function resolveStrandsModel(params: {
  config?: OpenClawConfig;
  provider?: string;
  model?: string;
  agentDir?: string;
}): Promise<StrandsModelConfig> {
  const { config, provider: providerOverride, model: modelOverride, agentDir } = params;
  
  // Resolve model from config (similar to Pi implementation)
  const { provider, model } = resolveConfiguredModelRef({
    cfg: config,
    defaultProvider: DEFAULT_PROVIDER,
    defaultModel: DEFAULT_MODEL,
    providerOverride,
    modelOverride,
  });
  
  const normalizedProvider = normalizeProviderId(provider);
  
  // Get authentication for the model
  const auth = await getApiKeyForModel({
    model: { provider, model },
    cfg: config,
    agentDir,
  });
  
  // Create Strands model based on provider
  if (normalizedProvider === "amazon-bedrock" || normalizedProvider === "bedrock") {
    return resolveBedrockModel({
      modelId: model,
      auth,
      config: config,
    });
  } else if (normalizedProvider === "openai") {
    return resolveOpenAIModel({
      modelId: model,
      auth,
      config: config,
    });
  } else {
    // Fallback to Bedrock if provider not recognized
    throw new Error(
      `Unsupported provider for Strands: ${provider}. ` +
      `Strands TypeScript SDK only supports: amazon-bedrock, openai`
    );
  }
}

/**
 * Resolve BedrockModel from OpenClaw config
 */
async function resolveBedrockModel(params: {
  modelId: string;
  auth: Awaited<ReturnType<typeof getApiKeyForModel>>;
  config?: OpenClawConfig;
}): Promise<StrandsModelConfig> {
  // Dynamically import Strands SDK from npm package
  let BedrockModelClass: any;
  try {
    const sdk = await import("@strands-agents/sdk");
    BedrockModelClass = sdk.BedrockModel;
  } catch (error) {
    throw new Error(
      `Strands SDK not found. Please install @strands-agents/sdk: npm install @strands-agents/sdk. ` +
      `Alternatively, use Pi framework instead. ` +
      `Error: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  
  const { modelId, auth, config } = params;
  
  // Bedrock uses AWS SDK credentials, not API keys
  // Check for AWS credentials in environment or config
  const region = 
    process.env.AWS_REGION || 
    process.env.AWS_DEFAULT_REGION || 
    config?.models?.bedrockDiscovery?.region ||
    "us-east-1";
  
  const bedrockOptions = {
    modelId,
    region,
  };
  
  // If custom credentials are provided via auth profile, we'd need to configure them
  // For now, rely on AWS SDK default credential chain
  // TODO: Support custom credentials from auth profiles
  
  const model = new BedrockModelClass(bedrockOptions);
  
  return {
    model,
    provider: "amazon-bedrock",
    modelId,
  };
}

/**
 * Resolve OpenAIModel from OpenClaw config
 */
async function resolveOpenAIModel(params: {
  modelId: string;
  auth: Awaited<ReturnType<typeof getApiKeyForModel>>;
  config?: OpenClawConfig;
}): Promise<StrandsModelConfig> {
  const { modelId, auth } = params;
  
  // Extract API key from auth
  const apiKey = auth.apiKey;
  if (!apiKey) {
    throw new Error(
      `OpenAI API key not found. ` +
      `Set OPENAI_API_KEY environment variable or configure via openclaw models auth login`
    );
  }
  
  // Dynamically import OpenAIModel using the SDK's export path
  // The SDK exports it via "./openai" path (see package.json exports)
  let OpenAIModelClass: any;
  try {
    const openaiModule = await import("@strands-agents/sdk/openai");
    OpenAIModelClass = openaiModule.OpenAIModel;
  } catch (error) {
    throw new Error(
      `OpenAI model provider not available. ` +
      `Please install @strands-agents/sdk: npm install @strands-agents/sdk. ` +
      `Error: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  
  const model = new OpenAIModelClass({
    modelId,
    apiKey,
  });
  
  return {
    model,
    provider: "openai",
    modelId,
  };
}

/**
 * Get supported Strands providers for TypeScript
 */
export function getSupportedStrandsProviders(): string[] {
  return ["amazon-bedrock", "openai"];
}

/**
 * Check if a provider is supported by Strands TypeScript SDK
 */
export function isStrandsProviderSupported(provider: string): boolean {
  const normalized = normalizeProviderId(provider);
  return getSupportedStrandsProviders().includes(normalized);
}

