export type DecisionOutcome = "SEND" | "SKIP" | "POSTPONE" | "CANCEL" | "BLOCK";

export type ConsentClass = "service" | "transactional" | "marketing";

export type CommunicationTypeRow = {
  id: string;
  name: string;
  description: string | null;
  purpose: string;
  priority: number;
  consent_class: ConsentClass;
  channel: string;
  active: boolean;
};

export type EngagementUserState = {
  user_id: string;
  behaviour_tags: string[];
  inferred_intents: string[];
  preferred_categories: string[];
  discovered_features: string[];
  registered_at: string | null;
  last_active_at: string | null;
  last_meaningful_activity_at: string | null;
  total_sessions: number;
  profile_completion_status: string;
  tasks_viewed: number;
  tasks_created: number;
  tasks_with_responses: number;
  tasks_without_responses: number;
  tasks_completed: number;
  offers_viewed: number;
  offers_created: number;
  task_responses_sent: number;
  matches_created: number;
  messages_sent: number;
  unread_messages: number;
  community_posts_viewed: number;
  community_interactions: number;
  activation_status: "unactivated" | "exploring" | "activated" | "highly_engaged";
  current_journey_id: string | null;
  journey_day: number | null;
  last_email_sent_at: string | null;
  last_email_clicked_at: string | null;
  engagement_emails_sent_7d: number;
  engagement_emails_sent_onboarding: number;
};

export type CommunicationSettings = {
  emergency_pause: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  max_engagement_per_48h: number;
  max_engagement_per_7d: number;
  max_onboarding_engagement: number;
  daily_send_limit: number | null;
  monthly_send_limit: number | null;
  default_from_email: string;
  default_reply_to: string | null;
  provider: string;
  test_recipients: string[];
};

export type CommunicationCandidate = {
  userId: string;
  communicationTypeId: string;
  origin: string;
  enrollmentId?: string | null;
  stepId?: string | null;
  excludeJobId?: string | null;
  payload?: Record<string, unknown>;
  dedupeKey?: string;
  scheduledFor?: Date;
  priority?: number;
};

export const MEANINGFUL_ACTIVATION_EVENTS = new Set([
  "task.published",
  "offer.published",
  "task.response_sent",
  "match.created",
  "helper.went_available",
]);
