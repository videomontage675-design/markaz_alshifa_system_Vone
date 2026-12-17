// وحدة الأسبوع (weekly): تملك week_submissions وweekly_records وprocessed_commands وweek_edit_requests.
// تعلن: WeekSubmitted، StudentReachedDropout، WeekEditRequested، WeekEditDecided (contracts/events.ts).
export {
  EDIT_BUSY, RECORD_COLS, lockCircle, lockWeeks, mapSubmission, submissionsQuery, toRecord, unlockWeeks, type RecordRow,
} from "./infrastructure/week-data";
export { loadWeekRecords } from "./application/submit-week";
export { weeklyRoutes } from "./http/routes";
