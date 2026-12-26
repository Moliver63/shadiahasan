import { pgTable, pgEnum, serial, text, varchar, integer, timestamp, date, boolean } from "drizzle-orm/pg-core";

// ============ ENUMS ============
export const roleEnum = pgEnum("role", ["user", "admin", "superadmin"]);
export const planEnum = pgEnum("plan", ["free", "premium"]);
export const intervalEnum = pgEnum("interval", ["month", "year"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "canceled", "past_due", "trialing"]);
export const subscriptionPlanEnum = pgEnum("subscription_plan", ["free", "basic", "premium", "vip"]);
export const subscriptionStateEnum = pgEnum("subscription_state", ["active", "paused", "cancelled", "expired", "trial"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "completed", "failed", "refunded"]);
export const referralStatusEnum = pgEnum("referral_status", ["pending", "confirmed", "cancelled"]);
export const referralPlanEnum = pgEnum("referral_plan", ["basic", "premium", "vip"]);
export const pointsTypeEnum = pgEnum("points_type", ["referral_bonus", "monthly_bonus", "cashback_redeemed", "admin_adjustment", "free_month_applied"]);
export const cashbackStatusEnum = pgEnum("cashback_status", ["pending", "approved", "rejected", "paid"]);
export const cashbackPaymentEnum = pgEnum("cashback_payment", ["pix", "bank_transfer", "credit_account"]);
export const adminRoleEnum = pgEnum("admin_role", ["admin", "superadmin"]);
export const adminActionEnum = pgEnum("admin_action", ["PROMOTE_ADMIN", "DEMOTE_ADMIN", "PROMOTE_SUPERADMIN", "DEMOTE_SUPERADMIN"]);
export const appointmentStatusEnum = pgEnum("appointment_status", ["scheduled", "confirmed", "completed", "cancelled", "no_show"]);
export const genderEnum = pgEnum("gender", ["male", "female", "other", "prefer_not_to_say"]);
export const connectionStatusEnum = pgEnum("connection_status", ["active", "blocked"]);
export const connectionRequestStatusEnum = pgEnum("connection_request_status", ["pending", "accepted", "rejected"]);
export const reportStatusEnum = pgEnum("report_status", ["pending", "reviewed", "resolved", "dismissed"]);
export const notificationTypeEnum = pgEnum("notification_type", ["info", "success", "warning", "error", "appointment"]);
export const coursePurchaseStatusEnum = pgEnum("course_purchase_status", ["pending", "completed", "failed", "refunded"]);
export const testimonialStatusEnum = pgEnum("testimonial_status", ["pending", "approved", "rejected"]);

// ============ TABLES ============

/**
 * Core user table backing auth flow.
 * NOTE: status/suspendedAt/suspendReason are extras vs local MySQL schema — mantidos pois são usados no db.ts (moderação)
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }),
  avatar: text("avatar"),
  emailVerified: integer("emailVerified").default(0).notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }).default("email").notNull(),
  role: roleEnum("role").default("user").notNull(),
  plan: planEnum("plan").default("free").notNull(),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }).unique(),
  referralCode: varchar("referralCode", { length: 32 }).unique(),
  referredBy: varchar("referredBy", { length: 32 }),
  pointsBalance: integer("pointsBalance").default(0).notNull(),
  freeMonthsRemaining: integer("freeMonthsRemaining").default(0).notNull(),
  // Extra fields (não existem no local MySQL, mas usados pelo backend para moderação)
  status: varchar("status", { length: 20 }).default("active").notNull(),
  suspendedAt: timestamp("suspendedAt"),
  suspendReason: text("suspendReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(), // ⚠️ Sem onUpdateNow() no PG — atualizar via app
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Admin Audit Logs
 */
