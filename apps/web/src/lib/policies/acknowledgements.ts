export type PolicyAckState = {
  policyId: string;
  policyVersion: number;
  acknowledgedVersion: number | null;
};

export function needsAcknowledgement(state: PolicyAckState): boolean {
  return state.acknowledgedVersion !== state.policyVersion;
}

const SIGNATURE_HASH = /^[0-9a-f]{64}$/;

export function acknowledgementIsComplete(input: {
  requiresSignature: boolean;
  acknowledgedVersion: number | null;
  policyVersion: number;
  signatureSha256: string | null;
}): boolean {
  if (input.acknowledgedVersion !== input.policyVersion) return false;
  if (!input.requiresSignature) return true;
  return input.signatureSha256 != null && SIGNATURE_HASH.test(input.signatureSha256);
}

export function employeesMissingAcknowledgement<T extends { id: string; status: string }>(
  employees: T[],
  acknowledgements: { employeeId: string; version: number }[],
  policyVersion: number,
): T[] {
  const acknowledged = new Set(
    acknowledgements
      .filter((row) => row.version === policyVersion)
      .map((row) => row.employeeId),
  );

  return employees.filter((employee) => employee.status === "active" && !acknowledged.has(employee.id));
}
