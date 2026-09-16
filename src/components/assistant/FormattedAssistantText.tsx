import React, { useMemo } from 'react';
import { Text } from 'react-native';

interface FormattedAssistantTextProps {
  children: string;
  style?: any;
}

type Segment = { text: string; bold: boolean };

const parseBold = (value: string): Segment[] => {
  const parts = value.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).filter(Boolean);

  return parts.map((part) => {
    const starBold = part.startsWith('**') && part.endsWith('**');
    const underscoreBold = part.startsWith('__') && part.endsWith('__');
    return {
      text: starBold || underscoreBold ? part.slice(2, -2) : part,
      bold: starBold || underscoreBold,
    };
  });
};

/** Renders the small Markdown subset returned by the assistant without exposing markers. */
export const FormattedAssistantText: React.FC<FormattedAssistantTextProps> = ({
  children,
  style,
}) => {
  const segments = useMemo(() => parseBold(children), [children]);

  return (
    <Text selectable style={style}>
      {segments.map((segment, index) => (
        <Text key={`${index}-${segment.text.slice(0, 12)}`} style={segment.bold ? { fontWeight: '800' } : undefined}>
          {segment.text}
        </Text>
      ))}
    </Text>
  );
};
