import React from 'react';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';

export type AppIconName =
  | 'flame'
  | 'seed'
  | 'heart'
  | 'heart-outline'
  | 'shield'
  | 'crown'
  | 'lock'
  | 'check'
  | 'chest'
  | 'book'
  | 'scroll'
  | 'compass'
  | 'trophy'
  | 'target'
  | 'user'
  | 'bell'
  | 'settings'
  | 'offline'
  | 'online'
  | 'arrow-up'
  | 'arrow-down'
  | 'sparkles'
  | 'search'
  | 'layers'
  | 'archive'
  | 'jump';

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
}

export const AppIcon: React.FC<AppIconProps> = ({ name, size = 20, color = '#1B231E' }) => {
  switch (name) {
    case 'flame':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 2C9.5 6 6 8.8 6 13.2C6 17.5 8.7 21 12 21C15.3 21 18 17.5 18 13.2C18 10.6 16.9 8.4 15.2 6.8C15 8.8 14 10 12.8 10.4C13.4 8 13.1 4.6 12 2Z"
            fill={color}
          />
        </Svg>
      );
    case 'seed':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3C7.5 7 6 11.5 6 15C6 18.6 8.7 21 12 21C15.3 21 18 18.6 18 15C18 11.5 16.5 7 12 3Z"
            fill={color}
          />
          <Path d="M12 7V18" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" />
        </Svg>
      );
    case 'heart':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 20.5L4.4 13.1C2.5 11.2 2.5 8.1 4.4 6.2C6.3 4.3 9.4 4.3 11.3 6.2L12 6.9L12.7 6.2C14.6 4.3 17.7 4.3 19.6 6.2C21.5 8.1 21.5 11.2 19.6 13.1L12 20.5Z"
            fill={color}
          />
        </Svg>
      );
    case 'heart-outline':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 20.5L4.4 13.1C2.5 11.2 2.5 8.1 4.4 6.2C6.3 4.3 9.4 4.3 11.3 6.2L12 6.9L12.7 6.2C14.6 4.3 17.7 4.3 19.6 6.2C21.5 8.1 21.5 11.2 19.6 13.1L12 20.5Z"
            stroke={color}
            strokeWidth={2}
          />
        </Svg>
      );
    case 'shield':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3L4 6.5V12C4 16.8 7.4 20.6 12 22C16.6 20.6 20 16.8 20 12V6.5L12 3Z"
            fill={color}
          />
        </Svg>
      );
    case 'crown':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polygon points="3,18 5,8 9.5,12.5 12,5 14.5,12.5 19,8 21,18" fill={color} />
          <Rect x="4" y="19" width="16" height="2.2" rx="1" fill={color} />
        </Svg>
      );
    case 'lock':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7 10V8C7 5.2 9.2 3 12 3C14.8 3 17 5.2 17 8V10"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Rect x="5" y="10" width="14" height="11" rx="2.5" fill={color} />
        </Svg>
      );
    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 12.5L9.5 17L19 7.5"
            stroke={color}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'chest':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="7" width="18" height="13" rx="2.5" fill={color} />
          <Path d="M3 12H21" stroke="#FFFFFF" strokeWidth={1.8} />
          <Rect x="10" y="10" width="4" height="4" rx="1" fill="#FFFFFF" />
        </Svg>
      );
    case 'book':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 5.5C4 4.4 4.9 3.5 6 3.5H19V19.5H6C4.9 19.5 4 18.6 4 17.5V5.5Z"
            stroke={color}
            strokeWidth={2}
          />
          <Path d="M8 3.5V19.5" stroke={color} strokeWidth={2} />
        </Svg>
      );
    case 'scroll':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="5" y="4" width="14" height="16" rx="2" stroke={color} strokeWidth={2} />
          <Path d="M8 9H16M8 13H16M8 17H13" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'compass':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
          <Polygon points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5" fill={color} />
        </Svg>
      );
    case 'trophy':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z"
            fill={color}
          />
          <Path d="M12 15V19M8 20H16" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      );
    case 'target':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
          <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth={2} />
          <Circle cx="12" cy="12" r="2" fill={color} />
        </Svg>
      );
    case 'user':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="8" r="4" fill={color} />
          <Path d="M4.5 20C5.5 16.5 8.4 14.5 12 14.5C15.6 14.5 18.5 16.5 19.5 20" fill={color} />
        </Svg>
      );
    case 'bell':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3C8.7 3 6.5 5.4 6.5 8.5V13.5L4.5 16.5H19.5L17.5 13.5V8.5C17.5 5.4 15.3 3 12 3Z"
            fill={color}
          />
          <Circle cx="12" cy="19" r="2" fill={color} />
        </Svg>
      );
    case 'settings':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="3.5" stroke={color} strokeWidth={2} />
          <Path
            d="M12 3V5.5M12 18.5V21M3 12H5.5M18.5 12H21M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'offline':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M4 9C8.5 5 15.5 5 20 9M7 13C9.8 10.6 14.2 10.6 17 13" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Circle cx="12" cy="17" r="1.8" fill={color} />
          <Path d="M4 4L20 20" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      );
    case 'online':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M4 9C8.5 5 15.5 5 20 9M7 13C9.8 10.6 14.2 10.6 17 13" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Circle cx="12" cy="17" r="2" fill={color} />
        </Svg>
      );
    case 'arrow-up':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M12 19V5M6 11L12 5L18 11" stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'arrow-down':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M12 5V19M6 13L12 19L18 13" stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'sparkles':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M12 3L13.8 8.2L19 10L13.8 11.8L12 17L10.2 11.8L5 10L10.2 8.2L12 3Z" fill={color} />
        </Svg>
      );
    case 'search':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="11" cy="11" r="6.5" stroke={color} strokeWidth={2.2} />
          <Path d="M16 16L20.5 20.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      );
    case 'layers':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polygon points="12,3 3,8 12,13 21,8" fill={color} />
          <Path d="M3 13L12 18L21 13" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M3 17.5L12 22L21 17.5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'archive':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="4" width="18" height="4.5" rx="1.2" fill={color} />
          <Path d="M5 9H19V19C19 20.1 18.1 21 17 21H7C5.9 21 5 20.1 5 19V9Z" stroke={color} strokeWidth={2} />
          <Path d="M9.5 13H14.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'jump':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M4 16C7 8 13 6 18 10" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          <Path d="M14 6.5L18.5 10.2L14 13.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
  }
};
