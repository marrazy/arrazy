// The shapes the Meeting notes screens work with. They match what the backend will return
// (api/routers/meetings.py), so the fake data in fake.ts can be swapped for the real API.

export type MeetingStatus =
  | "draft" // made, nothing recorded yet
  | "recording"
  | "uploading" // recording stopped, the last pieces of audio are still being sent
  | "transcribing"
  | "summarizing"
  | "done"
  | "failed";

export const PROCESSING: MeetingStatus[] = ["uploading", "transcribing", "summarizing"];

export type ActionItem = { text: string; owner: string | null; done: boolean };

// What the summary model returns. The page shows summary_markdown, which is made from this.
export type Summary = {
  title: string;
  overview: string;
  key_points: string[];
  decisions: string[];
  action_items: ActionItem[];
  open_questions: string[];
};

// A voice in the meeting. Empty until speaker labels are added (see the README).
export type Speaker = { id: number; label: string; display_name: string | null };

export type Segment = {
  id: number;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker_id: number | null;
};

export type Usage = {
  audio_seconds: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
};

export type MeetingListItem = {
  id: string;
  title: string;
  created_at: string; // ISO time
  status: MeetingStatus;
  folder: string | null;
  duration_ms: number;
};

export type Meeting = MeetingListItem & {
  updated_at: string;
  attendees: string[];
  notes: string; // markdown the user typed
  summary: Summary | null;
  summary_markdown: string | null;
  speakers: Speaker[];
  segments: Segment[];
  languages: string[]; // detected, e.g. ["en", "id"]
  error: string | null; // why processing failed, in plain words
  keep_audio: boolean; // false: the audio is deleted 7 days after the meeting
  audio_expires_at: string | null; // null when kept, or when there is no audio
  has_audio: boolean;
  audio_url: string | null;
  usage: Usage;
};

// Fields the page can change with updateMeeting()
export type MeetingPatch = Partial<
  Pick<Meeting, "title" | "folder" | "attendees" | "notes" | "keep_audio" | "summary_markdown">
> & { speaker_names?: Record<number, string | null> };

export type SummaryLanguage = "auto" | "en" | "id";

export type Settings = {
  summary_language: SummaryLanguage;
  consent_seen: boolean; // the "tell people you are recording" notice was accepted once
};

export type MonthUsage = { meetings: number; audio_seconds: number; cost_usd: number };
