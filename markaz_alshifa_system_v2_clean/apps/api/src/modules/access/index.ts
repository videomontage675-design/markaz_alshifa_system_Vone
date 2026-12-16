// وحدة الصلاحيات (access): تملك roles وrole_permissions وuser_permissions وuser_branches.
// الواجهة العامة لبقية الوحدات: هذا الملف وحده (ADR-0016).
export { authorize, authorizeAny, authorizeBranch } from "./application/authorize";
export { holders, loadAccess, loadOverrides, assignedBranches, type Access } from "./application/principal";
export { assignBranches, listRoles, roleOf } from "./application/administration";
export { accessRoutes } from "./http/routes";
