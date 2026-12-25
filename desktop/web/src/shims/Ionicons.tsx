import glyphMap from './glyphmaps/Ionicons.json';
import { makeIconComponent } from './icons';

export const Ionicons = makeIconComponent('Ionicons', glyphMap as Record<string, number>);
export default Ionicons;
