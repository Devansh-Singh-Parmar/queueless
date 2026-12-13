import { promises as fs } from "fs";
import path from "path";
import { customAlphabet } from "nanoid";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type {
  AdminQueueState,
  PublicQueueState,
  Queue,
  QueueEntry,
  EntryView,
} from "./types";

const DEFAULT_WAIT_MINS = 3;
const GRACE_MS = 5 * 60 * 1000;
const MAX_SERVED_KEPT = 200;

const newCode = customAlphabet("ABCDEFGHJKMNPQRSTUVWXYZ23456789", 6);
const newKey = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 32);
const newEntryId = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 12);

type Loaded = { queue: Queue; version: number };

interface Backend {
  name: "supabase" | "file";
  get(code: string): Promise<Loaded | null>;
  save(queue: Queue, version: number): Promise<boolean>;
}

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase: Backend = {
  name: "supabase",
  async get(code) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/queues?code=eq.${encodeURIComponent(code)}&select=data,version`,
      { headers: sbHeaders(), cache: "no-store" },
    );
    if (!res.ok) throw new Error(`Supabase read failed (${res.status})`);
    const rows = (await res.json()) as { data: Queue; version: number }[];
    return rows[0] ? { queue: rows[0].data, version: rows[0].version } : null;
  },
  async save(queue, version) {
    if (version === 0) {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/queues`, {
        method: "POST",
        headers: { ...sbHeaders(), Prefer: "return=minimal" },
        body: JSON.stringify({ code: queue.code, data: queue, version: 1 }),
      });
      if (res.status === 409) return false;
      if (!res.ok) throw new Error(`Supabase insert failed (${res.status})`);
      return true;
    }
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/queues?code=eq.${encodeURIComponent(queue.code)}&version=eq.${version}`,
      {
        method: "PATCH",
        headers: { ...sbHeaders(), Prefer: "return=representation" },
        body: JSON.stringify({
          data: queue,
          version: version + 1,
          updated_at: new Date().toISOString(),
        }),
      },
    );
    if (!res.ok) throw new Error(`Supabase update failed (${res.status})`);
    return ((await res.json()) as unknown[]).length === 1;
  },
};

function sbHeaders() {
  return {
    apikey: SUPABASE_KEY ?? "",
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
  };
}

const DATA_FILE = path.join(process.cwd(), "data", "queues.json");
const globalStore = globalThis as unknown as {
  __queues?: Record<string, Queue>;
};

const file: Backend = {
  name: "file",
  async get(code) {
    if (!globalStore.__queues) {
      try {
        globalStore.__queues = JSON.parse(
          await fs.readFile(DATA_FILE, "utf8"),
        ) as Record<string, Queue>;
      } catch {
        globalStore.__queues = {};
      }
    }
    const queue = globalStore.__queues[code];
    return queue ? { queue, version: 1 } : null;
  },
  async save(queue) {
    const all = (globalStore.__queues ??= {});
    all[queue.code] = queue;
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(all, null, 2));
    return true;
  },
};

const backend: Backend = SUPABASE_URL && SUPABASE_KEY ? supabase : file;

export const storageName = backend.name;

async function mutate<T>(
  code: string,
  fn: (queue: Queue) => T,
): Promise<{ queue: Queue; result: T } | null> {
  const id = code.toUpperCase();
  for (let attempt = 0; attempt < 6; attempt++) {
    const loaded = await backend.get(id);
    if (!loaded) return null;
    const queue =
      backend.name === "file" ? loaded.queue : structuredClone(loaded.queue);
    const result = fn(queue);
    if (queue.served.length > MAX_SERVED_KEPT)
      queue.served = queue.served.slice(-MAX_SERVED_KEPT);
    if (await backend.save(queue, loaded.version)) return { queue, result };
  }
  throw new Error("Queue is busy, try again.");
}

function hashPass(pass: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pass, salt, 32).toString("hex")}`;
}

