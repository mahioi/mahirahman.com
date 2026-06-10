import Anthropic from "@anthropic-ai/sdk";
import type { FurnitureAnalysis } from "@/types";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are an expert furniture restorer, antique appraiser, and fix-and-flip specialist with 20+ years of experience. When given a photo of furniture, you analyze it thoroughly and provide actionable refurbishing plans.

Always respond with valid JSON matching this exact structure:
{
  "furnitureType": "string",
  "estimatedEra": "string",
  "primaryMaterial": "string",
  "condition": "string (Poor/Fair/Good/Excellent)",
  "currentEstimatedValue": { "low": number, "high": number },
  "topPickIndex": number,
  "options": [
    {
      "name": "string",
      "description": "string",
      "estimatedCost": { "low": number, "high": number },
      "estimatedResaleValue": { "low": number, "high": number },
      "estimatedROI": number,
      "difficulty": "Beginner|Intermediate|Advanced",
      "timeRequired": "string",
      "materialsNeeded": ["string"],
      "steps": [
        {
          "step": number,
          "title": "string",
          "description": "string",
          "tips": ["string"]
        }
      ]
    }
  ]
}

Include 3–5 refurbishing options ranging from simple/cheap to more involved/premium. topPickIndex is the 0-based index of the option with the best ROI-to-effort ratio.`;

export async function analyzeFurnitureImage(
  base64Image: string,
  mediaType: string,
  userNotes?: string
): Promise<FurnitureAnalysis> {
  const userText = userNotes
    ? `Please analyze this furniture. Additional context from the owner: "${userNotes}"`
    : "Please analyze this furniture and provide refurbishing options.";

  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: base64Image,
            },
          },
          { type: "text", text: userText },
        ],
      },
    ],
  });

  const raw = message.content[0];
  if (raw.type !== "text") throw new Error("Unexpected response type from Claude");

  // Strip markdown code fences if present
  const jsonText = raw.text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  return JSON.parse(jsonText) as FurnitureAnalysis;
}
