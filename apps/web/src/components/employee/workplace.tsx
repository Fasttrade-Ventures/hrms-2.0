import { Search } from "@/components/portal/product-icons";
import { workDateLabel } from "@/lib/employee/time-display";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import "./time-leave.css";
import "./workplace.css";

export { ChevronRight, CheckCircle2 as CheckCircle, FileText as FileCheck2, HeartPulse as Stethoscope } from "@/components/portal/product-icons";

function glyph(path: string) {
  return function Glyph() {
    return (
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    );
  };
}

export function workplaceDate(value?: string | null) {
  if (!value) return "—";
  const date = value.includes("T") ? orgLocalDateString(new Date(value)) : value;
  return workDateLabel(date, { day: "numeric", month: "short", year: "numeric" });
}

const paths = {
  folder: "M3 18V5h7l2 3h9v3H6l-3 8h16l3-8",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  upload: "M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5",
  cloud: "M6 17a5 5 0 1 1 0-10 6.5 6.5 0 0 1 12 2 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4",
  shield: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-5",
  pin: "m14 3 7 7M15 4l-6 5-4 1 9 9 1-4 5-6M9 15l-6 6",
  clip: "m20 11-9 9a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8",
  print: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1",
  back: "M21 12H3m7-7-7 7 7 7",
  forward: "M3 12h18m-7-7 7 7-7 7",
};

export const ArrowRight = glyph(paths.forward);
export const ShieldCheck = glyph(paths.shield);
export const BookOpen = glyph("M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14");
export const Laptop = glyph("M4 16V5h16v11M4 16h16l2 3H2z");
export const Monitor = glyph("M2 4h20v13H2zM12 17v4m-5 0h10");
export const Headphones = glyph("M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v6H3zM17 14h4v6h-4z");
export const KeyRound = glyph("M14 13a6 6 0 1 0-3-3l-9 9v3h4v-3h3v-2zM17 7h.1");
export const Package = glyph("M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4.5l9 5");
export const Smartphone = glyph("M6 2h12v20H6zM11 19h2");
export const ExternalLink = glyph("M12 5H4v15h15v-8M14 3h7v7M21 3 10 14");
export const Coffee = glyph("M3 9h14v7q0 5-5 5H8q-5 0-5-5zM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2");
export const Dumbbell = glyph("M4 7v10M7 5v14M17 5v14M20 7v10M7 12h10M2 12h2m16 0h2");
export const Glasses = glyph("M2 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0M14 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0M10 14q2-2 4 0M2 14l3-9h2M22 14l-3-9h-2");
export const GraduationCap = glyph("M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7");
export const ShoppingBag = glyph("M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4");
export const Ticket = glyph("M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2");

export function WorkplaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function WorkplaceSearch({ label, query, change }: {
  label: string; query: string; change: (value: string) => void;
}) {
  return (
    <label className="wp-search">
      <Search className="size-4" />
      <input aria-label={label} type="search" placeholder={label} value={query} onChange={e => change(e.target.value)} />
    </label>
  );
}
