import type { ApplyAuthChoiceParams, ApplyAuthChoiceResult } from "./auth-choice.apply.js";
import { resolveAwsSdkAuthInfo } from "../agents/model-auth.js";

/**
 * Apply Bedrock AWS SDK auth choice
 * 
 * Bedrock uses AWS SDK credentials from:
 * - Environment variables (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY)
 * - AWS credentials file (~/.aws/credentials)
 * - IAM role (if running on EC2)
 * 
 * This handler just verifies credentials are available and sets up the config.
 */
export async function applyAuthChoiceBedrock(
  params: ApplyAuthChoiceParams,
): Promise<ApplyAuthChoiceResult | null> {
  if (params.authChoice !== "bedrock-aws-sdk") {
    return null;
  }

  // Verify AWS credentials are available
  const awsAuth = resolveAwsSdkAuthInfo();
  const hasCredentials = 
    Boolean(process.env.AWS_ACCESS_KEY_ID?.trim() && process.env.AWS_SECRET_ACCESS_KEY?.trim()) ||
    Boolean(process.env.AWS_SESSION_TOKEN?.trim()) ||
    awsAuth.source.includes("credentials") ||
    awsAuth.source.includes("role") ||
    awsAuth.source.includes("profile");
  
  if (hasCredentials) {
    await params.prompter.note(
      `AWS credentials found (${awsAuth.source}). Bedrock models are ready to use.`,
      "AWS Credentials"
    );
  } else {
    await params.prompter.note(
      "AWS credentials not detected. " +
      "Please configure AWS credentials via:\n" +
      "• Environment variables: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY\n" +
      "• AWS credentials file: ~/.aws/credentials\n" +
      "• IAM role (if running on EC2)\n\n" +
      "You can still proceed, but Bedrock models won't work until credentials are configured.",
      "AWS Credentials"
    );
  }

  // Enable Bedrock discovery if not already configured
  let nextConfig = params.config;
  if (!nextConfig.models?.bedrockDiscovery) {
    nextConfig = {
      ...nextConfig,
      models: {
        ...nextConfig.models,
        bedrockDiscovery: {
          enabled: true,
          region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
        },
      },
    };
  }

  return { config: nextConfig };
}

