import React, { createContext, useContext } from 'react';
import ReactMarkdown from 'react-markdown';
import { toCss } from './style';
import { Linking } from './react-native';

const InPreContext = createContext(false);
const StyleMapContext = createContext<Record<string, Record<string, unknown>>>({});

function MdCode({ children: c, className }: { children?: React.ReactNode; className?: string }) {
  const inPre = useContext(InPreContext);
  const styles = useContext(StyleMapContext);
  if (inPre) return <code style={{ fontFamily: 'Consolas, monospace', background: 'none', padding: 0 }}>{c}</code>;
  return <code className={className} style={toCss(styles.code_inline, { fontFamily: 'Consolas, monospace' })}>{c}</code>;
}

export default function Markdown({
  style,
  children,
  onLinkPress,
}: {
  style?: Record<string, Record<string, unknown>>;
  children?: string;
  onLinkPress?: (url: string) => boolean;
}) {
  const s = style ?? {};
  return (
    <StyleMapContext.Provider value={s}>
      <div style={toCss(s.body, { fontFamily: 'inherit', fontSize: '15px', lineHeight: '22px' })}>
        <ReactMarkdown
          components={{
            p: ({ children: c }) => <p style={{ ...toCss(s.paragraph), margin: 0, marginBottom: (s.paragraph?.marginBottom as number | string | undefined) ?? 8, marginTop: 0 }}>{c}</p>,
            h1: ({ children: c }) => <h1 style={{ ...toCss(s.heading1), margin: 0, marginBottom: 6 }}>{c}</h1>,
            h2: ({ children: c }) => <h2 style={{ ...toCss(s.heading2), margin: 0, marginBottom: 6 }}>{c}</h2>,
            h3: ({ children: c }) => <h3 style={{ ...toCss(s.heading3), margin: 0, marginBottom: 6 }}>{c}</h3>,
            h4: ({ children: c }) => <h4 style={{ ...toCss(s.heading4 ?? s.heading3), margin: 0, marginBottom: 6 }}>{c}</h4>,
            strong: ({ children: c }) => <strong style={toCss(s.strong)}>{c}</strong>,
            em: ({ children: c }) => <em style={toCss(s.em)}>{c}</em>,
            a: ({ children: c, href }) => (
              <a
                href={href}
                style={{ ...toCss(s.link), textDecoration: 'underline', cursor: 'pointer' }}
                onClick={(e) => {
                  e.preventDefault();
                  // Shared MarkdownView guards schemes via onLinkPress
                  // (http/https/mailto only); bare URLs were linkified there.
                  if (href && (onLinkPress ? onLinkPress(href) : /^(?:https?|mailto):/i.test(href))) {
                    void Linking.openURL(href);
                  }
                }}
              >
                {c}
              </a>
            ),
            blockquote: ({ children: c }) => (
              <blockquote style={{ margin: 0, marginTop: 4, marginBottom: 4, ...toCss(s.blockquote) }}>{c}</blockquote>
            ),
            pre: ({ children: c }) => (
              <InPreContext.Provider value={true}>
                <pre style={{ margin: '6px 0', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'Consolas, monospace', ...toCss(s.code_block ?? s.fence) }}>{c}</pre>
              </InPreContext.Provider>
            ),
            code: MdCode,
            ul: ({ children: c }) => <ul style={{ margin: 0, marginBottom: 6, paddingLeft: 22, ...toCss(s.bullet_list) }}>{c}</ul>,
            ol: ({ children: c }) => <ol style={{ margin: 0, marginBottom: 6, paddingLeft: 22, ...toCss(s.ordered_list) }}>{c}</ol>,
            li: ({ children: c }) => <li style={{ margin: '2px 0' }}>{c}</li>,
            hr: () => <hr style={{ height: 1, border: 'none', margin: '10px 0', ...toCss(s.hr) }} />,
            img: ({ src, alt }) => <img src={src} alt={alt ?? ''} style={{ maxWidth: '100%', borderRadius: 6 }} />,
          }}
        >
          {children || ''}
        </ReactMarkdown>
      </div>
    </StyleMapContext.Provider>
  );
}
