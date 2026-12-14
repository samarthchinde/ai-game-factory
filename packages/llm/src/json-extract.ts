export function stripThinkAndFences(raw: string): string {
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

export function extractFirstJsonValue(text: string): string | null {
  const startObj = text.indexOf('{');
  const startArr = text.indexOf('[');
  let start = -1;
  if (startObj !== -1 && startArr !== -1) {
    start = Math.min(startObj, startArr);
  } else {
    start = Math.max(startObj, startArr);
  }
  if (start === -1) return null;

  const openChar = text[start];
  const closeChar = openChar === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

export function repairJsonString(jsonStr: string): string {
  // Remove trailing commas before } or ]
  let fixed = jsonStr.replace(/,\s*([}\]])/g, '$1');
  // Replace smart quotes with straight quotes
  fixed = fixed.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  // If JSON.parse fails and string uses single-quoted keys/values, attempt safe conversion
  try {
    JSON.parse(fixed);
    return fixed;
  } catch {
    const singleToDouble = fixed.replace(
      /'([^'\\]*(?:\\.[^'\\]*)*)'/g,
      (_m, inner: string) => `"${inner.replace(/"/g, '\\"')}"`,
    );
    return singleToDouble;
  }
}

export function parseAndRepairJson(raw: string): unknown {
  const stripped = stripThinkAndFences(raw);
  const extracted = extractFirstJsonValue(stripped) ?? stripped;
  const repaired = repairJsonString(extracted);
  return JSON.parse(repaired);
}

