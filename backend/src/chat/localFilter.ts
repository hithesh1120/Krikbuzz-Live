export interface LocalFilterResult {
  allowed: boolean;
  reason: string | null;
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '*': '',
};

function normalizeForMatch(text: string): string {
  const lowered = text.toLowerCase().replace(ZERO_WIDTH_RE, '');
  let mapped = '';
  for (const ch of lowered) {
    mapped += ch in LEET_MAP ? LEET_MAP[ch] : ch;
  }
  // Collapse 3+ repeated Latin chars (e.g. "fuuuuuck" -> "fuuck")
  return mapped.replace(/([a-z])\1{2,}/g, '$1$1');
}

function collapsePunctuationBetweenLetters(text: string): string {
  // Turns "f.u.c.k" or "f u c k" (single-letter runs) into "fuck" without joining normal words
  return text.replace(/\b(?:[a-z][\s._-]){2,}[a-z]\b/g, (match) =>
    match.replace(/[\s._-]/g, ''),
  );
}

// Severe profanity, slurs, harassment, and threats (token-bounded — avoids blocking normal cricket banter!)
const BLOCKED_LATIN_TOKENS: readonly string[] = [
  // English severe profanity & slurs
  'fuck', 'fucker', 'fucking', 'motherfucker', 'mf',
  'shithead', 'bitch', 'asshole', 'bastard', 'cunt', 'dickhead',
  'retard', 'nigger', 'faggot', 'whore', 'slut', 'rapist', 'rape',
  // Hindi transliterated severe abuse
  'madarchod', 'behenchod', 'bhenchod', 'chutiya', 'chutiye',
  'bhosdike', 'bsdk', 'harami', 'kamina', 'gandu', 'randi', 'mc', 'bc',
  // Telugu transliterated severe abuse
  'lanjakodaka', 'lanja', 'pooka', 'puka', 'modda', 'erripuka', 'dengu', 'bokka',
];

const BLOCKED_PHRASES: readonly RegExp[] = [
  /\b(kill|murder|stab|shoot)\s+(you|yourself|him|her|them|the\s+umpire)\b/i,
  /\bi\s+will\s+(hurt|beat|destroy)\s+you\b/i,
  /\bgo\s+die\b/i,
  /\bkys\b/i,
];

// Native Devanagari (Hindi) and Telugu severe abuse terms
const BLOCKED_NATIVE_TERMS: readonly string[] = [
  'मादरचोद',
  'बहनचोद',
  'चूतिया',
  'भोसड़ीके',
  'हरामी',
  'गांडू',
  'రండి',
  'లంజకొడకా',
  'లంజ',
  'పూక',
  'మొడ్డ',
  'ఎర్రిపూక',
];

const TOKEN_SET = new Set(BLOCKED_LATIN_TOKENS);

export function runLocalModerationFilter(rawText: string): LocalFilterResult {
  const normalized = normalizeForMatch(rawText);
  const deobfuscated = collapsePunctuationBetweenLetters(normalized);

  // Check native Hindi/Telugu terms directly on lowercased text
  const stripped = rawText.replace(ZERO_WIDTH_RE, '');
  for (const term of BLOCKED_NATIVE_TERMS) {
    if (stripped.includes(term)) {
      return {
        allowed: false,
        reason: 'Message rejected for abusive language. Keep chat respectful.',
      };
    }
  }

  // Check severe threat/self-harm phrases
  for (const pattern of BLOCKED_PHRASES) {
    if (pattern.test(normalized) || pattern.test(deobfuscated)) {
      return {
        allowed: false,
        reason: 'Message rejected for threatening or harmful content.',
      };
    }
  }

  // Token-bounded Latin check (prevents false positives like "shocking", "classic", "assault", "pass")
  const tokens = deobfuscated
    .split(/[^a-z]+/)
    .filter(Boolean);

  for (const token of tokens) {
    // Also strip double-letter stretching for matching (e.g. "fuuck" -> "fuck")
    const squeezed = token.replace(/([a-z])\1+/g, '$1');
    if (TOKEN_SET.has(token) || TOKEN_SET.has(squeezed)) {
      return {
        allowed: false,
        reason: 'Message rejected for abusive or profane language. Keep chat friendly!',
      };
    }
  }

  return { allowed: true, reason: null };
}
