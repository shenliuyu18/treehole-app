import glyphMap from './glyphmaps/MaterialCommunityIcons.json';
import { makeIconComponent } from './icons';

export const MaterialCommunityIcons = makeIconComponent('MaterialCommunityIcons', glyphMap as Record<string, number>);
export default MaterialCommunityIcons;
