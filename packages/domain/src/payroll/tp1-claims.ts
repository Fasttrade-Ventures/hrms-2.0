/** LHDN TP1 / TP3 optional reliefs with annual caps. SOCSO/EIS is applied separately by the PCB engine. */

export type Tp1ReliefItem = {
  key: string;
  label: string;
  /** Null means no published annual cap; the claimed amount is used. */
  cap: number | null;
};

const YA2026: Tp1ReliefItem[] = [
  { key: "parentsMedical", label: "Parents / grandparents medical, special needs and caregivers", cap: 8000 },
  { key: "disabledEquipment", label: "Basic supporting equipment for a disabled person", cap: 6000 },
  { key: "studyFees", label: "Study fees (self)", cap: 7000 },
  { key: "medical", label: "Medical expenses for self / spouse / child", cap: 10000 },
  { key: "lifestyle", label: "Lifestyle: books, computer, internet, courses", cap: 2500 },
  { key: "sports", label: "Sports equipment, facilities, gym", cap: 1000 },
  { key: "breastfeeding", label: "Breastfeeding equipment", cap: 1000 },
  { key: "childcare", label: "Child care / kindergarten fees", cap: 3000 },
  { key: "sspn", label: "SSPN net savings", cap: 8000 },
  { key: "alimony", label: "Alimony to former wife", cap: 4000 },
  { key: "lifeInsurance", label: "Life insurance / voluntary EPF", cap: 7000 },
  { key: "prs", label: "Private retirement scheme / deferred annuity", cap: 3000 },
  { key: "educationMedicalInsurance", label: "Education and medical insurance", cap: 4000 },
  { key: "evOrHousehold", label: "EV charging, food-waste machine, or household CCTV", cap: 2500 },
  { key: "housingLoanInterest", label: "First-home loan interest", cap: 7000 },
  { key: "domesticTourism", label: "Domestic tourism entrance fees", cap: 1000 },
];

const YA2027: Tp1ReliefItem[] = [
  { key: "parentsMedical", label: "Parents / grandparents medical, special needs and caregivers", cap: 8000 },
  { key: "disabledEquipment", label: "Basic supporting equipment for a disabled person", cap: 6000 },
  { key: "studyFees", label: "Study fees (self / spouse / child)", cap: 7000 },
  { key: "medical", label: "Health expenses for self / spouse / child", cap: 10000 },
  { key: "lifestyle", label: "Lifestyle: books, computer, internet, AI apps, courses", cap: 2500 },
  { key: "sports", label: "Sports equipment, facilities, gym", cap: 1000 },
  { key: "sportsFootwear", label: "Sports footwear", cap: 300 },
  { key: "childcare", label: "Child care / kindergarten fees", cap: 3000 },
  { key: "sspn", label: "SSPN net savings", cap: 8000 },
  { key: "alimony", label: "Alimony to former wife", cap: 4000 },
  { key: "lifeInsurance", label: "Life insurance / voluntary EPF", cap: 7000 },
  { key: "prs", label: "Private retirement scheme / deferred annuity", cap: 3000 },
  { key: "educationMedicalInsurance", label: "Education and medical insurance", cap: 4000 },
  { key: "evOrHousehold", label: "EV charging, food-waste machine, or household CCTV", cap: 2500 },
  { key: "housingLoanInterest", label: "First-home loan interest", cap: 7000 },
  { key: "domesticTourism", label: "Domestic tourism entrance fees", cap: 1000 },
];

export function tp1ReliefCatalog(asOf: string): Tp1ReliefItem[] {
  return Number(asOf.slice(0, 4)) >= 2027 ? YA2027 : YA2026;
}

export type Tp1ClaimMap = Record<string, number | undefined> & { otherReliefs?: number };

/** Sum of capped TP1/TP3 claims. `otherReliefs` is kept for profiles saved before itemised claims. */
export function sumTp1ReliefClaims(claims: Tp1ClaimMap | null | undefined, asOf: string): number {
  if (!claims) return 0;
  const catalog = tp1ReliefCatalog(asOf);
  let total = 0;
  let usedItem = false;
  for (const item of catalog) {
    const raw = Number(claims[item.key] ?? 0);
    if (!Number.isFinite(raw) || raw <= 0) continue;
    usedItem = true;
    total += item.cap == null ? raw : Math.min(raw, item.cap);
  }
  const legacy = Number(claims.otherReliefs ?? 0);
  if (!usedItem && Number.isFinite(legacy) && legacy > 0) return legacy;
  if (usedItem && Number.isFinite(legacy) && legacy > 0) total += legacy;
  return Math.round(total * 100) / 100;
}
