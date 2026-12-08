/**
 * Campus Plus — Server-Only Request-Scoped & Worker Composition Root (ADR-001)
 *
 * Wires request-scoped @supabase/ssr repositories into application use cases.
 * Presentation/API route handlers import use-case factories ONLY from this container,
 * never instantiating Supabase repositories or service-role clients directly.
 */

import "server-only";
import { cache } from "react";
import {
  createServerSupabaseClient,
  getPublicConfig,
  getStorageConfig,
  getVerifiedAuthUser,
  type EnvLookup,
} from "@/shared/infrastructure";
import { assertValidCronSecret } from "../cron-auth";
import {
  CompleteOAuthCallbackUseCase,
  GetMyProfileUseCase,
  InitiateGoogleOAuthUseCase,
  ListPublicDepartmentsUseCase,
  RegisterAccountUseCase,
  RequestPasswordResetUseCase,
  ResolveVerifiedIdentityUseCase,
  SignInWithPasswordUseCase,
  SignOutUseCase,
  UpdateMyProfileUseCase,
} from "@/modules/identity";
import {
  SupabaseIdentityRepository,
  SupabaseOAuthOnboardingAdapter,
  SupabaseProfileRepository,
} from "@/modules/identity/infrastructure";
import {
  InspectAdminAuditLogsUseCase,
  ListActiveReferenceTaxonomyUseCase,
  ListActorWorkflowTransitionsUseCase,
  ListAssignableHandlersUseCase,
  ManageCategoriesUseCase,
  ManageDepartmentsUseCase,
  ManageReferenceDataUseCase,
  ManageRoleGovernanceUseCase,
  ProvisionUserRoleUseCase,
} from "@/modules/administration";
import { SupabaseAdministrationRepository } from "@/modules/administration/infrastructure";
import {
  ListMyNotificationsUseCase,
  MarkNotificationReadUseCase,
} from "@/modules/notifications";
import {
  runNotificationOutboxBatch,
  SupabaseNotificationRepository,
} from "@/modules/notifications/infrastructure";
import {
  GetComplaintDetailUseCase,
  GetPersonalDashboardMetricsUseCase,
  ListComplaintsUseCase,
  ListHandlerNotesUseCase,
  SubmitClarificationUseCase,
  SubmitComplaintUseCase,
  TransitionComplaintStatusUseCase,
  UpdateComplaintAttributesUseCase,
} from "@/modules/complaints";
import { SupabaseComplaintRepository } from "@/modules/complaints/infrastructure";
import {
  AssignComplaintUseCase,
  ForwardComplaintUseCase,
} from "@/modules/assignments";
import { SupabaseAssignmentRepository } from "@/modules/assignments/infrastructure";
import {
  EvaluateSlaAndEscalationsUseCase,
  ManualEscalateComplaintUseCase,
} from "@/modules/escalations";
import {
  runAutomatedEscalationSweep,
  SupabaseEscalationRepository,
} from "@/modules/escalations/infrastructure";
import {
  CreateAttachmentUploadIntentUseCase,
  GenerateSignedDownloadUrlUseCase,
  VerifyAndFinalizeAttachmentUseCase,
} from "@/modules/attachments";
import {
  runExpiredAttachmentCleanup,
  SupabaseAttachmentRepository,
  SupabasePrivateStorageAdapter,
} from "@/modules/attachments/infrastructure";
import {
  ExportScopedAnalyticsUseCase,
  GetDashboardInsightsUseCase,
  GetScopedAnalyticsSummaryUseCase,
} from "@/modules/analytics";
import { SupabaseAnalyticsRepository } from "@/modules/analytics/infrastructure";

