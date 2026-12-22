import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  Flag,
  Flame,
  GraduationCap,
  Hash,
  Home,
  Layers,
  Link2,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  Star,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  X,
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
export const IconBellRing = wrap(BellRing);
export const IconUser = wrap(User);
export const IconEye = wrap(Eye);
export const IconLike = wrap(ThumbsUp);
export const IconHate = wrap(ThumbsDown);
export const IconChat = wrap(MessageCircle);
export const IconSend = wrap(Send);
export const IconPencil = wrap(Pencil);
export const IconBack = wrap(ArrowLeft);
export const IconSchool = wrap(GraduationCap);
export const IconStar = wrap(Star);
export const IconFlag = wrap(Flag);
export const IconTrash = wrap(Trash2);
export const IconLink = wrap(Link2);
export const IconCopy = wrap(Copy);
export const IconQuote = wrap(Quote);
export const IconChevronLeft = wrap(ChevronLeft);
export const IconChevronRight = wrap(ChevronRight);
export const IconChevronUp = wrap(ChevronUp);
export const IconChevronDown = wrap(ChevronDown);
export const IconPlus = wrap(Plus);
export const IconCheck = wrap(Check);
export const IconX = wrap(X);
export const IconRefresh = wrap(RefreshCw);
export const IconSettings = wrap(Settings);
export const IconLogOut = wrap(LogOut);
export const IconHash = wrap(Hash);
export const IconLayers = wrap(Layers);
export const IconShield = wrap(Shield);
export const IconSun = wrap(Sun);
export const IconMoon = wrap(Moon);
export const IconMonitor = wrap(Monitor);
