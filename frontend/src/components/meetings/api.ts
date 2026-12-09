// Everything the screens need from the backend. Phase 1 uses the fake in fake.ts.
// Later phases add the real one, which calls api.arrazy.com/v1/meetings with the login cookie.
import type { Meeting, MeetingListItem, MeetingPatch, MonthUsage, Settings } from "./types";

export interface MeetingsApi {
  list(): Promise<MeetingListItem[]>;
  get(id: string): Promise<Meeting>;
  create(): Promise<Meeting>;
  update(id: string, patch: MeetingPatch): Promise<Meeting>;
  remove(id: string): Promise<void>; // deletes the audio, transcript, summary and notes
  startRecording(id: string): Promise<Meeting>;
  finishRecording(id: string, durationMs: number): Promise<Meeting>; // starts transcribing
  retry(id: string): Promise<Meeting>; // runs a failed meeting again from where it stopped
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  monthUsage(): Promise<MonthUsage>;
}
