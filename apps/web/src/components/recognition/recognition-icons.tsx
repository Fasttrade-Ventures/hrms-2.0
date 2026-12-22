import type { Badge, Person } from "@/lib/recognition/types";

const art: Record<Badge["icon"], [string, string, string]> = {
  Handshake: [
    "#e4f2e8",
    "#226544",
    "M2 8l5-4 5 2 5-2 5 4-2 7-6 5-4-1-6-5z M12 6l-4 5q1 2 5-1l6 6m-9 0 3 3m0-5 3 3",
  ],
  Star: ["#fff2d6", "#a16207", "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"],
  Lightbulb: [
    "#f0eafe",
    "#7450ae",
    "M9 17c0-4-4-4-4-9a7 7 0 0114 0c0 5-4 5-4 9zM10 21h4m-2-4v-6l2-2m-2 2-2-2",
  ],
  Rocket: [
    "#e5effd",
    "#365fa1",
    "M7 13Q10 3 21 3q0 10-10 14zM8 10H3l4-4h4m3 10v5l4-4v-4M7 17l-4 4M15 9a1 1 0 102 0 1 1 0 10-2 0",
  ],
  HandHeart: [
    "#fce7ee",
    "#a04460",
    "M14 12l-5-5a3 3 0 015-4 3 3 0 015 4zM2 14h7l5 2-1 2 7-3q3 0 1 3l-8 4-11-3m5-2 6 1",
  ],
  Goal: ["#e1f4f4", "#237375", "M21 12a9 9 0 11-9-9M17 12a5 5 0 11-5-5m0 5 9-9m-5 1v4h4"],
  Crown: ["#fff2d6", "#9c6310", "M3 6l5 5 4-8 4 8 5-5-2 11H5zM6 21h12"],
  Headset: ["#e8ebfc", "#4d58a2", "M3 14v-3a9 9 0 0118 0v5q0 5-8 5M3 11h4v6H3zM17 11h4v6h-4z"],
};
const shape = {
  display: "inline-grid",
  placeItems: "center",
  width: 40,
  height: 40,
  flexShrink: 0,
};
export function BadgeIcon({ icon }: { icon: Badge["icon"] }) {
  const [background, color, d] = art[icon];
  return (
    <span aria-hidden style={{ ...shape, background, color, borderRadius: 12 }}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={d} />
      </svg>
    </span>
  );
}
export function PersonAvatar({ person }: { person: Pick<Person, "name" | "id"> }) {
  const [background, color] = Object.values(art)[person.id.charCodeAt(0) % 8]!;
  const words = person.name.trim().split(/\s+/);
  return (
    <span
      aria-hidden
      style={{ ...shape, background, color, borderRadius: "50%", fontSize: 14, fontWeight: 600 }}
    >
      {(words[0]?.[0] ?? "").toUpperCase()}
      {words.length > 1 ? words.at(-1)?.[0]?.toUpperCase() : ""}
    </span>
  );
}
