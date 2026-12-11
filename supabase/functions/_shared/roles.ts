// Training roles (Task A5): shared by the Level 1 session Edge Function and the browser
// (re-exported from src/pages/Level2/level2Contract.ts). Pure and import-free for Deno and Vitest.

export const TRAINING_ROLES = ["general", "finance", "hr", "it", "software-engineer", "exec"] as const;
export type TrainingRole = (typeof TRAINING_ROLES)[number];

/**
 * Maps the organisation's free-text profile job role onto exactly one training
 * role. This is the TRAINING role; it is unrelated to the application permission
 * role (employee / org_admin / super_admin).
 */
export function resolveTrainingRole(jobRole?: string | null): TrainingRole {
  const v = (jobRole ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!v) return "general";
  if ((TRAINING_ROLES as readonly string[]).includes(v)) return v as TrainingRole;
  if (/(software|engineer|developer|devops|programmer|swe)/.test(v)) return "software-engineer";
  if (/(^|-)(hr|human-resources|people|recruit)/.test(v)) return "hr";
  if (/(^|-)(it|information-technology|helpdesk|help-desk|sysadmin|security)(-|$)/.test(v)) return "it";
  if (/(finance|accounting|accounts|treasury|payroll|procurement)/.test(v)) return "finance";
  if (/(exec|management|manager|director|ceo|cfo|cto|c-level|leadership|president)/.test(v)) return "exec";
  return "general";
}
