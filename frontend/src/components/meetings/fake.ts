// Phase 1 only: a pretend backend that keeps meetings in memory, so the screens can be built
// and reviewed before the real API exists. It also acts out processing (uploading, then
// transcribing, then summarizing) with timers, so every state can be seen.
import type { MeetingsApi } from "./api";
import type { Meeting, MeetingListItem, MeetingPatch, Segment, Settings, Speaker, Summary } from "./types";

const MIN = 60000;
const PRICE_PER_AUDIO_MINUTE = 0.0045; // gpt-transcribe, see the README

// A time `daysAgo` days back at hour:minute. For today, a time this many hours back instead,
// so the made up meetings are never in the future.
function at(daysAgo: number, hour: number, minute: number): string {
  if (daysAgo === 0) return new Date(Date.now() - (hour * 60 + minute) * MIN).toISOString();
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86400000).toISOString();

function usage(ms: number, input = 9000, output = 900) {
  const cost = (ms / MIN) * PRICE_PER_AUDIO_MINUTE + (input * 0.1 + output * 0.5) / 1e6;
  return { audio_seconds: Math.round(ms / 1000), input_tokens: input, output_tokens: output, cost_usd: cost };
}

// The markdown the backend will build from the structured summary
export function summaryToMarkdown(s: Summary, lang: "en" | "id" = "en"): string {
  const t = lang === "id"
    ? { overview: "Ringkasan", points: "Poin penting", decisions: "Keputusan", actions: "Tindak lanjut", questions: "Pertanyaan terbuka", none: "Tidak ada." }
    : { overview: "Overview", points: "Key points", decisions: "Decisions", actions: "Action items", questions: "Open questions", none: "None." };
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : t.none);
  const actions = s.action_items.length
    ? s.action_items.map((a) => `- [${a.done ? "x" : " "}] ${a.owner ? `**${a.owner}:** ` : ""}${a.text}`).join("\n")
    : t.none;
  return [
    `## ${t.overview}`, s.overview,
    `## ${t.points}`, list(s.key_points),
    `## ${t.decisions}`, list(s.decisions),
    `## ${t.actions}`, actions,
    `## ${t.questions}`, list(s.open_questions),
  ].join("\n\n");
}

function seg(lines: Array<[number, number | null, string]>): Segment[] {
  return lines.map(([startSec, speaker, text], i) => ({
    id: i + 1,
    start_ms: startSec * 1000,
    end_ms: (lines[i + 1]?.[0] ?? startSec + 20) * 1000,
    text,
    speaker_id: speaker,
  }));
}

function base(id: string, title: string, created: string, ms: number): Meeting {
  return {
    id, title, created_at: created, updated_at: created, status: "done", folder: null, duration_ms: ms,
    attendees: [], notes: "", summary: null, summary_markdown: null, speakers: [], segments: [],
    languages: ["en"], error: null, keep_audio: false, audio_expires_at: addDays(created, 7),
    has_audio: true, audio_url: null, usage: usage(ms),
  };
}

