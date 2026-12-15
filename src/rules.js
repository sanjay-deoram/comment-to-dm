import { DAY, validId } from './instagram.js';
import { matches, normalize, privateMessage } from '../public/match.js';

export function validate(rule) {
  if (!validId(rule?.media)) return 'Choose a post or enter its numeric Instagram media ID.';
  if (typeof rule.enabled !== 'boolean') return 'Choose an automation status.';
  if (rule.includeRecent && (rule.includeRecent !== true || rule.create !== true || !rule.enabled)) {
    return 'Recent comments can only be included when creating an active automation.';
  }
  for (const [field, limit] of Object.entries({ title: 80, keyword: 64, message: 900, url: 1000, reply: 300 })) {
    if (typeof rule[field] !== 'string' || rule[field].length > limit) return `Invalid ${field}.`;
    rule[field] = rule[field].trim();
  }
  if (!rule.title || !normalize(rule.keyword)) return 'Add a name and a keyword containing letters or numbers.';
  if (normalize(rule.keyword) !== rule.keyword.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ')) {
    return 'Keep symbols and punctuation off the ends of the keyword.';
  }
  if (!URL.canParse(rule.url) || new URL(rule.url).protocol !== 'https:' || /\s/.test(rule.url)) {
    return 'Enter a full HTTPS resource link without spaces.';
  }
  if (new TextEncoder().encode(privateMessage(rule)).length > 1000) return 'Shorten the private message or link to fit 1,000 bytes.';
}

export function eligible(owner, rule, comment, now) {
  if (!rule?.enabled || rule.media !== comment.media || !validId(comment.id)) return false;
  if (comment.hidden || comment.parent_id || !validId(comment.from?.id)) return false;
  if ([owner.id, owner.scopedId].includes(comment.from.id) ||
      comment.from.username?.toLowerCase() === owner.username.toLowerCase()) return false;
  return Number.isFinite(comment.at) && comment.at >= rule.since && comment.at > now - 7 * DAY &&
    comment.at <= now + 60_000 && matches(rule.keyword, comment.text);
}

export const demoPosts = [
  ['Typography essentials', 'typography'], ['Building a color palette', 'color'],
  ['Layout & grids', 'grids'], ['Brand identity basics', 'branding'],
  ['Designing with motion', 'motion'], ['A guide to icons', 'icons'],
  ['Comment “link” for my Figma starter kit', 'figma'],
  ['Sketching a wireframe', 'wireframes'],
].map(([title, slug], index) => ({
  media: String(18001 + index), title, type: 'Reel', url: `https://example.com/${slug}`,
  date: new Date(Date.UTC(2026, 11 - index, 5, 12)).toISOString(),
  keyword: 'design', message: `Here’s your playbook for “${title}”. Enjoy!`,
  reply: 'Sent! Check your DMs and message requests.', enabled: true,
}));
