import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../../theme';

/** Smile icon used for the composer emoji entry. */
export function SmileIcon({ size = 27, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.1" stroke={color} strokeWidth={1.7} />
      <Circle cx="8.5" cy="10" r="1.05" fill={color} />
      <Circle cx="15.5" cy="10" r="1.05" fill={color} />
      <Path
        d="M7.9 14.1c1.05 1.55 2.42 2.3 4.1 2.3s3.05-.75 4.1-2.3"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Plus inside a circle frame for the composer "more" entry. */
export function PlusCircleIcon({ size = 27, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.1" stroke={color} strokeWidth={1.7} />
      <Path d="M12 7.7v8.6M7.7 12h8.6" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}

export function AlbumIcon({ size = 26, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3.2" y="4.6" width="17.6" height="14.8" rx="2.6" stroke={color} strokeWidth={1.6} />
      <Circle cx="8.3" cy="9.4" r="1.45" fill={color} />
      <Path
        d="M4.3 17.2l4.9-4.6a1.4 1.4 0 0 1 1.9 0l2.3 2.2 1.8-1.7a1.4 1.4 0 0 1 1.9 0l3.1 2.9"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CameraIcon({ size = 26, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.2 8.2h2.5l1.2-2h8.2l1.2 2h2.5a1.6 1.6 0 0 1 1.6 1.6v8.2a1.6 1.6 0 0 1-1.6 1.6H4.2a1.6 1.6 0 0 1-1.6-1.6v-8.2a1.6 1.6 0 0 1 1.6-1.6Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="13.2" r="3.3" stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

export function FileIcon({ size = 26, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.2 3.4h7.1l4.5 4.5v11.1a1.6 1.6 0 0 1-1.6 1.6H6.2a1.6 1.6 0 0 1-1.6-1.6V5a1.6 1.6 0 0 1 1.6-1.6Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path d="M13.1 3.6v4.5h4.5" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d="M8 12.4h6.2M8 15.8h4.6" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}