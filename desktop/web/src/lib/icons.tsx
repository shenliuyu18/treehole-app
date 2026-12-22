import {
  ArrowLeft,
  Bell,
  Eye,
  Flame,
  GraduationCap,
  Home,
  MessageCircle,
  Pencil,
  Search,
  Send,
  ThumbsUp,
  User,
} from 'lucide-react';

type P = { size?: number; color?: string };

function wrap(C: typeof Home) {
  return function Icon({ size = 20, color = 'currentColor' }: P) {
    return <C size={size} color={color} strokeWidth={1.8} />;
  };
}

export const IconHome = wrap(Home);
export const IconFlame = wrap(Flame);
export const IconSearch = wrap(Search);
export const IconBell = wrap(Bell);
export const IconUser = wrap(User);
export const IconEye = wrap(Eye);
export const IconLike = wrap(ThumbsUp);
export const IconChat = wrap(MessageCircle);
export const IconSend = wrap(Send);
export const IconPencil = wrap(Pencil);
export const IconBack = wrap(ArrowLeft);
export const IconSchool = wrap(GraduationCap);
