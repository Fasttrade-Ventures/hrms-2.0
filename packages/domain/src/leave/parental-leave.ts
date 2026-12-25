import { eaYearsOfService } from "./employment-act";

export type MaternityEligibilityInput = {
  gender: string | null | undefined;
  survivingChildren: number;
  joinDate: string;
  asOf: string;
};

export type PaternityEligibilityInput = {
  gender: string | null | undefined;
  maritalStatus: string | null | undefined;
  joinDate: string;
  asOf: string;
  priorConfinements: number;
};

function monthsBetween(joinDate: string, asOf: string): number {
  const [jy, jm, jd] = joinDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ay, am, ad] = asOf.slice(0, 10).split("-").map(Number) as [number, number, number];
  return Math.max(0, (ay - jy) * 12 + (am - jm) - (ad < jd ? 1 : 0));
}

/**
 * EA 1955 s.37: every female employee is entitled to maternity leave.
 * Maternity allowance is not payable if she has 5 or more surviving children,
 * or if she has not been employed for 90 days in the 9 months before confinement
 * and at any time in the 4 months before confinement.
 */
export function eaMaternityEligibility(input: MaternityEligibilityInput): {
  eligible: boolean;
  paid: boolean;
  reason?: string;
} {
  if (input.gender !== "female") {
    return { eligible: false, paid: false, reason: "Maternity leave is for female employees." };
  }
  const months = monthsBetween(input.joinDate, input.asOf);
  const serviceOk = months >= 3;
  const paid = input.survivingChildren < 5 && serviceOk;
  return {
    eligible: true,
    paid,
    reason: paid
      ? undefined
      : input.survivingChildren >= 5
        ? "Maternity leave is unpaid when the employee already has five or more surviving children."
        : "Maternity allowance needs 90 days of employment in the 9 months before confinement.",
  };
}

/** EA 1955 s.60FA: married male, 12 months with the same employer, up to 5 confinements. */
export function eaPaternityEligibility(input: PaternityEligibilityInput): {
  eligible: boolean;
  reason?: string;
} {
  if (input.gender !== "male") {
    return { eligible: false, reason: "Paternity leave is for male employees." };
  }
  if (input.maritalStatus !== "married") {
    return { eligible: false, reason: "Paternity leave is for married male employees." };
  }
  if (eaYearsOfService(input.joinDate, input.asOf) < 1) {
    return { eligible: false, reason: "Paternity leave needs 12 months of service with this employer." };
  }
  if (input.priorConfinements >= 5) {
    return { eligible: false, reason: "Paternity leave is limited to five confinements." };
  }
  return { eligible: true };
}
