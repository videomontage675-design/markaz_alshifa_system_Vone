// وحدة الهيكل (organization): تملك branches وteachers وcircles وgrade_scale وsettings.
// تعلن: BranchLaunchChanged، BranchOfficialChanged.
export { adminPhone, circleInScope, getBranch, loadSettings, passwordChangeEnabled, type CircleRow } from "./application/organization";
export { listGrades } from "./application/structure";
export { organizationRoutes, publicOrganizationRoutes } from "./http/routes";
