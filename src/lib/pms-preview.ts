import type { EntityId } from "./types";

export type PmsEmployee = {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  entityId: EntityId;
  companyName: string;
  department: string;
  team: string;
  position: string;
  isFieldRole: boolean;
  monthlyScore: number | null;
  suspended: boolean;
  suspendedUntil: string | null;
};

export type PmsSnapshot = {
  mode: "preview" | "live";
  partialSync: boolean;
  syncedAt: string;
  errorMessage: string | null;
  employees: PmsEmployee[];
  summary: {
    averageScore: number;
    submissionCompliancePct: number;
    safetyViolations: number;
    fieldCrew: number;
    suspendedStaff: number;
    byEntity: Array<{
      entityId: EntityId;
      averageScore: number;
      fieldCrew: number;
      submissions: number;
    }>;
  };
  leaderboard: Array<{
    entityId: EntityId;
    companyName: string;
    department: string;
    averageScore: number;
    headcount: number;
  }>;
  safety: Array<{
    id: string;
    employeeName: string;
    entityId: EntityId;
    code: string;
    major: boolean;
    site: string;
    date: string;
  }>;
};

const previewEmployees: PmsEmployee[] = [
  { id: "pms-hg-01", employeeCode: "HG-1042", fullName: "Hafiz Ismail", phone: "+6012-441 2201", entityId: "handyman", companyName: "Handyman Group", department: "EPCC", team: "Crew EPCC 1", position: "Supervisor", isFieldRole: true, monthlyScore: 92, suspended: false, suspendedUntil: null },
  { id: "pms-hg-02", employeeCode: "HG-1188", fullName: "Jason Lim", phone: "+6016-330 1844", entityId: "handyman", companyName: "Handyman Group", department: "Installation", team: "Crew Central B", position: "Installer", isFieldRole: true, monthlyScore: 88, suspended: false, suspendedUntil: null },
  { id: "pms-mg-01", employeeCode: "MG-2201", fullName: "Aina Rahman", phone: "+6019-221 9088", entityId: "maggen", companyName: "MagGen Energy", department: "Sales", team: "Residential", position: "Sales Executive", isFieldRole: false, monthlyScore: 90, suspended: false, suspendedUntil: null },
  { id: "pms-gs-01", employeeCode: "GS-3104", fullName: "Kumar Selvam", phone: "+6016-220 9183", entityId: "genesis", companyName: "Genesis Solar", department: "Installation", team: "Crew Selatan C", position: "Team Lead", isFieldRole: true, monthlyScore: 86, suspended: false, suspendedUntil: null },
  { id: "pms-gs-02", employeeCode: "GS-3119", fullName: "Farid Hassan", phone: "+6017-308 5512", entityId: "genesis", companyName: "Genesis Solar", department: "Installation", team: "Crew Selatan C", position: "Technician", isFieldRole: true, monthlyScore: 84, suspended: false, suspendedUntil: null },
  { id: "pms-ds-01", employeeCode: "DS-4102", fullName: "Siti Zulaikha", phone: "+6012-880 4410", entityId: "drsolar", companyName: "Dr. Solar", department: "O&M", team: "Crew O&M Rapid", position: "Technician", isFieldRole: true, monthlyScore: 91, suspended: false, suspendedUntil: null },
  { id: "pms-ds-02", employeeCode: "DS-4120", fullName: "Nurul Izzah", phone: "+6019-772 3004", entityId: "drsolar", companyName: "Dr. Solar", department: "Academy", team: "Training", position: "Trainer", isFieldRole: false, monthlyScore: 89, suspended: false, suspendedUntil: null },
];

export function previewPmsSnapshot(): PmsSnapshot {
  const fieldCrew = previewEmployees.filter((row) => row.isFieldRole).length;
  const averageScore =
    previewEmployees.reduce((sum, row) => sum + (row.monthlyScore ?? 0), 0) / previewEmployees.length;
  const entities: EntityId[] = ["handyman", "maggen", "genesis", "drsolar"];
  return {
    mode: "preview",
    partialSync: false,
    syncedAt: new Date().toISOString(),
    errorMessage: null,
    employees: previewEmployees,
    summary: {
      averageScore: Math.round(averageScore * 10) / 10,
      submissionCompliancePct: 93,
      safetyViolations: 1,
      fieldCrew,
      suspendedStaff: 0,
      byEntity: entities.map((entityId) => {
        const rows = previewEmployees.filter((row) => row.entityId === entityId);
        return {
          entityId,
          averageScore:
            Math.round((rows.reduce((sum, row) => sum + (row.monthlyScore ?? 0), 0) / rows.length) * 10) / 10,
          fieldCrew: rows.filter((row) => row.isFieldRole).length,
          submissions: rows.length,
        };
      }),
    },
    leaderboard: [
      { entityId: "handyman", companyName: "Handyman Group", department: "EPCC", averageScore: 92, headcount: 1 },
      { entityId: "handyman", companyName: "Handyman Group", department: "Installation", averageScore: 88, headcount: 1 },
      { entityId: "genesis", companyName: "Genesis Solar", department: "Installation", averageScore: 85, headcount: 2 },
      { entityId: "drsolar", companyName: "Dr. Solar", department: "O&M", averageScore: 91, headcount: 1 },
      { entityId: "maggen", companyName: "MagGen Energy", department: "Sales", averageScore: 90, headcount: 1 },
    ],
    safety: [
      {
        id: "safe-1",
        employeeName: "Farid Hassan",
        entityId: "genesis",
        code: "PPE-02",
        major: false,
        site: "Iskandar Puteri semi-D",
        date: "2026-12-12",
      },
    ],
  };
}
