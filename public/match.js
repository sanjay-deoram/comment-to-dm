// The preview and the Worker use the same comparison.
export function normalize(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/^[\p{P}\p{S}\s\uFE0F\u200D]+|[\p{P}\p{S}\s\uFE0F\u200D]+$/gu, '')
    .trim().replace(/\s+/gu, ' ');
}

export function matches(keyword, text) {
  return typeof text === 'string' && !!normalize(keyword) && normalize(keyword) === normalize(text);
}

export const privateMessage = rule => [rule.message.trim(), rule.url.trim()].filter(Boolean).join('\n');
