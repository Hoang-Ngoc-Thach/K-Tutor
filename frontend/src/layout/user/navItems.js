import {
  ClipboardList,
  CloudRain,
  Flame,
  Home,
  LayoutGrid,
  Layers,
  PenLine,
} from "lucide-react";

// Nguồn duy nhất cho sidebar và tiêu đề header của khu vực user.
export const USER_NAV_ITEMS = [
  { to: "/", label: "Trang chủ", icon: Home, end: true },
  { to: "/topics", label: "Chủ đề từ vựng", icon: LayoutGrid },
  { to: "/review", label: "Ôn tập từ vựng", icon: CloudRain },
  { to: "/my-flashcards", label: "Flashcard của tôi", icon: Layers },
  { to: "/streak", label: "Ôn tập giữ chuỗi", icon: Flame },
  { to: "/topik", label: "Luyện đề TOPIK", icon: ClipboardList },
  { to: "/topik/writing", label: "Luyá»‡n viáº¿t 53/54", icon: PenLine },
];