export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: serial("id").primaryKey(),
  action: adminActionEnum("action").notNull(),
  performedByUserId: integer("performedByUserId").notNull(),
  targetUserId: integer("targetUserId").notNull(),
  ip: varchar("ip", { length: 45 }),
  userAgent: text("userAgent"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type InsertAdminAuditLog = typeof adminAuditLogs.$inferInsert;

/**
 * Courses
 */
export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  description: text("description"),
  thumbnail: text("thumbnail"),
  instructorId: integer("instructorId").notNull(),
  price: integer("price"),
  isPublished: integer("isPublished").default(0).notNull(),
  allowIndividualPurchase: integer("allowIndividualPurchase").default(0).notNull(),
  order: integer("order").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Course = typeof courses.$inferSelect;
export type InsertCourse = typeof courses.$inferInsert;

/**
 * Course Modules
 */
export const courseModules = pgTable("course_modules", {
  id: serial("id").primaryKey(),
  courseId: integer("courseId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  order: integer("order").notNull(),
  isPublished: integer("isPublished").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type CourseModule = typeof courseModules.$inferSelect;
export type InsertCourseModule = typeof courseModules.$inferInsert;

/**
 * Lessons
 */
export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  courseId: integer("courseId").notNull(),
  moduleId: integer("moduleId"),
  title: varchar("title", { length: 255 }).notNull(),
  order: integer("order").notNull(),
  description: text("description"),
  videoProvider: varchar("videoProvider", { length: 50 }),
  videoAssetId: varchar("videoAssetId", { length: 255 }),
  videoPlaybackUrl: text("videoPlaybackUrl"),
  duration: integer("duration"),
  isPublished: integer("isPublished").default(0).notNull(),
  isAccessRestricted: integer("isAccessRestricted").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Lesson = typeof lessons.$inferSelect;
export type InsertLesson = typeof lessons.$inferInsert;

/**
 * Lesson Audio Tracks (Dublagem por idioma)
 * Persiste metadados de cada faixa de áudio adicional cadastrada no Cloudflare Stream.
 * Garante rastreabilidade e independência do Cloudflare como única fonte de verdade.
 */
export const audioTrackStatusEnum = pgEnum("audio_track_status", ["queued", "ready", "error"]);

export const lessonAudioTracks = pgTable("lessonAudioTracks", {
  id: serial("id").primaryKey(),
  lessonId: integer("lessonId").notNull(),           // FK → lessons.id
  videoAssetId: varchar("videoAssetId", { length: 255 }).notNull(), // UID do vídeo no CF Stream
  audioTrackUid: varchar("audioTrackUid", { length: 255 }).notNull(), // UID da faixa no CF Stream
  languageCode: varchar("languageCode", { length: 10 }).notNull(),   // ex: pt-BR, en, es
  label: varchar("label", { length: 100 }).notNull(),                // ex: "Português", "English"
  isDefault: integer("isDefault").default(0).notNull(),              // 1 = faixa padrão
  status: audioTrackStatusEnum("status").default("queued").notNull(),
  createdBy: integer("createdBy"),                   // FK → users.id (admin que criou)
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type LessonAudioTrack = typeof lessonAudioTracks.$inferSelect;
export type InsertLessonAudioTrack = typeof lessonAudioTracks.$inferInsert;

/**
 * Learning Path Retention
 */
export const learningPathStrategyEnum = pgEnum("learning_path_strategy", [
  "seven_day_retention",
]);

export const learningPathPhaseEnum = pgEnum("learning_path_phase", [
  "day0",
  "day3",
  "day6",
  "day7",
  "post7",
]);

export const learningPaths = pgTable("learning_paths", {
  id: serial("id").primaryKey(),
  courseId: integer("courseId").notNull().unique(),
  isEnabled: integer("isEnabled").default(0).notNull(),
  strategy: learningPathStrategyEnum("strategy")
    .default("seven_day_retention")
    .notNull(),
  onboardingLessonIds: text("onboardingLessonIds"),
  quickWinLessonId: integer("quickWinLessonId"),
  minPhaseCompletionPercent: integer("minPhaseCompletionPercent").default(70).notNull(),
  postDay7UnlockEveryDays: integer("postDay7UnlockEveryDays").default(3).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type LearningPath = typeof learningPaths.$inferSelect;
export type InsertLearningPath = typeof learningPaths.$inferInsert;

export const learningPathSteps = pgTable("learning_path_steps", {
  id: serial("id").primaryKey(),
  learningPathId: integer("learningPathId").notNull(),
  lessonId: integer("lessonId").notNull(),
  phase: learningPathPhaseEnum("phase").notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isRequired: integer("isRequired").default(1).notNull(),
  requiresPreviousCompletion: integer("requiresPreviousCompletion").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type LearningPathStep = typeof learningPathSteps.$inferSelect;
export type InsertLearningPathStep = typeof learningPathSteps.$inferInsert;

/**
 * Enrollments
 */
export const enrollments = pgTable("enrollments", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  courseId: integer("courseId").notNull(),
  progress: integer("progress").default(0).notNull(),
  completedLessons: text("completedLessons"),
  enrolledAt: timestamp("enrolledAt").defaultNow().notNull(),
  lastAccessedAt: timestamp("lastAccessedAt").defaultNow().notNull(),
});

export type Enrollment = typeof enrollments.$inferSelect;
export type InsertEnrollment = typeof enrollments.$inferInsert;

/**
 * Subscription Plans
 */
export const subscriptionPlans = pgTable("subscription_plans", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  description: text("description"),
  price: integer("price").notNull(),
  interval: intervalEnum("interval").notNull(),
  features: text("features"),
  maxCourses: integer("maxCourses"),
  hasVRAccess: integer("hasVRAccess").default(0).notNull(),
  hasLiveSupport: integer("hasLiveSupport").default(0).notNull(),
  stripePriceId: varchar("stripePriceId", { length: 255 }),
  isActive: integer("isActive").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type InsertSubscriptionPlan = typeof subscriptionPlans.$inferInsert;

/**
 * User Subscriptions (Stripe-based)
 */
export const userSubscriptions = pgTable("user_subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  planId: integer("planId").notNull(),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }),
  status: subscriptionStatusEnum("status").notNull(),
  currentPeriodStart: timestamp("currentPeriodStart"),
  currentPeriodEnd: timestamp("currentPeriodEnd"),
  cancelAtPeriodEnd: integer("cancelAtPeriodEnd").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type UserSubscription = typeof userSubscriptions.$inferSelect;
export type InsertUserSubscription = typeof userSubscriptions.$inferInsert;

/**
 * Course Reviews
 */
export const courseReviews = pgTable("course_reviews", {
  id: serial("id").primaryKey(),
  courseId: integer("courseId").notNull(),
  userId: integer("userId").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type CourseReview = typeof courseReviews.$inferSelect;
export type InsertCourseReview = typeof courseReviews.$inferInsert;

/**
 * Testimonials
 */
export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  courseId: integer("courseId").notNull(),
  displayName: varchar("displayName", { length: 255 }).notNull(),
  text: text("text").notNull(),
  status: testimonialStatusEnum("status").default("pending").notNull(),
  consentPublicDisplay: integer("consentPublicDisplay").default(0).notNull(),
  approvedBy: integer("approvedBy"),
  approvedAt: timestamp("approvedAt"),
  rejectedReason: text("rejectedReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Testimonial = typeof testimonials.$inferSelect;
export type InsertTestimonial = typeof testimonials.$inferInsert;

/**
 * Leads — captura de emails para funil de marketing
 * (lead magnet: aula gratuita, newsletter, ebook)
 */
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  source: varchar("source", { length: 100 }).default("home").notNull(), // home, pricing, aula-gratuita
  convertedToUserId: integer("convertedToUserId"), // preenchido quando vira usuário
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Lead = typeof leads.$inferSelect;
export type InsertLead = typeof leads.$inferInsert;

/**
 * Ebooks
 */
export const ebooks = pgTable("ebooks", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  fileUrl: text("fileUrl").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  thumbnail: text("thumbnail"),
  courseId: integer("courseId"),
  isPublished: integer("isPublished").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Ebook = typeof ebooks.$inferSelect;
export type InsertEbook = typeof ebooks.$inferInsert;

/**
 * User Badges
 */
export const userBadges = pgTable("user_badges", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  badgeType: varchar("badgeType", { length: 100 }).notNull(),
  badgeName: varchar("badgeName", { length: 255 }).notNull(),
  badgeDescription: text("badgeDescription"),
  badgeIcon: text("badgeIcon"),
  earnedAt: timestamp("earnedAt").defaultNow().notNull(),
});

export type UserBadge = typeof userBadges.$inferSelect;
export type InsertUserBadge = typeof userBadges.$inferInsert;

/**
 * Certificates
 */
export const certificates = pgTable("certificates", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  courseId: integer("courseId").notNull(),
  certificateNumber: varchar("certificateNumber", { length: 100 }).notNull().unique(),
  pdfUrl: text("pdfUrl"),
  issuedAt: timestamp("issuedAt").defaultNow().notNull(),
});

export type Certificate = typeof certificates.$inferSelect;
export type InsertCertificate = typeof certificates.$inferInsert;

/**
 * User Profiles
 */
export const userProfiles = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull().unique(),
  bio: text("bio"),
  avatar: text("avatar"),
  phoneNumber: varchar("phoneNumber", { length: 20 }),
  birthDate: date("birthDate"),
  gender: genderEnum("gender"),
  address: varchar("address", { length: 255 }),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 2 }),
  zipCode: varchar("zipCode", { length: 10 }),
  country: varchar("country", { length: 100 }).default("Brazil").notNull(),
  interests: text("interests"),
  goals: text("goals"),
  isPublic: integer("isPublic").default(0).notNull(),
  showCity: integer("showCity").default(0).notNull(),
  emergencyContactName: varchar("emergencyContactName", { length: 255 }),
  emergencyContactPhone: varchar("emergencyContactPhone", { length: 20 }),
  medicalNotes: text("medicalNotes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type UserProfile = typeof userProfiles.$inferSelect;
export type InsertUserProfile = typeof userProfiles.$inferInsert;

/**
 * Connections
 */
export const connections = pgTable("connections", {
  id: serial("id").primaryKey(),
  userId1: integer("userId1").notNull(),
  userId2: integer("userId2").notNull(),
  status: connectionStatusEnum("status").default("active").notNull(),
  connectedAt: timestamp("connectedAt").defaultNow().notNull(),
});

export type Connection = typeof connections.$inferSelect;
export type InsertConnection = typeof connections.$inferInsert;

/**
 * Connection Requests
 */
export const connectionRequests = pgTable("connection_requests", {
  id: serial("id").primaryKey(),
  fromUserId: integer("fromUserId").notNull(),
  toUserId: integer("toUserId").notNull(),
  message: text("message"),
  status: connectionRequestStatusEnum("status").default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  respondedAt: timestamp("respondedAt"),
});

export type ConnectionRequest = typeof connectionRequests.$inferSelect;
export type InsertConnectionRequest = typeof connectionRequests.$inferInsert;

/**
 * Reports
 */
export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  reporterId: integer("reporterId").notNull(),
  reportedUserId: integer("reportedUserId").notNull(),
  reason: varchar("reason", { length: 100 }).notNull(),
  description: text("description"),
  status: reportStatusEnum("status").default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
  reviewedBy: integer("reviewedBy"),
});

export type Report = typeof reports.$inferSelect;
export type InsertReport = typeof reports.$inferInsert;

/**
 * Moderation Logs
 */
export const moderationLogs = pgTable("moderation_logs", {
  id: serial("id").primaryKey(),
  adminId: integer("adminId").notNull(),
  targetUserId: integer("targetUserId").notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  reason: text("reason"),
  duration: integer("duration"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ModerationLog = typeof moderationLogs.$inferSelect;
export type InsertModerationLog = typeof moderationLogs.$inferInsert;

/**
 * Conversations
 */
export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  user1Id: integer("user1Id").notNull(),
  user2Id: integer("user2Id").notNull(),
  lastMessageAt: timestamp("lastMessageAt").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = typeof conversations.$inferInsert;

/**
 * Messages
 */
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversationId").notNull(),
  senderId: integer("senderId").notNull(),
  receiverId: integer("receiverId").notNull(),
  content: text("content").notNull(),
  isRead: integer("isRead").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Message = typeof messages.$inferSelect;
export type InsertMessage = typeof messages.$inferInsert;

/**
 * Email Verification Tokens
 */
export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type EmailVerificationToken = typeof emailVerificationTokens.$inferSelect;
export type InsertEmailVerificationToken = typeof emailVerificationTokens.$inferInsert;

/**
 * Password Reset Tokens
 */
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  used: integer("used").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type InsertPasswordResetToken = typeof passwordResetTokens.$inferInsert;

/**
 * Refresh Tokens
 */
export const refreshTokens = pgTable("refresh_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  token: varchar("token", { length: 500 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  revoked: integer("revoked").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type RefreshToken = typeof refreshTokens.$inferSelect;
export type InsertRefreshToken = typeof refreshTokens.$inferInsert;

/**
 * Course Purchases
 */
export const coursePurchases = pgTable("course_purchases", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  courseId: integer("courseId").notNull(),
  amount: integer("amount").notNull(),
  currency: varchar("currency", { length: 3 }).default("BRL").notNull(),
  stripePaymentIntentId: varchar("stripePaymentIntentId", { length: 255 }),
  status: coursePurchaseStatusEnum("status").default("pending").notNull(),
  purchasedAt: timestamp("purchasedAt").defaultNow().notNull(),
});

export type CoursePurchase = typeof coursePurchases.$inferSelect;
export type InsertCoursePurchase = typeof coursePurchases.$inferInsert;

/**
 * Admin Permissions
 */
export const adminPermissions = pgTable("admin_permissions", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull().unique(),
  manageCourses: integer("manageCourses").default(0).notNull(),
  manageStudents: integer("manageStudents").default(0).notNull(),
  manageContent: integer("manageContent").default(0).notNull(),
  manageAdmins: integer("manageAdmins").default(0).notNull(),
  manageSettings: integer("manageSettings").default(0).notNull(),
  viewAnalytics: integer("viewAnalytics").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type AdminPermission = typeof adminPermissions.$inferSelect;
export type InsertAdminPermission = typeof adminPermissions.$inferInsert;

/**
 * Subscriptions (manual/admin-managed)
 */
export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  plan: subscriptionPlanEnum("plan").default("free").notNull(),
  status: subscriptionStateEnum("status").default("active").notNull(),
  startDate: timestamp("startDate").defaultNow().notNull(),
  endDate: timestamp("endDate"),
  trialEndDate: timestamp("trialEndDate"),
  autoRenew: integer("autoRenew").default(1).notNull(),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }),
  stripePriceId: varchar("stripePriceId", { length: 255 }),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Subscription = typeof subscriptions.$inferSelect;
export type InsertSubscription = typeof subscriptions.$inferInsert;

/**
 * Payment History
 */
export const paymentHistory = pgTable("payment_history", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  subscriptionId: integer("subscriptionId"),
  amount: integer("amount").notNull(),
  currency: varchar("currency", { length: 3 }).default("BRL").notNull(),
  status: paymentStatusEnum("status").default("pending").notNull(),
  paymentMethod: varchar("paymentMethod", { length: 64 }),
  stripePaymentIntentId: varchar("stripePaymentIntentId", { length: 255 }),
  stripeInvoiceId: varchar("stripeInvoiceId", { length: 255 }),
  /** Estado bruto reportado pelo provedor (invoice.paid, PAYMENT_OVERDUE etc.). */
  providerStatus: varchar("providerStatus", { length: 64 }),
  /** URL da fatura/pagamento, quando o provedor oferece uma. */
  paymentUrl: text("paymentUrl"),
  /** Vencimento no fuso/data local do provedor (YYYY-MM-DD). */
  dueDate: varchar("dueDate", { length: 10 }),
  paidAt: timestamp("paidAt"),
  refundedAmount: integer("refundedAmount").default(0).notNull(),
  providerSubscriptionId: varchar("providerSubscriptionId", { length: 255 }),
  checkoutSessionId: varchar("checkoutSessionId", { length: 255 }),
  planSlug: varchar("planSlug", { length: 32 }),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PaymentHistory = typeof paymentHistory.$inferSelect;
export type InsertPaymentHistory = typeof paymentHistory.$inferInsert;

/** Stripe — idempotência e recuperação de webhooks financeiros. */
export const stripeWebhookEvents = pgTable("stripeWebhookEvents", {
  eventId: varchar("eventId", { length: 255 }).primaryKey(),
  event: varchar("event", { length: 100 }).notNull(),
  status: varchar("status", { length: 16 }).default("processing").notNull(),
  error: text("error"),
  payload: text("payload").notNull(),
  receivedAt: timestamp("receivedAt").defaultNow().notNull(),
  processedAt: timestamp("processedAt"),
});

/**
 * Referrals
 */
export const referrals = pgTable("referrals", {
  id: serial("id").primaryKey(),
  referrerId: integer("referrerId").notNull(),
  referredUserId: integer("referredUserId"),
  referralCode: varchar("referralCode", { length: 32 }).notNull(),
  status: referralStatusEnum("status").default("pending").notNull(),
  planPurchased: referralPlanEnum("planPurchased"),
  pointsAwarded: integer("pointsAwarded").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  confirmedAt: timestamp("confirmedAt"),
});

export type Referral = typeof referrals.$inferSelect;
export type InsertReferral = typeof referrals.$inferInsert;

/**
 * Points Transactions
 */
export const pointsTransactions = pgTable("pointsTransactions", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  amount: integer("amount").notNull(),
  type: pointsTypeEnum("type").notNull(),
  description: text("description"),
  referralId: integer("referralId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PointsTransaction = typeof pointsTransactions.$inferSelect;
export type InsertPointsTransaction = typeof pointsTransactions.$inferInsert;

/**
 * Cashback Requests
 */
export const cashbackRequests = pgTable("cashbackRequests", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  pointsAmount: integer("pointsAmount").notNull(),
  cashAmount: integer("cashAmount").notNull(),
  status: cashbackStatusEnum("status").default("pending").notNull(),
  paymentMethod: cashbackPaymentEnum("paymentMethod").notNull(),
  pixKey: varchar("pixKey", { length: 255 }),
  bankDetails: text("bankDetails"),
  adminNotes: text("adminNotes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  processedAt: timestamp("processedAt"),
  processedBy: integer("processedBy"),
});

export type CashbackRequest = typeof cashbackRequests.$inferSelect;
export type InsertCashbackRequest = typeof cashbackRequests.$inferInsert;

/**
 * Admin Invites
 */
export const adminInvites = pgTable("adminInvites", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  role: adminRoleEnum("role").default("admin").notNull(),
  token: varchar("token", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  invitedBy: integer("invitedBy").notNull(),
  acceptedAt: timestamp("acceptedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AdminInvite = typeof adminInvites.$inferSelect;
export type InsertAdminInvite = typeof adminInvites.$inferInsert;

/**
 * Appointments
 */
export const appointments = pgTable("appointments", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  programType: varchar("programType", { length: 100 }),
  startTime: timestamp("startTime").notNull(),
  endTime: timestamp("endTime").notNull(),
  duration: integer("duration").notNull(),
  status: appointmentStatusEnum("status").default("scheduled").notNull(),
  location: varchar("location", { length: 255 }),
  notes: text("notes"),
  reminderSent: integer("reminderSent").default(0).notNull(),
  cancelledBy: integer("cancelledBy"),
  cancelReason: text("cancelReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Appointment = typeof appointments.$inferSelect;
export type InsertAppointment = typeof appointments.$inferInsert;

/**
 * User Settings
 */
export const userSettings = pgTable("userSettings", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull().unique(),
  emailNotifications: integer("emailNotifications").default(1).notNull(),
  smsNotifications: integer("smsNotifications").default(0).notNull(),
  pushNotifications: integer("pushNotifications").default(1).notNull(),
  reminderEmail: integer("reminderEmail").default(1).notNull(),
  reminderSms: integer("reminderSms").default(0).notNull(),
  marketingEmails: integer("marketingEmails").default(0).notNull(),
  profilePublic: integer("profilePublic").default(0).notNull(),
  shareProgress: integer("shareProgress").default(0).notNull(),
  allowAnalytics: integer("allowAnalytics").default(1).notNull(),
  darkMode: integer("darkMode").default(0).notNull(),
  fontSize: varchar("fontSize", { length: 20 }).default("medium").notNull(),
  highContrast: integer("highContrast").default(0).notNull(),
  reduceMotion: integer("reduceMotion").default(0).notNull(),
  language: varchar("language", { length: 10 }).default("pt-BR").notNull(),
  timezone: varchar("timezone", { length: 50 }).default("America/Sao_Paulo").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type UserSetting = typeof userSettings.$inferSelect;
export type InsertUserSetting = typeof userSettings.$inferInsert;

/**
 * Activity Logs (LGPD compliance)
 */
export const activityLogs = pgTable("activityLogs", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  entity: varchar("entity", { length: 100 }),
  entityId: integer("entityId"),
  details: text("details"),
  ipAddress: varchar("ipAddress", { length: 45 }),
  userAgent: text("userAgent"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ActivityLog = typeof activityLogs.$inferSelect;
export type InsertActivityLog = typeof activityLogs.$inferInsert;

/**
 * Notifications
 */
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  type: notificationTypeEnum("type").default("info").notNull(),
  read: integer("read").default(0).notNull(),
  actionUrl: varchar("actionUrl", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

/**
 * Lesson Materials — Material de Apoio por aula
 * Admin faz upload de PDFs, e-books, áudios, planos de ação etc.
 */
export const materialTypeEnum = pgEnum("material_type", [
  "pdf", "ebook", "audio", "video", "spreadsheet", "other"
]);

export const lessonMaterials = pgTable("lessonMaterials", {
  id: serial("id").primaryKey(),
  lessonId: integer("lessonId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  fileUrl: text("fileUrl").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  fileType: materialTypeEnum("fileType").default("pdf").notNull(),
  fileSizeBytes: integer("fileSizeBytes"),
  order: integer("order").default(0).notNull(),
  isPublished: integer("isPublished").default(1).notNull(),
  uploadedBy: integer("uploadedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type LessonMaterial = typeof lessonMaterials.$inferSelect;
export type InsertLessonMaterial = typeof lessonMaterials.$inferInsert;

/**
 * User Material Progress — aluno marca material como concluído
 */
export const userMaterialProgress = pgTable("userMaterialProgress", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  materialId: integer("materialId").notNull(),
  completedAt: timestamp("completedAt").defaultNow().notNull(),
});

export type UserMaterialProgress = typeof userMaterialProgress.$inferSelect;
export type InsertUserMaterialProgress = typeof userMaterialProgress.$inferInsert;

/**
 * Mental Exercises — Exercícios de Fortalecimento Mental por aula
 */
export const exerciseTypeEnum = pgEnum("exercise_type", [
  "thought_restructuring",
  "resilience",
  "self_confidence",
  "victory_diary",
  "emotional_control",
  "gratitude",
  "future_visualization"
]);

export const lessonExercises = pgTable("lessonExercises", {
  id: serial("id").primaryKey(),
  lessonId: integer("lessonId").notNull(),
  type: exerciseTypeEnum("type").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  order: integer("order").default(0).notNull(),
  isPublished: integer("isPublished").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type LessonExercise = typeof lessonExercises.$inferSelect;
export type InsertLessonExercise = typeof lessonExercises.$inferInsert;

/**
 * Exercise Responses — respostas dos alunos aos exercícios
 */
export const exerciseResponses = pgTable("exerciseResponses", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  exerciseId: integer("exerciseId").notNull(),
  lessonId: integer("lessonId").notNull(),
  responses: text("responses").notNull(), // JSON com as respostas por campo
  completedAt: timestamp("completedAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type ExerciseResponse = typeof exerciseResponses.$inferSelect;
export type InsertExerciseResponse = typeof exerciseResponses.$inferInsert;

/**
 * AI Analysis — análise de respostas de exercícios pela IA Mentora (Gemini)
 */
export const aiAnalyses = pgTable("aiAnalyses", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  exerciseId: integer("exerciseId").notNull(),
  lessonId: integer("lessonId").notNull(),
  analysis: text("analysis").notNull(), // texto gerado pelo Gemini
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AiAnalysis = typeof aiAnalyses.$inferSelect;
export type InsertAiAnalysis = typeof aiAnalyses.$inferInsert;

/**
 * Course Groups — Agrupamento de módulos/aulas dentro de um curso
 */
export const courseGroups = pgTable("courseGroups", {
  id: serial("id").primaryKey(),
  courseId: integer("courseId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  subtitle: varchar("subtitle", { length: 255 }),
  description: text("description"),
  coverUrl: text("coverUrl"),
  order: integer("order").default(0).notNull(),
  isPublished: integer("isPublished").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type CourseGroup = typeof courseGroups.$inferSelect;
export type InsertCourseGroup = typeof courseGroups.$inferInsert;

/**
 * Course Group Lessons — vínculo entre grupos e aulas
 */
export const courseGroupLessons = pgTable("courseGroupLessons", {
  id: serial("id").primaryKey(),
  groupId: integer("groupId").notNull(),
  lessonId: integer("lessonId").notNull(),
  order: integer("order").default(0).notNull(),
});

export type CourseGroupLesson = typeof courseGroupLessons.$inferSelect;
export type InsertCourseGroupLesson = typeof courseGroupLessons.$inferInsert;

/**
 * Content Collections — Agrupamentos independentes de conteúdo
 * Entidade própria que pode agregar aulas de qualquer curso/módulo
 */
export const contentCollections = pgTable("contentCollections", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  subtitle: varchar("subtitle", { length: 255 }),
  description: text("description"),
  coverUrl: text("coverUrl"),
  order: integer("order").default(0).notNull(),
  isActive: integer("isActive").default(1).notNull(),
  totalDuration: integer("totalDuration").default(0).notNull(),
  /** Venda avulsa (centavos). Colunas criadas em tempo de execução (server/programaVenda.ts). */
  priceCents: integer("priceCents"),
  originalPriceCents: integer("originalPriceCents"),
  headline: varchar("headline", { length: 255 }),
  salesDescription: text("salesDescription"),
  forWhom: text("forWhom"),
  learnings: text("learnings"),
  ctaText: varchar("ctaText", { length: 120 }),
  createdBy: integer("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type ContentCollection = typeof contentCollections.$inferSelect;
export type InsertContentCollection = typeof contentCollections.$inferInsert;

/**
 * Content Collection Items — vínculos entre coleção e aulas
 * Mantém apenas referências, sem duplicar arquivos
 */
export const contentCollectionItems = pgTable("contentCollectionItems", {
  id: serial("id").primaryKey(),
  collectionId: integer("collectionId").notNull(),
  lessonId: integer("lessonId").notNull(),
  order: integer("order").default(0).notNull(),
  addedAt: timestamp("addedAt").defaultNow().notNull(),
});

export type ContentCollectionItem = typeof contentCollectionItems.$inferSelect;
export type InsertContentCollectionItem = typeof contentCollectionItems.$inferInsert;

/**
 * Content Collection History — histórico de alterações
 */
export const contentCollectionHistory = pgTable("contentCollectionHistory", {
  id: serial("id").primaryKey(),
  collectionId: integer("collectionId").notNull(),
  action: varchar("action", { length: 50 }).notNull(),
  detail: text("detail"),
  performedBy: integer("performedBy"),
  performedAt: timestamp("performedAt").defaultNow().notNull(),
});

/**
 * Asaas — vínculo entre usuário e assinatura criada no Asaas
 * (tabela própria para não alterar a tabela `subscriptions` existente)
 */
export const asaasAccounts = pgTable("asaasAccounts", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  asaasCustomerId: varchar("asaasCustomerId", { length: 64 }).notNull(),
  asaasSubscriptionId: varchar("asaasSubscriptionId", { length: 64 }).notNull().unique(),
  planSlug: varchar("planSlug", { length: 32 }).notNull(),
  status: varchar("status", { length: 16 }).default("pending").notNull(), // pending | active | paused | cancelled
  overdueSince: timestamp("overdueSince"), // início do atraso (carência antes de pausar o acesso)
  remindersSent: integer("remindersSent").default(0).notNull(), // lembretes da 1ª cobrança já enviados
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

/**
 * Asaas — eventos de webhook recebidos (idempotência + reprocessamento)
 */
export const asaasWebhookEvents = pgTable("asaasWebhookEvents", {
  eventId: varchar("eventId", { length: 100 }).primaryKey(),
  event: varchar("event", { length: 64 }).notNull(),
  paymentId: varchar("paymentId", { length: 64 }),
  subscriptionId: varchar("subscriptionId", { length: 64 }),
  status: varchar("status", { length: 16 }).default("processing").notNull(), // processing | done | error
  error: text("error"),
  payload: text("payload").notNull(),
  receivedAt: timestamp("receivedAt").defaultNow().notNull(),
  processedAt: timestamp("processedAt"),
});

/**
 * Teste pago (Asaas): o aluno paga um valor único e assiste 1 aula completa por alguns dias.
 * Não é assinatura: ao expirar, o caminho natural é assinar um plano.
 */
/**
 * Aula de entrada de cada curso: a única que vende no teste pago. Sem registro aqui,
 * vale a primeira aula paga publicada (com vídeo) do curso.
 */
export const trialEntryLessons = pgTable("trialEntryLessons", {
  courseId: integer("courseId").primaryKey(),
  lessonId: integer("lessonId").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const trialPasses = pgTable("trialPasses", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  lessonId: integer("lessonId").notNull(),
  courseId: integer("courseId").notNull(),
  asaasCustomerId: varchar("asaasCustomerId", { length: 64 }).notNull(),
  asaasPaymentId: varchar("asaasPaymentId", { length: 64 }).notNull().unique(),
  invoiceUrl: text("invoiceUrl"),
  dueDate: varchar("dueDate", { length: 10 }), // YYYY-MM-DD (São Paulo) da cobrança
  amountCents: integer("amountCents").notNull(),
  status: varchar("status", { length: 16 }).default("pending").notNull(), // pending | active | cancelled | refunded
  remindersSent: integer("remindersSent").default(0).notNull(), // lembretes de pagamento já enviados
  paidAt: timestamp("paidAt"),
  expiresAt: timestamp("expiresAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

/**
 * E-mails automáticos já enviados (assinatura ativada, atraso, cancelamento...).
 * A chave identifica o fato que gerou o aviso (ex.: "pago:asaas:pay_123"), para
 * que webhook repetido ou reprocessado nunca mande o mesmo e-mail duas vezes.
 * Criada também em tempo de execução por server/emailAvisos.ts.
 */
export const emailAvisosEnviados = pgTable("emailAvisosEnviados", {
  chave: varchar("chave", { length: 200 }).primaryKey(),
  userId: integer("userId"),
  tipo: varchar("tipo", { length: 40 }).notNull(),
  resendId: varchar("resendId", { length: 100 }),
  enviadoEm: timestamp("enviadoEm").defaultNow().notNull(),
});

/**
 * Caixa de e-mail do admin (/admin/emails): mensagens recebidas em contato@.
 * O Resend só avisa (webhook) ou lista; o corpo é buscado pela API e guardado
 * aqui. Anexos: só metadados em JSON, o link de download é gerado na hora.
 * Criada também em tempo de execução por server/caixaEmail.ts.
 */
export const emailRecebidos = pgTable("emailRecebidos", {
  id: serial("id").primaryKey(),
  resendEmailId: varchar("resendEmailId", { length: 100 }).notNull().unique(),
  remetente: varchar("remetente", { length: 320 }).notNull(),
  destinatario: text("destinatario"),
  assunto: varchar("assunto", { length: 500 }),
  corpoTexto: text("corpoTexto"),
  corpoHtml: text("corpoHtml"),
  anexos: text("anexos"), // JSON: [{ id, filename, size, contentType }]
  lida: boolean("lida").default(false).notNull(),
  respondida: boolean("respondida").default(false).notNull(),
  arquivada: boolean("arquivada").default(false).notNull(),
  excluida: boolean("excluida").default(false).notNull(), // lixeira (restaurável)
  caixaId: integer("caixaId"), // emailCaixas.id (setor que recebeu)
  recebidoEm: timestamp("recebidoEm").defaultNow().notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

/** E-mails escritos no admin (respostas e novos). Pasta "Enviados". */
export const emailEnviados = pgTable("emailEnviados", {
  id: serial("id").primaryKey(),
  mensagemOrigemId: integer("mensagemOrigemId"),
  destinatario: varchar("destinatario", { length: 320 }).notNull(),
  assunto: varchar("assunto", { length: 500 }),
  corpo: text("corpo").notNull(),
  resendId: varchar("resendId", { length: 100 }),
  enviadoPor: integer("enviadoPor"),
  caixaId: integer("caixaId"),
  remetente: varchar("remetente", { length: 320 }), // endereço que enviou (ex.: financeiro@)
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

/**
 * Caixas por setor (contato@, financeiro@, rh@, ti@, diretoria@...). O MX do
 * domínio aponta para o Resend, que recebe qualquer endereço @shadiahasan.com;
 * a mensagem entra na caixa cujo `endereco` bate com o destinatário. O que não
 * bate com nenhuma cai na caixa padrão.
 */
export const emailCaixas = pgTable("emailCaixas", {
  id: serial("id").primaryKey(),
  endereco: varchar("endereco", { length: 64 }).notNull().unique(), // parte antes do @, minúscula
  nome: varchar("nome", { length: 80 }).notNull(), // "Financeiro"
  nomeRemetente: varchar("nomeRemetente", { length: 120 }).notNull(), // "Financeiro · Shadia Hasan"
  copiaPara: varchar("copiaPara", { length: 320 }), // encaminha cópia de tudo que chega (opcional)
  padrao: boolean("padrao").default(false).notNull(),
  ordem: integer("ordem").default(0).notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

/**
 * Rascunhos da caixa de e-mail (/admin/emails). Criada em tempo de execução por
 * server/caixaEmailExtras.ts. Cada rascunho é de quem o escreveu (`criadoPor`).
 * tipo: novo | responder (responder guarda a mensagem de origem).
 */
export const emailRascunhos = pgTable("emailRascunhos", {
  id: serial("id").primaryKey(),
  criadoPor: integer("criadoPor").notNull(),
  tipo: varchar("tipo", { length: 12 }).notNull(),
  caixaId: integer("caixaId"),
  mensagemOrigemId: integer("mensagemOrigemId"),
  para: varchar("para", { length: 320 }).default("").notNull(),
  assunto: varchar("assunto", { length: 500 }).default("").notNull(),
  corpo: text("corpo").default("").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

/**
 * Modelos de e-mail reutilizáveis (nome + assunto + corpo, com variáveis
 * {{empresa}}, {{setor}}, {{cidade}} etc.). Compartilhados entre os admins.
 * Criada em tempo de execução por server/caixaEmailExtras.ts.
 */
export const emailModelos = pgTable("emailModelos", {
  id: serial("id").primaryKey(),
  nome: varchar("nome", { length: 120 }).notNull(),
  assunto: varchar("assunto", { length: 300 }).default("").notNull(),
  corpo: text("corpo").notNull(),
  criadoPor: integer("criadoPor"),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

/**
 * Configurações do site (chave/valor). Criada em tempo de execução por server/programaVenda.ts.
 * Chaves: modeloComercial ("assinatura" | "avulso"), metodosPagamentoAvulso (JSON).
 */
export const siteSettings = pgTable("siteSettings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
  updatedBy: integer("updatedBy"),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

/**
 * Compra avulsa de Programa (contentCollections). Criada em tempo de execução por
 * server/programaVenda.ts. status: pending | active | refunded | revoked | cancelled.
 * origem: asaas | manual. Direito independente da assinatura.
 */
export const programaCompras = pgTable("programaCompras", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  collectionId: integer("collectionId").notNull(),
  origem: varchar("origem", { length: 16 }).default("asaas").notNull(),
  asaasCustomerId: varchar("asaasCustomerId", { length: 64 }),
  asaasPaymentId: varchar("asaasPaymentId", { length: 64 }).notNull().unique(),
  billingType: varchar("billingType", { length: 16 }),
  invoiceUrl: text("invoiceUrl"),
  dueDate: varchar("dueDate", { length: 10 }),
  amountCents: integer("amountCents").notNull(),
  status: varchar("status", { length: 16 }).default("pending").notNull(),
  paidAt: timestamp("paidAt"),
  revokedAt: timestamp("revokedAt"),
  revokedReason: text("revokedReason"),
  grantedBy: integer("grantedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

/** Por que a pessoa fechou o pagamento sem concluir (anônimo). Ver server/routers/desistencia.ts. */
export const desistenciasCompra = pgTable("desistenciasCompra", {
  id: serial("id").primaryKey(),
  lessonId: integer("lessonId").notNull(),
  motivo: varchar("motivo", { length: 20 }).notNull(),
  texto: varchar("texto", { length: 300 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
