export type Level1AccessRecord = {
  level?: number;
  level1Result?: { status: string } | null;
};

// A finished Level 1 run unlocks Level 2 even when some threats were missed.
// Module scores represent practice progress and cannot establish completion.
export function hasLevel2Access(employee?: Level1AccessRecord | null): boolean {
  return (employee?.level ?? 1) >= 2 || employee?.level1Result?.status === 'completed';
}
