export function nextCodeSuggestion(codes: readonly string[], prefix: string): string {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const suffixPattern = new RegExp(`^${escapedPrefix}-(\\d+)$`, 'i');
  const highest = codes.reduce((currentHighest, code) => {
    const match = suffixPattern.exec(code.trim());
    return match ? Math.max(currentHighest, Number(match[1])) : currentHighest;
  }, 0);

  return `${prefix}-${String(highest + 1).padStart(4, '0')}`;
}
