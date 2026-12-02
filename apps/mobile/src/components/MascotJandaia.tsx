import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useAppStore } from '../state/app-store';

export type JandaiaExpression = 'neutral' | 'happy' | 'encouraging' | 'thinking';

interface MascotJandaiaProps {
  expression?: JandaiaExpression;
  speechTitle?: string;
  speechText?: string;
  claimBadge?: string;
  bnccBadge?: string;
  size?: number;
}

/**
 * Original SVG illustration of Jandaia (Aratinga jandaya) — archivist bird of Ceará with carnaúba hat and magnifying glass.
 */
export const MascotJandaia: React.FC<MascotJandaiaProps> = ({
  expression = 'neutral',
  speechTitle,
  speechText,
  claimBadge,
  bnccBadge,
  size = 76,
}) => {
  const { palette } = useAppStore();

  const renderEyes = () => {
    if (expression === 'happy') {
      return (
        <G>
          <Path d="M35 39C36.5 36.5 39.5 36.5 41 39" stroke="#1B231E" strokeWidth={2.2} strokeLinecap="round" fill="none" />
          <Path d="M51 39C52.5 36.5 55.5 36.5 57 39" stroke="#1B231E" strokeWidth={2.2} strokeLinecap="round" fill="none" />
        </G>
      );
    }
    if (expression === 'thinking') {
      return (
        <G>
          <Circle cx="38" cy="39" r="3.4" fill="#FFFFFF" />
          <Circle cx="39" cy="38" r="1.8" fill="#1B231E" />
          <Circle cx="54" cy="39" r="3.4" fill="#FFFFFF" />
          <Circle cx="55" cy="38" r="1.8" fill="#1B231E" />
          <Path d="M50 33L58 34" stroke="#7A4100" strokeWidth={2} strokeLinecap="round" />
        </G>
      );
    }
    if (expression === 'encouraging') {
      return (
        <G>
          <Circle cx="38" cy="40" r="3.3" fill="#FFFFFF" />
          <Circle cx="38.5" cy="40" r="1.8" fill="#1B231E" />
          <Circle cx="54" cy="40" r="3.3" fill="#FFFFFF" />
          <Circle cx="54.5" cy="40" r="1.8" fill="#1B231E" />
          <Path d="M34 35L41 34" stroke="#7A4100" strokeWidth={1.8} strokeLinecap="round" />
          <Path d="M51 34L58 35" stroke="#7A4100" strokeWidth={1.8} strokeLinecap="round" />
        </G>
      );
    }
    return (
      <G>
        <Circle cx="38" cy="39" r="3.5" fill="#FFFFFF" />
        <Circle cx="38.5" cy="39" r="1.9" fill="#1B231E" />
        <Circle cx="54" cy="39" r="3.5" fill="#FFFFFF" />
        <Circle cx="54.5" cy="39" r="1.9" fill="#1B231E" />
      </G>
    );
  };

  return (
    <View
      style={styles.container}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Jandaia (${expression}): ${speechTitle ?? ''} ${speechText ?? ''}`}
    >
      <View style={[styles.avatarWrap, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
          {/* Tail feathers */}
          <Path d="M30 70L18 89L33 84L38 72Z" fill="#0F5A3F" />
          <Path d="M36 71L30 91L43 84L44 72Z" fill="#167956" />

          {/* Body (vivid jandaia green wings + orange belly) */}
          <Ellipse cx="48" cy="63" rx="20" ry="21" fill="#167956" />
          <Ellipse cx="49" cy="64" rx="13" ry="16" fill="#F08A24" />

          {/* Wing detail */}
          <Path
            d="M29 53C24 62 28 73 37 76C39 67 38 56 29 53Z"
            fill="#1FA070"
          />

          {/* Archivist canvas satchel strap */}
          <Path d="M36 52L60 76" stroke="#8C6239" strokeWidth={3.5} strokeLinecap="round" />
          <Rect x="54" y="67" width="12" height="10" rx="2" fill="#A67B5B" />

          {/* Golden-orange head */}
          <Circle cx="47" cy="39" r="16.5" fill="#F7B731" />
          <Path
            d="M32 42C33 50 40 55 48 55C56 55 62 50 63 42C58 47 52 48 47 48C42 48 36 47 32 42Z"
            fill="#E66C19"
          />

          {/* Eyes */}
          {renderEyes()}

          {/* Curved parrot beak */}
          <Path
            d="M44 42C47 41 51 42 52 46C51 49 47 50 45 48C44 47 43 44 44 42Z"
            fill="#3B312B"
          />

          {/* Carnaúba straw hat */}
          <Ellipse cx="47" cy="24" rx="22" ry="4.5" fill="#DFC27D" stroke="#A68139" strokeWidth={1.4} />
          <Path
            d="M35 23C36 14 40 12 47 12C54 12 58 14 59 23Z"
            fill="#EBD399"
            stroke="#A68139"
            strokeWidth={1.4}
          />
          <Path d="M36 21H58" stroke="#167956" strokeWidth={2.5} />

          {/* Magnifying glass for thinking/researching */}
          {expression === 'thinking' && (
            <G>
              <Circle cx="72" cy="52" r="8" fill="#E3EFFA" stroke="#5C4033" strokeWidth={2.5} />
              <Path d="M66 58L60 66" stroke="#5C4033" strokeWidth={3} strokeLinecap="round" />
            </G>
          )}

          {/* Sparkles for happy celebration */}
          {expression === 'happy' && (
            <G>
              <Path d="M75 20L76.5 24.5L81 26L76.5 27.5L75 32L73.5 27.5L69 26L73.5 24.5L75 20Z" fill="#F7B731" />
              <Circle cx="22" cy="26" r="2.5" fill="#1FA070" />
            </G>
          )}
        </Svg>
      </View>

      {(speechTitle || speechText) && (
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          {(claimBadge || bnccBadge) && (
            <View style={styles.badgeRow}>
              {claimBadge ? (
                <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
                  <Text style={[styles.badgeText, { color: palette.primaryDark }]}>{claimBadge}</Text>
                </View>
              ) : null}
              {bnccBadge ? (
                <View style={[styles.badge, { backgroundColor: palette.infoSoft }]}>
                  <Text style={[styles.badgeText, { color: palette.info }]}>{bnccBadge}</Text>
                </View>
              ) : null}
            </View>
          )}
          {speechTitle ? (
            <Text style={[styles.speechTitle, { color: palette.text }]}>{speechTitle}</Text>
          ) : null}
          {speechText ? (
            <Text style={[styles.speechText, { color: palette.textSecondary }]}>{speechText}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bubble: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  speechTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  speechText: {
    fontSize: 13,
    lineHeight: 19,
  },
});
