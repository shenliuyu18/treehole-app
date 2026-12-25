import React, { useMemo } from 'react';
import Markdown from 'react-native-markdown-display';
import { useTheme } from '../store/prefs';
import { isOpenableUrl, linkifyMarkdown } from '../utils/links';

export function MarkdownView({ content }: { content: string }) {
  const { colors } = useTheme();
  const styles = useMemo(
    () => ({
      body: { color: colors.text, fontSize: 15, lineHeight: 22 },
      paragraph: { marginTop: 0, marginBottom: 8 },
      heading1: { color: colors.text, fontSize: 20, fontWeight: '700' as const, marginBottom: 6 },
      heading2: { color: colors.text, fontSize: 18, fontWeight: '700' as const, marginBottom: 6 },
      heading3: { color: colors.text, fontSize: 16, fontWeight: '700' as const, marginBottom: 6 },
      strong: { fontWeight: '700' as const, color: colors.text },
      em: { fontStyle: 'italic' as const, color: colors.text },
      link: { color: colors.primary },
      blockquote: {
        backgroundColor: colors.inputBg,
        borderLeftWidth: 3,
        borderLeftColor: colors.primary,
        paddingHorizontal: 10,
        paddingVertical: 6,
        marginVertical: 4,
        marginLeft: 0,
      },
      code_inline: {
        backgroundColor: colors.badgeBg,
        color: colors.text,
        paddingHorizontal: 4,
        borderRadius: 4,
        fontSize: 13,
      },
      code_block: {
        backgroundColor: colors.inputBg,
        color: colors.text,
        padding: 10,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        fontSize: 13,
      },
      fence: {
        backgroundColor: colors.inputBg,
        color: colors.text,
        padding: 10,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        fontSize: 13,
      },
      bullet_list: { marginBottom: 6 },
      ordered_list: { marginBottom: 6 },
      hr: { backgroundColor: colors.cardBorder },
    }),
    [colors],
  );
  // Bare URLs become links (opened in the system browser by the renderer);
  // only http(s)/mailto may open from user content. Quote blocks are plain
  // text outside this component, so floor-jump taps never conflict.
  return (
    <Markdown style={styles} onLinkPress={(url) => isOpenableUrl(url)}>
      {linkifyMarkdown(content || '')}
    </Markdown>
  );
}
