/** Typed `/api/v1` client. Domain modules call the shared HttpRequestManager. */

export { ApiError, HttpRequestManager } from './httpRequestManager'

import { adminApi } from './admin'
import { albumApi } from './album'
import { authApi } from './auth'
import { babiesApi } from './babies'
import { careApi } from './care'
import { familyApi } from './family'
import { growthApi } from './growth'
import { lupaApi } from './lupa'
import { milestonesApi } from './milestones'
import { musicApi } from './music'
import { pumpApi } from './pump'
import { pushApi } from './push'
import { remindersApi } from './reminders'
import { routineApi } from './routine'
import { siteApi } from './site'
import { tokensApi } from './tokens'
import { versionApi } from './version'

export type { MediaUploadProgress } from './milestones'
export type { TransferProgress, TransferRequestOptions } from './httpRequestManager'
export { PASSWORD_LOGIN_STRATEGY } from './auth'
export type { User, InvitePreview, LoginStrategy } from './auth'
export type {
  AdminFamily,
  AdminInvite,
  AdminInviteCreated,
  AdminRole,
  AdminRoleInput,
  AdminUsage,
  AdminUser,
  BetaAccessApproved,
  BetaAccessRejected,
  BetaAccessRequest,
  EmailStatus,
  Permission,
  UsageCount,
  UsageDayCount,
} from './admin'
export type {
  FamilyArchiveImportResult,
  FamilyArchiveStatus,
  FamilyInvite,
  FamilyInviteCreated,
  FamilyMigrationImportResult,
  FamilyPreferences,
  FamilyPreferencesPatch,
  FeedLoggingMode,
} from './family'
export type { ApiToken, ApiTokenCreated, TokenRole } from './tokens'
export type { Baby } from './babies'
export type {
  BabyBrief,
  BabyBriefReminder,
  CareEvent,
  CareEventImportResult,
  CareNudge,
  CareNudgesResponse,
  CareStats,
  Celebration,
  CelebrationShare,
  CelebrationShareCreated,
  PublicCelebrationShare,
  FeedTimer,
  FeedTimerKind,
  FeedTimerStatus,
  SleepTimer,
  SleepTimerStatus,
  SleepTimerStopResult,
  TummytimeTimer,
  TummytimeTimerStatus,
  WrappedGrowth,
  WrappedMilestoneHighlight,
  WrappedPhoto,
  WrappedReport,
  WrappedReporter,
} from './care'
export type { Measurement } from './growth'
export type { PumpSession, PumpSessionInput } from './pump'
export type {
  CatalogMilestone,
  Milestone,
  MilestoneKind,
  MilestoneMedia,
  Tip,
} from './milestones'
export type {
  AlbumExportCatalogRow,
  AlbumShare,
  AlbumShareCreated,
  PublicAlbumShare,
} from './album'
export type { LupaAlbumExport, LupaStatus } from './lupa'
export type { RoutineItem, RoutineMedia, RoutineToday } from './routine'
export type { ReminderRule } from './reminders'
export type { Track } from './music'
export type { SiteInfo } from './site'
export type { VersionStatus } from './version'

export const api = {
  ...authApi,
  ...babiesApi,
  ...careApi,
  ...familyApi,
  ...growthApi,
  ...milestonesApi,
  ...albumApi,
  ...lupaApi,
  ...routineApi,
  ...remindersApi,
  ...pumpApi,
  ...pushApi,
  ...musicApi,
  ...tokensApi,
  ...versionApi,
  ...siteApi,
  admin: adminApi,
}