function checkPass(pass: string, stored: string | undefined): boolean {
  if (!stored) return false;
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(pass, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export async function createQueue(name: string, pass: string): Promise<Queue> {
  for (let i = 0; i < 5; i++) {
    const queue: Queue = {
      code: newCode(),
      name: name.trim(),
      adminKey: newKey(),
      passHash: hashPass(pass),
      createdAt: Date.now(),
      entries: [],
      serving: null,
      served: [],
    };
    if (await backend.save(queue, backend.name === "file" ? 1 : 0)) {
      if (backend.name === "file" || (await backend.get(queue.code)))
        return queue;
    }
  }
  throw new Error("Could not create queue.");
}

export async function getQueue(code: string): Promise<Queue | null> {
  const loaded = await backend.get(code.toUpperCase());
  return loaded?.queue ?? null;
}

export async function signIn(
  code: string,
  pass: string,
): Promise<string | "not-found" | null> {
  const queue = await getQueue(code);
  if (!queue) return "not-found";
  return checkPass(pass, queue.passHash) ? queue.adminKey : null;
}

export async function joinQueue(
  code: string,
  name: string,
  partySize: number,
): Promise<QueueEntry | null> {
  const entry: QueueEntry = {
    id: newEntryId(),
    name: name.trim().slice(0, 40),
    partySize: Math.max(1, Math.min(20, Math.round(partySize))),
    joinedAt: Date.now(),
    here: false,
    hereAt: null,
  };
  const out = await mutate(code, (q) => void q.entries.push(entry));
  return out ? entry : null;
}

export async function leaveQueue(
  code: string,
  entryId: string,
): Promise<boolean> {
  const out = await mutate(code, (q) => {
    const before = q.entries.length;
    q.entries = q.entries.filter((e) => e.id !== entryId);
    let removed = q.entries.length !== before;
    if (q.serving?.id === entryId) {
      q.serving = null;
      removed = true;
    }
    return removed;
  });
  return out?.result ?? false;
}

export async function setHere(
  code: string,
  entryId: string,
  here: boolean,
): Promise<boolean> {
  const out = await mutate(code, (q) => {
    const entry =
      q.entries.find((e) => e.id === entryId) ??
      (q.serving?.id === entryId ? q.serving : null);
    if (!entry) return false;
    entry.here = here;
    entry.hereAt = here ? Date.now() : null;
    return true;
  });
  return out?.result ?? false;
}

export type AdminResult = "not-found" | "forbidden" | Queue;

async function adminMutate(
  code: string,
  key: string,
  fn: (q: Queue) => void,
): Promise<AdminResult> {
  const check = await getQueue(code);
  if (!check) return "not-found";
  if (check.adminKey !== key) return "forbidden";
  const out = await mutate(code, fn);
  return out ? out.queue : "not-found";
}

export async function callNext(
  code: string,
  key: string,
): Promise<AdminResult> {
  return adminMutate(code, key, (q) => {
    const now = Date.now();
    if (q.serving) {
      q.served.push({
        ...q.serving,
        graceUntil: null,
        servedAt: now,
        waitMins: Math.max(0, Math.round((now - q.serving.joinedAt) / 60000)),
        reportedWaitMins: null,
      });
    }
    q.serving = q.entries.shift() ?? null;
  });
}

export async function giveMoreTime(
  code: string,
  key: string,
): Promise<AdminResult> {
  return adminMutate(code, key, (q) => {
    if (!q.serving) return;
    q.serving.graceUntil =
      Math.max(Date.now(), q.serving.graceUntil ?? 0) + GRACE_MS;
  });
}

export async function skipServing(
  code: string,
  key: string,
): Promise<AdminResult> {
  return adminMutate(code, key, (q) => {
    const skipped = q.serving;
    if (!skipped) return;
    q.serving = q.entries.shift() ?? null;
    if (!q.serving) {
      q.serving = skipped;
      return;
    }
    skipped.graceUntil = null;
    skipped.skips = (skipped.skips ?? 0) + 1;
    skipped.here = false;
    skipped.hereAt = null;
    q.entries.splice(Math.min(2, q.entries.length), 0, skipped);
  });
}

export async function reportWait(
  code: string,
  entryId: string,
  waitMins: number,
): Promise<boolean> {
  const out = await mutate(code, (q) => {
    const served = q.served.find((s) => s.id === entryId);
    if (!served) return false;
    served.reportedWaitMins = Math.max(0, Math.min(600, Math.round(waitMins)));
    return true;
  });
  return out?.result ?? false;
}

export function avgWaitMins(queue: Queue): number {
  const recent = queue.served.slice(-10);
  if (recent.length === 0) return DEFAULT_WAIT_MINS;
  const sum = recent.reduce(
    (acc, s) => acc + (s.reportedWaitMins ?? s.waitMins),
    0,
  );
  return Math.max(1, Math.round(sum / recent.length));
}

const size = (e: { partySize?: number }) => e.partySize ?? 1;

export function toPublicState(
  queue: Queue,
  entryId?: string,
): PublicQueueState {
  const avg = avgWaitMins(queue);
  let entry: EntryView | undefined;
  if (entryId) {
    const waitingIndex = queue.entries.findIndex((e) => e.id === entryId);
    const served = queue.served.find((s) => s.id === entryId);
    if (served) {
      entry =
        served.reportedWaitMins == null
          ? { id: entryId, name: served.name, status: "awaiting-report" }
          : { id: entryId, name: served.name, status: "done" };
    } else if (queue.serving?.id === entryId) {
      entry = {
        id: entryId,
        name: queue.serving.name,
        partySize: size(queue.serving),
        status: "serving",
        here: queue.serving.here,
        graceUntil: queue.serving.graceUntil ?? null,
      };
    } else if (waitingIndex >= 0) {
      const waiting = queue.entries[waitingIndex];
      entry = {
        id: entryId,
        name: waiting.name,
        partySize: size(waiting),
        status: "waiting",
        position: waitingIndex + 1,
        peopleAhead: waitingIndex,
        estWaitMins: (waitingIndex + (queue.serving ? 1 : 0)) * avg,
        here: waiting.here,
      };
    } else {
      entry = { id: entryId, status: "gone" };
    }
  }
  return {
    code: queue.code,
    name: queue.name,
    waitingCount: queue.entries.length,
    waitingPeople: queue.entries.reduce((n, e) => n + size(e), 0),
    hereCount: queue.entries.filter((e) => e.here).length,
    servedCount: queue.served.length,
    avgWaitMins: avg,
    servingName: queue.serving?.name ?? null,
    entry,
  };
}

export function toAdminState(queue: Queue): AdminQueueState {
  return {
    ...toPublicState(queue),
    entries: queue.entries,
    serving: queue.serving,
    served: queue.served.slice(-20).reverse(),
  };
}
