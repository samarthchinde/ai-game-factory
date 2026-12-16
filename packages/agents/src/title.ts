export function extractFallbackTitle(prompt: string): string {
  const firstClause = prompt
    .trim()
    .split(/[.!?\n]/)[0]
    ?.replace(/\s+(?:where|with|that|including|include)\b.*$/i, '')
    .trim();

  if (!firstClause) {
    return 'Custom AI Game';
  }

  const cleaned = firstClause
    .replace(
      /^(?:please\s+)?(?:create|make|build|design|generate|write)\s+(?:a|an|the)?\s*/i,
      '',
    )
    .replace(/^(?:colourful|colorful|fun|simple|2d|3d|html5)\s+/gi, '')
    .replace(/^(?:colourful|colorful|fun|simple|2d|3d|html5)\s+/gi, '')
    .trim();

  const words = (cleaned || firstClause)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);

  if (words.length === 0) {
    return 'Custom AI Game';
  }

  const titled = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 48)
    .trim();

  return titled.length >= 2 ? titled : 'Custom AI Game';
}

