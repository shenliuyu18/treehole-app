/**
 * Bare-URL auto-linking for post/thread bodies.
 *
 * Bodies are rendered as Markdown on both platforms (react-native-markdown-
 * display on mobile, react-markdown in the desktop shim), and neither
 * autolinks bare URLs, so plain `https://…` text used to be dead text.
 * `linkifyMarkdown` rewrites bare URLs into Markdown links before rendering;
 * the renderers then open them in the system browser. Code spans/blocks,
 * existing Markdown links/images and `<https://…>` autolinks are left
 * untouched, and only http(s)/www. URLs are recognized.
 */

// Segments that must not be rewritten: fenced code, inline code, existing
// Markdown links/images `[text](href)` / `![alt](src)`, and autolinks.
const PROTECTED_RE =
  /(```[\s\S]*?(?:```|$)|`[^`\n]*`|!?\[[^\]\n]*\]\([^)\n]*\)|<https?:\/\/[^>\s]+>)/g;

// Bare URL. Stops at whitespace, quotes, angle brackets, CJK ideographs and
// fullwidth punctuation so a URL glued to Chinese prose (`https://a.com看看`)
// does not swallow the sentence.
const URL_RE =
  /\b(?:https?:\/\/|www\.)[^\s<>"'`\u3400-\u9fff\uf900-\ufaff，。；：、！？）】」』…—·]+/g;

const TRAILING_PUNCT = /[.,;:!?]+$/;

function trimUrlTail(url: string): string {
  let out = url.replace(TRAILING_PUNCT, '');
  // Drop closing brackets that have no matching opener inside the URL,
  // e.g. `(see https://a.com/x)` — but keep balanced pairs like Wikipedia's.
  for (const [open, close] of [
    ['(', ')'],
    ['[', ']'],
    ['{', '}'],
  ] as const) {
    while (out.endsWith(close)) {
      const opens = out.split(open).length - 1;
      const closes = out.split(close).length - 1;
      if (closes <= opens) break;
      out = out.slice(0, -1).replace(TRAILING_PUNCT, '');
    }
  }
  return out;
}

/** Display text for a link: long URLs are middle-truncated, href stays full. */
export function urlDisplayText(url: string, maxLength = 48): string {
  if (url.length <= maxLength) return url;
  const head = Math.ceil((maxLength - 1) * 0.68);
  const tail = maxLength - 1 - head;
  return `${url.slice(0, head)}…${url.slice(url.length - tail)}`;
}

function toMarkdownLink(rawUrl: string): string {
  const href = rawUrl.startsWith('www.') ? `https://${rawUrl}` : rawUrl;
  const display = urlDisplayText(rawUrl).replace(/([[\]])/g, '\\$1');
  const dest = href.replace(/\(/g, '%28').replace(/\)/g, '%29');
  return `[${display}](${dest})`;
}

function linkifyPlainText(text: string): string {
  return text.replace(URL_RE, (match) => {
    const url = trimUrlTail(match);
    if (!url || url === 'www.') return match;
    // Require something after the scheme/host dot so `https://` alone or
    // `www.` at a sentence end does not become a link.
    const rest = url.replace(/^https?:\/\//, '').replace(/^www\./, '');
    if (!rest || !rest.includes('.')) return match;
    return toMarkdownLink(url) + match.slice(url.length);
  });
}

export function linkifyMarkdown(content: string): string {
  if (!content || (!content.includes('http') && !content.includes('www.'))) return content;
  return content
    .split(PROTECTED_RE)
    .map((segment, i) => (i % 2 === 1 ? segment : linkifyPlainText(segment)))
    .join('');
}

/** Only web/mail links may be opened from user content. */
export function isOpenableUrl(url: string): boolean {
  return /^(?:https?|mailto):/i.test(url.trim());
}
