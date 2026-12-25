import { money, type Money } from "../money";
import type { PcbCategory } from "./pcb-mtd";

/** LHDN resident annual relief amounts (YA 2026; the individual relief D is RM12,000 from YA 2027). */
export const LHDN_ANNUAL_RELIEFS = {
  individual: 9000,
  disabledIndividual: 7000,
  spouseNotWorking: 4000,
  disabledSpouse: 6000,
  childPerDependent: 2000,
  /** Unmarried child 18+ in diploma/degree study, or a disabled child. */
  childHigherEducationOrDisabled: 8000,
} as const;

export type Tp1ChildProfile = {
  isDisabled?: boolean | null;
  inHigherEducation?: boolean | null;
};

export type Tp1ReliefProfile = {
  maritalStatus: string | null | undefined;
  spouseWorking: boolean | null | undefined;
  childCount: number;
  /** Per-child detail; when given it replaces `childCount`. */
  children?: Tp1ChildProfile[];
  isDisabled?: boolean | null;
  spouseDisabled?: boolean | null;
};

function childRelief(child: Tp1ChildProfile): number {
  const { childPerDependent, childHigherEducationOrDisabled } = LHDN_ANNUAL_RELIEFS;
  if (child.isDisabled) {
    return childHigherEducationOrDisabled + (child.inHigherEducation ? childHigherEducationOrDisabled : 0);
  }
  return child.inHigherEducation ? childHigherEducationOrDisabled : childPerDependent;
}

export function computeTp1AnnualReliefs(profile: Tp1ReliefProfile): {
  spouse: Money;
  children: Money;
  /** Disabled individual relief, claimed with other TP1 deductions. */
  self: Money;
} {
  const married = profile.maritalStatus === "married";
  const spouseRelief = married && profile.spouseWorking === false;
  const spouse = spouseRelief
    ? money(
        LHDN_ANNUAL_RELIEFS.spouseNotWorking + (profile.spouseDisabled ? LHDN_ANNUAL_RELIEFS.disabledSpouse : 0),
      )
    : money(0);
  const children = profile.children
    ? money(profile.children.reduce((total, child) => total + childRelief(child), 0))
    : money(Math.max(0, profile.childCount) * LHDN_ANNUAL_RELIEFS.childPerDependent);
  const self = money(profile.isDisabled ? LHDN_ANNUAL_RELIEFS.disabledIndividual : 0);
  return { spouse, children, self };
}

/**
 * LHDN MTD category: 1 single; 2 married with a non-working spouse; 3 married with a working
 * spouse, divorced, widowed, or single with a child.
 */
export function pcbCategoryFor(profile: Pick<Tp1ReliefProfile, "maritalStatus" | "spouseWorking" | "childCount">): PcbCategory {
  if (profile.maritalStatus === "married") return profile.spouseWorking === false ? 2 : 3;
  if (profile.maritalStatus === "divorced" || profile.maritalStatus === "widowed") return 3;
  return profile.childCount > 0 ? 3 : 1;
}
