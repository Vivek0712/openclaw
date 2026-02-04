/**
 * Tool Adapter: Pi → Strands
 * 
 * Converts pi-agent tools to Strands-compatible tools.
 */

import type { Tool } from "@strands-agents/sdk-typescript";
import type { AnyAgentTool } from "@mariozechner/pi-agent-core";
import { z } from "zod";
import { Value, Type } from "@sinclair/typebox";

/**
 * Adapt a Pi tool to a Strands tool
 * Uses the tool() helper function which is the recommended way to create tools in Strands
 */
export async function adaptPiToolToStrands(piTool: AnyAgentTool): Promise<Tool | null> {
  // Extract tool definition from Pi tool
  const toolDef = piTool.definition;
  
  if (!toolDef) {
    return null;
  }
  
  // Convert TypeBox schema to Zod schema
  const zodSchema = convertTypeBoxToZod(toolDef.inputSchema, toolDef.name);
  
  // Dynamically import tool() helper from Strands SDK
  let toolHelper: any;
  try {
    const sdk = await import("@strands-agents/sdk");
    toolHelper = sdk.tool;
  } catch (error) {
    throw new Error(
      `Failed to import tool() helper from Strands SDK: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  
  // Create Strands tool using tool() helper
  // This is the recommended way to create tools in Strands TypeScript SDK
  return toolHelper({
    name: toolDef.name,
    description: toolDef.description || "",
    inputSchema: zodSchema,
    callback: async (args: unknown, context?: any) => {
      // Execute the Pi tool
      // Pi tools use execute(toolCallId, args, signal, onPartialResult)
      const result = await piTool.execute("", args as Record<string, unknown>);
      
      // Convert Pi tool result to Strands format if needed
      // Pi tools return AgentToolResult with content array
      if (result && typeof result === "object" && "content" in result) {
        const piResult = result as { content?: Array<{ type?: string; text?: string }> };
        if (piResult.content && Array.isArray(piResult.content)) {
          // Extract text from content blocks
          const textParts = piResult.content
            .filter((c) => c.type === "text" && c.text)
            .map((c) => c.text);
          if (textParts.length > 0) {
            return textParts.join("\n");
          }
        }
      }
      
      // Fallback: convert to string
      return String(result);
    },
  });
}

/**
 * Convert TypeBox schema to Zod schema
 * TypeBox schemas serialize to JSON Schema format which we can inspect
 */
function convertTypeBoxToZod(typeBoxSchema: unknown, toolName?: string): z.ZodTypeAny {
  try {
    // TypeBox schemas can be serialized to JSON Schema
    // Try to get the JSON Schema structure - TypeBox schemas may need to be serialized
    let schema: {
      type?: string;
      properties?: Record<string, unknown>;
      required?: string[];
      [key: string]: unknown;
    };
    
    // Try direct access first (TypeBox schemas may expose structure directly)
    if (typeof typeBoxSchema === "object" && typeBoxSchema !== null) {
      const direct = typeBoxSchema as {
        type?: string;
        properties?: Record<string, unknown>;
        required?: string[];
        [key: string]: unknown;
      };
      
      // If it has properties or type, use it directly
      if (direct.properties || direct.type) {
        schema = direct;
      } else {
        // Try to serialize using TypeBox's Value.Create to get JSON Schema
        try {
          const jsonSchema = Value.Create(typeBoxSchema);
          schema = jsonSchema as typeof schema;
        } catch {
          // Fallback to treating as object
          schema = direct;
        }
      }
    } else {
      schema = {} as typeof schema;
    }
    
    // Handle object schemas (most common for tools)
    // Check if it's an object schema by looking for properties or type === "object"
    if (schema.properties || schema.type === "object") {
      const zodObject: Record<string, z.ZodTypeAny> = {};
      const required = new Set(schema.required || []);
      
      if (schema.properties) {
        for (const [key, prop] of Object.entries(schema.properties)) {
          const propSchema = prop as {
            type?: string;
            enum?: unknown[];
            items?: unknown;
            [key: string]: unknown;
          };
          
          let zodType: z.ZodTypeAny;
          
          if (propSchema.type === "string") {
            if (propSchema.enum && Array.isArray(propSchema.enum) && propSchema.enum.length > 0) {
              // Convert enum to Zod enum - ensure tuple type
              const enumValues = propSchema.enum as string[];
              zodType = z.enum([enumValues[0], ...enumValues.slice(1)] as [string, ...string[]]);
            } else {
              zodType = z.string();
            }
          } else if (propSchema.type === "number") {
            zodType = z.number();
          } else if (propSchema.type === "boolean") {
            zodType = z.boolean();
          } else if (propSchema.type === "array") {
            // Handle array types
            if (propSchema.items) {
              const itemSchema = propSchema.items as { type?: string };
              if (itemSchema.type === "string") {
                zodType = z.array(z.string());
              } else if (itemSchema.type === "number") {
                zodType = z.array(z.number());
              } else {
                zodType = z.array(z.unknown());
              }
            } else {
              zodType = z.array(z.unknown());
            }
          } else if (propSchema.type === "object") {
            zodType = z.record(z.unknown());
          } else {
            zodType = z.unknown();
          }
          
          // Make optional if not in required array
          if (!required.has(key)) {
            zodType = zodType.optional();
          }
          
          zodObject[key] = zodType;
        }
      }
      
      return z.object(zodObject);
    }
    
    // Fallback for non-object schemas
    if (schema.type === "string") {
      return z.string();
    } else if (schema.type === "number") {
      return z.number();
    } else if (schema.type === "boolean") {
      return z.boolean();
    } else if (schema.type === "array") {
      return z.array(z.unknown());
    }
    
    // Ultimate fallback: return a permissive object schema
    return z.record(z.unknown());
  } catch (error) {
    // If conversion fails, return a permissive schema
    console.warn(`Failed to convert TypeBox schema to Zod for tool ${toolName}:`, error);
    return z.record(z.unknown());
  }
}

