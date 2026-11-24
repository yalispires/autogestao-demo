import {
  Info, Ban, Banknote, Bell, CircleCheck, CircleX, ClipboardList, Gauge, Hand, Landmark, Lock, LockOpen, MessageCircle, PartyPopper, Pencil, Receipt, Search, Send, SquarePen, ThumbsUp, Truck, UserRound, X, Zap, PenLine, BellPlus, BookOpen, Calendar, CalendarPlus, Car, ChartColumn, Circle, ClipboardCheck, FileSignature, FileText, Fuel,
  GraduationCap, House, Percent, Settings, ShoppingBag, SlidersHorizontal, Ticket, UserPlus, Users, Wallet, Wrench, TrendingUp, type LucideIcon,
} from "lucide-react";

const MAPA: Record<string, LucideIcon> = {
  info: Info, home: House, users: Users, "file-text": FileText, "user-plus": UserPlus, "shopping-bag": ShoppingBag, "graduation-cap": GraduationCap,
  ticket: Ticket, "file-signature": FileSignature, calendar: Calendar, "calendar-plus": CalendarPlus, car: Car, "clipboard-check": ClipboardCheck,
  wallet: Wallet, banknote: Banknote, percent: Percent, bell: Bell, "bell-plus": BellPlus, sliders: SlidersHorizontal, "bar-chart": ChartColumn, "trending-up": TrendingUp,
  lock: Lock, unlock: LockOpen, message: MessageCircle, thumbs: ThumbsUp, receipt: Receipt, pencil: Pencil, zap: Zap, landmark: Landmark, send: Send,
  pen: PenLine, ban: Ban, search: Search, "clipboard-list": ClipboardList, "square-pen": SquarePen, "check-circle": CircleCheck, "x-circle": CircleX,
  truck: Truck, gauge: Gauge, party: PartyPopper, hand: Hand, x: X, user: UserRound,
  settings: Settings, fuel: Fuel, wrench: Wrench, "book-open": BookOpen,
};

export function Icone({ nome, className = "h-5 w-5" }: { nome: string; className?: string }) {
  const C = MAPA[nome] ?? Circle;
  return <C className={className} aria-hidden />;
}