async function buildRequestContainer(env: EnvLookup = process.env) {
  const supabase = await createServerSupabaseClient(env);
  const authUser = await getVerifiedAuthUser(env);
  const storageConfig = getStorageConfig(env);

  const identityRepo = new SupabaseIdentityRepository(supabase);
  const profileRepo = new SupabaseProfileRepository(supabase);
  const adminRepo = new SupabaseAdministrationRepository(supabase);
  const complaintRepo = new SupabaseComplaintRepository(supabase);
  const assignmentRepo = new SupabaseAssignmentRepository(supabase);
  const escalationRepo = new SupabaseEscalationRepository(supabase);
  const attachmentRepo = new SupabaseAttachmentRepository(supabase);
  const storageAdapter = new SupabasePrivateStorageAdapter(
    storageConfig.bucketName
  );
  const notificationRepo = new SupabaseNotificationRepository(supabase);
  const analyticsRepo = new SupabaseAnalyticsRepository(supabase);

  const resolveIdentityUseCase = new ResolveVerifiedIdentityUseCase(
    identityRepo
  );
  const summaryUseCase = new GetScopedAnalyticsSummaryUseCase(
    analyticsRepo,
    adminRepo
  );

  return {
    resolveCallerIdentity: (() => {
      let cachedIdentityPromise: ReturnType<
        typeof resolveIdentityUseCase.execute
      > | null = null;
      return () => {
        if (!cachedIdentityPromise) {
          cachedIdentityPromise = resolveIdentityUseCase.execute(
            authUser?.id ?? null
          );
        }
        return cachedIdentityPromise;
      };
    })(),

    // Identity & Profile
    resolveIdentityUseCase,
    getMyProfileUseCase: new GetMyProfileUseCase(profileRepo),
    updateMyProfileUseCase: new UpdateMyProfileUseCase(profileRepo),

    // Complaints
    submitComplaintUseCase: new SubmitComplaintUseCase(
      complaintRepo,
      adminRepo
    ),
    listComplaintsUseCase: new ListComplaintsUseCase(complaintRepo),
    getComplaintDetailUseCase: new GetComplaintDetailUseCase(complaintRepo),
    transitionComplaintStatusUseCase: new TransitionComplaintStatusUseCase(
      complaintRepo,
      adminRepo
    ),
    updateComplaintAttributesUseCase: new UpdateComplaintAttributesUseCase(
      complaintRepo,
      adminRepo
    ),
    submitClarificationUseCase: new SubmitClarificationUseCase(complaintRepo),
    listHandlerNotesUseCase: new ListHandlerNotesUseCase(complaintRepo),
    getPersonalDashboardMetricsUseCase: new GetPersonalDashboardMetricsUseCase(
      complaintRepo
    ),

    // Assignments & Forwarding
    assignComplaintUseCase: new AssignComplaintUseCase(
      assignmentRepo,
      complaintRepo
    ),
    forwardComplaintUseCase: new ForwardComplaintUseCase(
      assignmentRepo,
      complaintRepo,
      adminRepo
    ),

    // Escalations
    manualEscalateComplaintUseCase: new ManualEscalateComplaintUseCase(
      escalationRepo,
      complaintRepo,
      adminRepo
    ),
    evaluateSlaAndEscalationsUseCase: new EvaluateSlaAndEscalationsUseCase(
      escalationRepo
    ),

    // Attachments
    createAttachmentUploadIntentUseCase: new CreateAttachmentUploadIntentUseCase(
      attachmentRepo,
      storageAdapter,
      complaintRepo
    ),
    verifyAndFinalizeAttachmentUseCase:
      new VerifyAndFinalizeAttachmentUseCase(attachmentRepo, storageAdapter),
    generateSignedDownloadUrlUseCase: new GenerateSignedDownloadUrlUseCase(
      attachmentRepo,
      storageAdapter,
      complaintRepo
    ),

    // Notifications
    listMyNotificationsUseCase: new ListMyNotificationsUseCase(
      notificationRepo
    ),
    markNotificationReadUseCase: new MarkNotificationReadUseCase(
      notificationRepo
    ),

    // Analytics
    getScopedAnalyticsSummaryUseCase: summaryUseCase,
    exportScopedAnalyticsUseCase: new ExportScopedAnalyticsUseCase(
      summaryUseCase
    ),
    getDashboardInsightsUseCase: new GetDashboardInsightsUseCase(
      analyticsRepo,
      adminRepo
    ),

    // Administration
    manageDepartmentsUseCase: new ManageDepartmentsUseCase(adminRepo),
    manageCategoriesUseCase: new ManageCategoriesUseCase(adminRepo),
    manageReferenceDataUseCase: new ManageReferenceDataUseCase(adminRepo),
    provisionUserRoleUseCase: new ProvisionUserRoleUseCase(adminRepo),
    manageRoleGovernanceUseCase: new ManageRoleGovernanceUseCase(adminRepo),
    inspectAdminAuditLogsUseCase: new InspectAdminAuditLogsUseCase(adminRepo),
    listActiveReferenceTaxonomyUseCase: new ListActiveReferenceTaxonomyUseCase(
      adminRepo
    ),
    listActorWorkflowTransitionsUseCase: new ListActorWorkflowTransitionsUseCase(
      adminRepo
    ),
    listAssignableHandlersUseCase: new ListAssignableHandlersUseCase(adminRepo),
  };
}

const getCachedDefaultRequestContainer = cache(() =>
  buildRequestContainer(process.env)
);

export async function createRequestContainer(env: EnvLookup = process.env) {
  if (env === process.env) {
    return getCachedDefaultRequestContainer();
  }
  return buildRequestContainer(env);
}

export async function createAuthCallbackContainer(
  env: EnvLookup = process.env
) {
  const supabase = await createServerSupabaseClient(env);
  const onboardingAdapter = new SupabaseOAuthOnboardingAdapter(supabase);
  const canonicalOrigin = new URL(getPublicConfig(env).appUrl).origin;

  return {
    canonicalOrigin,
    completeOAuthCallbackUseCase: new CompleteOAuthCallbackUseCase(
      onboardingAdapter
    ),
    signInWithPasswordUseCase: new SignInWithPasswordUseCase(onboardingAdapter),
    initiateGoogleOAuthUseCase: new InitiateGoogleOAuthUseCase(
      onboardingAdapter
    ),
    signOutUseCase: new SignOutUseCase(onboardingAdapter),
    listPublicDepartmentsUseCase: new ListPublicDepartmentsUseCase(
      onboardingAdapter
    ),
    registerAccountUseCase: new RegisterAccountUseCase(onboardingAdapter),
    requestPasswordResetUseCase: new RequestPasswordResetUseCase(
      onboardingAdapter
    ),
  };
}

export function createCronWorkerContainer(
  requestHeaders: Headers,
  env: EnvLookup = process.env
) {
  assertValidCronSecret(requestHeaders, env);

  return {
    runAutomatedEscalationSweep,
    runNotificationOutboxBatch,
    runExpiredAttachmentCleanup,
  };
}
