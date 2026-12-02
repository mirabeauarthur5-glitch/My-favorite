export type Profile = {
  id: string;
  display_name: string;
  avatar_path: string | null;
  show_presence: boolean;
  show_read_receipts: boolean;
  bio?: string | null;
  birthday?: string | null;
  words?: string[] | null;
  password_set?: boolean;
};

export type MediaAsset = {
  id: string;
  owner_id: string;
  kind: "image" | "audio" | "file";
  bucket: string;
  path: string;
  mime_type: string;
  size_bytes: number;
  original_name: string | null;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  waveform: number[] | null;
};

export type MessageKind = "text" | "audio" | "image" | "file" | "location" | "challenge" | "link" | "gif" | "sticker";

export type Message = {
  id: string;
  client_id: string;
  conversation_id: string;
  sender_id: string;
  kind: MessageKind;
  body: string | null;
  media_id: string | null;
  reply_to_id: string | null;
  metadata: Record<string, unknown>;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  pending?: boolean;
  failed?: boolean;
};

export type Reaction = { message_id: string; user_id: string; emoji: string };

export type ChallengeStatus = "proposed" | "accepted" | "postponed" | "declined" | "replaced" | "completed";
export type ChallengeCategory = "complicite" | "creativite" | "decouverte" | "audace_douce" | "photo" | "audio" | "improvisation";
export type ResponseType = "text" | "photo" | "audio" | "any";

export type ChallengeTemplate = {
  id: string;
  category: ChallengeCategory;
  prompt: string;
  response_type: ResponseType;
  duration_seconds: number | null;
};

export type Challenge = {
  id: string;
  template_id: string | null;
  category: ChallengeCategory;
  prompt: string;
  response_type: ResponseType;
  duration_seconds: number | null;
  created_by: string;
  assignee_id: string;
  status: ChallengeStatus;
  postponed_until: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  validated_at: string | null;
  replaced_by: string | null;
  message_id: string | null;
  created_at: string;
};

export type ChallengeEvent = {
  id: string;
  challenge_id: string;
  actor_id: string;
  type: string;
  body: string | null;
  media_id: string | null;
  created_at: string;
};

export type Moment = {
  id: string;
  created_by: string;
  kind: "photo" | "audio" | "text" | "challenge" | "event";
  title: string | null;
  body: string | null;
  media_id: string | null;
  happened_on: string;
  created_at: string;
};

export type Surprise = {
  id: string;
  sender_id: string;
  recipient_id: string;
  kind: "note" | "letter" | "delayed" | "surprise";
  title: string;
  body: string | null;
  media_id: string | null;
  available_at: string;
  cancelled_at: string | null;
  opened_at: string | null;
  created_at: string;
  anonymous?: boolean;
};

export const CATEGORY_LABEL: Record<ChallengeCategory, string> = {
  complicite: "Complicité",
  creativite: "Créativité",
  decouverte: "Découverte",
  audace_douce: "Audace douce",
  photo: "Photo",
  audio: "Audio",
  improvisation: "Improvisation",
};

export const STATUS_LABEL: Record<ChallengeStatus, string> = {
  proposed: "Proposé",
  accepted: "Accepté",
  postponed: "Reporté",
  declined: "Refusé",
  replaced: "Remplacé",
  completed: "Terminé",
};
