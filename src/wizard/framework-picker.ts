/**
 * Agent Framework Selection Prompt
 */

import type { OpenClawConfig } from "../config/config.js";
import type { WizardPrompter } from "./prompts.js";
import type { AgentFramework } from "../agents/framework/types.js";

export async function promptAgentFramework(params: {
  config: OpenClawConfig;
  prompter: WizardPrompter;
}): Promise<AgentFramework | undefined> {
  const currentFramework = params.config.agents?.defaults?.framework || "pi";
  
  // Show informational note about Strands provider support
  await params.prompter.note(
    "Framework selection:\n" +
    "• Pi (Default): Supports all providers (Anthropic, OpenAI, Bedrock, etc.)\n" +
    "• Strands (Experimental): Only supports Bedrock and OpenAI. For other providers, use Pi framework.",
    "Agent Framework"
  );
  
  const choice = await params.prompter.select<AgentFramework | "skip">({
    message: "Choose agent framework",
    options: [
      {
        value: "pi" as AgentFramework,
        label: "Pi (Default)",
        hint: "Supports all providers - fully featured",
      },
      {
        value: "strands" as AgentFramework,
        label: "Strands (Experimental)",
        hint: "Only Bedrock & OpenAI - AWS-native framework",
      },
      {
        value: "skip",
        label: "Skip (keep current)",
        hint: currentFramework === "pi" ? "Pi" : "Strands",
      },
    ],
    initialValue: currentFramework,
  });

  if (choice === "skip") {
    return undefined;
  }

  return choice;
}

