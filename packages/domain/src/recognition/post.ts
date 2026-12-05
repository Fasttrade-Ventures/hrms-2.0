export type RecognitionKind = "peer" | "manager";

const MAX_BODY_LENGTH = 500;

export function recognitionKind(input: { authorIsManager: boolean }): RecognitionKind {
  return input.authorIsManager ? "manager" : "peer";
}

export function recognitionPost(input: {
  fromEmployeeId: string;
  toEmployeeId: string;
  authorIsManager: boolean;
  body: string;
}): { kind: RecognitionKind; body: string } {
  if (input.fromEmployeeId === input.toEmployeeId) {
    throw new Error("You cannot recognize yourself.");
  }

  const body = input.body.trim();
  if (!body) {
    throw new Error("Recognition note is required.");
  }
  if (body.length > MAX_BODY_LENGTH) {
    throw new Error("Recognition note must be 500 characters or fewer.");
  }

  return {
    kind: recognitionKind({ authorIsManager: input.authorIsManager }),
    body,
  };
}