function seed(): Meeting[] {
  const product: Summary = {
    title: "Weekly product sync",
    overview: "The team checked progress on the new onboarding flow and agreed to move the launch by one week, so the sign up screens can be tested with five real users first.",
    key_points: [
      "Onboarding designs are finished. Dina shared the last two screens on Monday.",
      "The sign up API is ready, but the email check is still slow (about 4 seconds).",
      "Support tickets about passwords dropped by 30% after the reset email was rewritten.",
    ],
    decisions: ["Launch moves from 14 to 21 December.", "Test the flow with five users before launch."],
    action_items: [
      { owner: "Dina", text: "Send the final onboarding screens to engineering by Thursday.", done: false },
      { owner: "Marco", text: "Find out why the email check takes 4 seconds.", done: false },
      { owner: "Arzy", text: "Book five user tests for next week.", done: true },
    ],
    open_questions: ["Do we need a Bahasa Indonesia version for the first launch?"],
  };
  const speakers: Speaker[] = [
    { id: 1, label: "Speaker 1", display_name: "Arzy" },
    { id: 2, label: "Speaker 2", display_name: "Dina" },
    { id: 3, label: "Speaker 3", display_name: null },
  ];
  const a: Meeting = {
    ...base("m-product", "Weekly product sync", at(0, 3, 0), 38 * MIN),
    folder: "Work",
    attendees: ["Arzy", "Dina", "Marco"],
    notes: "- Launch date?\n- Ask Marco about the **email check**\n- [ ] Share the test plan",
    summary: product,
    summary_markdown: summaryToMarkdown(product),
    speakers,
    segments: seg([
      [0, 1, "Okay, let's start. Main thing today is the onboarding flow and whether we keep the launch date."],
      [9, 2, "The designs are done. I shared the last two screens on Monday, the welcome screen and the team invite."],
      [21, 1, "Great. Marco, how is the sign up API looking?"],
      [26, 3, "It works, but the email check is slow. About four seconds on a cold start, which feels broken."],
      [40, 2, "Four seconds is a lot on a phone. People will tap twice."],
      [47, 1, "Then I'd rather move the launch a week and test with real users first. Five people is enough."],
      [61, 3, "That works for me. I can look into the email check this week."],
      [70, 2, "I'll send the final screens by Thursday so you have them before the tests."],
      [82, 1, "Good news on support too. Password tickets are down about thirty percent since we rewrote the reset email."],
      [97, 2, "Do we need the Indonesian version for the first launch, or can it wait?"],
      [105, 1, "Let's leave that open and decide next week. So, launch on the twenty first. Thanks everyone."],
    ]),
    usage: usage(38 * MIN, 12400, 1100),
  };

  const rapat: Summary = {
    title: "Rapat tim data: rencana Q1",
    overview: "Tim membahas prioritas data untuk Q1. Fokus utama adalah membersihkan pipeline penjualan dan membuat dashboard mingguan untuk tim marketing.",
    key_points: [
      "Pipeline penjualan masih punya data ganda sekitar 3% per minggu.",
      "Marketing butuh dashboard mingguan, bukan laporan bulanan.",
      "Model forecast lama bisa dipakai sampai Februari.",
    ],
    decisions: ["Data ganda diperbaiki dulu sebelum dashboard dibuat.", "Dashboard pakai data harian, di-refresh setiap pagi jam 6."],
    action_items: [
      { owner: "Rina", text: "Cek sumber data ganda di tabel orders.", done: false },
      { owner: "Arzy", text: "Buat draft dashboard untuk dicek marketing.", done: false },
    ],
    open_questions: ["Siapa yang pegang model forecast setelah Februari?"],
  };
  const b: Meeting = {
    ...base("m-rapat", "Rapat tim data: rencana Q1", at(1, 14, 0), 52 * MIN),
    folder: "Work",
    attendees: ["Rina", "Arzy", "Pak Budi"],
    languages: ["id", "en"],
    summary: rapat,
    summary_markdown: summaryToMarkdown(rapat, "id"),
    segments: seg([
      [0, null, "Oke, kita mulai ya. Hari ini kita bahas rencana Q1 untuk tim data."],
      [8, null, "Yang paling urgent itu pipeline penjualan, karena masih ada duplicate rows sekitar tiga persen per minggu."],
      [22, null, "Marketing juga minta dashboard mingguan, not monthly reports anymore."],
      [35, null, "Jadi kita fix data ganda dulu, baru bikin dashboard. Setuju?"],
      [44, null, "Setuju. Refresh-nya setiap pagi jam enam saja."],
    ]),
    usage: usage(52 * MIN, 15800, 1200),
  };

  const c: Meeting = {
    ...base("m-client", "Client call, Harbour Analytics", at(0, 1, 10), 27 * MIN),
    status: "failed",
    error: "The transcription service did not answer in time. Your audio is safe, so you can try again.",
    attendees: ["Sam (Harbour)"],
    notes: "Wants the report in **PDF** and Excel.",
    usage: { audio_seconds: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0 },
  };

  const thesis: Summary = {
    title: "Thesis check-in",
    overview: "Short check-in on chapter 3. The method is fine, but the results section needs one more baseline.",
    key_points: ["Chapter 3 method is approved.", "Add a simple baseline so the results have something to compare with."],
    decisions: ["Use logistic regression as the baseline."],
    action_items: [{ owner: "Arzy", text: "Send chapter 3 with the baseline by 20 December.", done: false }],
    open_questions: [],
  };
  const d: Meeting = {
    ...base("m-thesis", "Thesis check-in with supervisor", at(4, 15, 0), 24 * MIN),
    folder: "UTS",
    attendees: ["Dr. Lee"],
    keep_audio: true,
    audio_expires_at: null,
    summary: thesis,
    summary_markdown: summaryToMarkdown(thesis),
    segments: seg([
      [0, null, "So I read chapter three. The method is fine, I'm happy with it."],
      [12, null, "But the results need a baseline. Right now there's nothing to compare your model with."],
      [25, null, "Logistic regression would be enough. Can you have that by the twentieth?"],
    ]),
    usage: usage(24 * MIN, 6100, 600),
  };

  const practice: Summary = {
    title: "Interview practice",
    overview: "Practice for a data engineering interview. Answers were clear, but the system design answer went too deep too early.",
    key_points: ["Good STAR stories for teamwork questions.", "System design: start with the big picture, then go deeper."],
    decisions: [],
    action_items: [{ owner: null, text: "Practise one system design question each day this week.", done: false }],
    open_questions: [],
  };
  const e: Meeting = {
    ...base("m-practice", "Interview practice", at(12, 19, 30), 31 * MIN),
    has_audio: false,
    audio_expires_at: null,
    summary: practice,
    summary_markdown: summaryToMarkdown(practice),
    segments: seg([
      [0, null, "Tell me about a time you disagreed with your team."],
      [6, null, "At my internship, we had two ways to load the sales data..."],
    ]),
    usage: usage(31 * MIN, 7000, 500),
  };
  return [a, c, b, d, e];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const copy = <T>(value: T): T => structuredClone(value);

export function createFakeApi(): MeetingsApi {
  const meetings = new Map(seed().map((m) => [m.id, m]));
  let settings: Settings = { summary_language: "auto", consent_seen: false };

  const find = (id: string) => {
    const m = meetings.get(id);
    if (!m) throw new Error("Meeting not found");
    return m;
  };
  const touch = (m: Meeting) => (m.updated_at = new Date().toISOString());

  // Acts out the background job: transcribing, then summarizing, then done
  function process(m: Meeting) {
    m.status = "uploading";
    setTimeout(() => (m.status = "transcribing"), 1200);
    setTimeout(() => (m.status = "summarizing"), 4500);
    setTimeout(() => {
      const fromNotes = m.notes
        .split("\n")
        .map((l) => l.replace(/^\s*([-*+]\s(\[[ xX]\]\s)?|#+\s)/, "").replace(/\*\*/g, "").trim())
        .filter(Boolean);
      const summary: Summary = {
        title: m.title,
        overview: "This is an example summary. In phase 3 it will come from the recording and your notes.",
        key_points: fromNotes.length ? fromNotes : ["Nothing was said that needed a note."],
        decisions: [],
        action_items: [{ owner: null, text: "Try the real recorder in phase 2.", done: false }],
        open_questions: [],
      };
      m.summary = summary;
      m.summary_markdown = summaryToMarkdown(summary);
      m.segments = seg([[0, null, "(An example transcript. The real one comes from your recording in phase 3.)"]]);
      m.status = "done";
      m.error = null;
      m.has_audio = m.duration_ms > 0;
      m.audio_expires_at = m.keep_audio || !m.has_audio ? null : addDays(m.created_at, 7);
      m.usage = usage(m.duration_ms, 2000, 300);
      touch(m);
    }, 7000);
  }

  const listItem = (m: Meeting): MeetingListItem => ({
    id: m.id, title: m.title, created_at: m.created_at, status: m.status, folder: m.folder, duration_ms: m.duration_ms,
  });

  return {
    async list() {
      await sleep(250);
      return [...meetings.values()].sort((x, y) => y.created_at.localeCompare(x.created_at)).map(listItem);
    },
    async get(id) {
      await sleep(120);
      return copy(find(id));
    },
    async create() {
      await sleep(150);
      const now = new Date().toISOString();
      const m: Meeting = { ...base(crypto.randomUUID(), "", now, 0), status: "draft", has_audio: false, audio_expires_at: null, segments: [] };
      m.usage = { audio_seconds: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0 };
      meetings.set(m.id, m);
      return copy(m);
    },
    async update(id, patch: MeetingPatch) {
      await sleep(150);
      const m = find(id);
      const { speaker_names, ...fields } = patch;
      Object.assign(m, fields);
      if (speaker_names) {
        for (const s of m.speakers) if (s.id in speaker_names) s.display_name = speaker_names[s.id];
      }
      if ("keep_audio" in patch && m.has_audio) {
        m.audio_expires_at = m.keep_audio ? null : addDays(m.created_at, 7);
      }
      touch(m);
      return copy(m);
    },
    async remove(id) {
      await sleep(200);
      meetings.delete(id);
    },
    async startRecording(id) {
      await sleep(100);
      const m = find(id);
      m.status = "recording";
      return copy(m);
    },
    async finishRecording(id, durationMs) {
      await sleep(200);
      const m = find(id);
      m.duration_ms = durationMs;
      m.has_audio = durationMs > 0;
      m.audio_expires_at = m.keep_audio || !m.has_audio ? null : addDays(m.created_at, 7);
      process(m);
      return copy(m);
    },
    async retry(id) {
      await sleep(200);
      const m = find(id);
      if (m.status !== "failed") throw new Error("Only a failed meeting can be tried again");
      process(m);
      return copy(m);
    },
    async getSettings() {
      await sleep(80);
      return copy(settings);
    },
    async saveSettings(patch) {
      await sleep(120);
      settings = { ...settings, ...patch };
      return copy(settings);
    },
    async monthUsage() {
      await sleep(120);
      const now = new Date();
      const month = [...meetings.values()].filter((m) => {
        const d = new Date(m.created_at);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      return {
        meetings: month.length,
        audio_seconds: month.reduce((n, m) => n + m.usage.audio_seconds, 0),
        cost_usd: month.reduce((n, m) => n + m.usage.cost_usd, 0),
      };
    },
  };
}
