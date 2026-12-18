import type { ImageSourcePropType } from 'react-native';
import turtleDispatcher from '../../assets/agents/turtle-dispatcher.webp';
import turtleTutor from '../../assets/agents/turtle-tutor.webp';
import turtleExaminer from '../../assets/agents/turtle-examiner.webp';
import turtleDesigner from '../../assets/agents/turtle-designer.webp';
import turtleResearcher from '../../assets/agents/turtle-researcher.webp';
import turtleFixer from '../../assets/agents/turtle-fixer.webp';

const AVATAR_IMAGES: Record<string, ImageSourcePropType> = {
  'turtle-dispatcher': turtleDispatcher,
  'turtle-tutor': turtleTutor,
  'turtle-examiner': turtleExaminer,
  'turtle-designer': turtleDesigner,
  'turtle-researcher': turtleResearcher,
  'turtle-fixer': turtleFixer,
  turtle: turtleTutor,
};

export const DEFAULT_GROUP_AVATAR_IDS = [
  'turtle-dispatcher',
  'turtle-tutor',
  'turtle-examiner',
  'turtle-designer',
];

export function avatarImageSource(avatarId?: string | null): ImageSourcePropType | null {
  if (!avatarId) return null;
  return AVATAR_IMAGES[avatarId] ?? null;
}