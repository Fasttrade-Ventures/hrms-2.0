export const symbols = [
  "Handshake",
  "Star",
  "Lightbulb",
  "Rocket",
  "HandHeart",
  "Goal",
  "Crown",
  "Headset",
] as const;
export const reportReasons = ["Sensitive information", "Inappropriate language", "Spam"] as const;
export type Badge = { id: string; name: string; icon: (typeof symbols)[number] };
export type Person = { id: string; name: string; department: string; number: string };
export type RecognitionPost = {
  id: string;
  author: { id: string; name: string };
  recipients: { id: string; name: string }[];
  badgeId: string | null;
  body: string;
  createdAt: string;
  manager: boolean;
  isPublic: boolean;
  likes: number;
  liked: boolean;
  reported: boolean;
  reasons: string[];
};
export type RecognitionTab = "wall" | "received" | "sent" | "team" | "settings" | "reports";
export type RecognitionData = {
  portal: "employee" | "manager" | "hr";
  tab: RecognitionTab;
  wall: boolean;
  viewer: Person | null;
  badges: Badge[];
  colleagues: Person[];
  posts: RecognitionPost[];
  page: number;
  hasMore: boolean;
  filter: string;
  noteId: string;
  monthLabel: string;
  timeZone: string;
  received: number;
  sent: number;
  collection: { badgeId: string; count: number }[];
  team: (Person & { lastAt: string | null; thisMonth: boolean })[];
  reportCount: number;
};
export type RecognitionCommand =
  | { type: "send"; to: string[]; badgeId: string; body: string; isPublic: boolean }
  | { type: "react"; id: string; liked: boolean }
  | { type: "report"; id: string; reason: string }
  | { type: "moderate"; id: string; remove: boolean }
  | { type: "wall"; enabled: boolean }
  | { type: "badge"; id?: string; name: string; icon: string };
export type RecognitionResult = { error?: string; success?: string };
export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
}
