export type QueueEntry = {
  id: string;
  name: string;
  partySize: number;
  joinedAt: number;
  here: boolean;
  hereAt: number | null;
  graceUntil?: number | null;
  skips?: number;
};

export type ServedEntry = QueueEntry & {
  servedAt: number;
  waitMins: number;
  reportedWaitMins: number | null;
};

export type Queue = {
  code: string;
  name: string;
  adminKey: string;
  passHash: string;
  createdAt: number;
  entries: QueueEntry[];
  serving: QueueEntry | null;
  served: ServedEntry[];
};

export type EntryView =
  | {
      id: string;
      name: string;
      partySize: number;
      status: "waiting";
      position: number;
      peopleAhead: number;
      estWaitMins: number;
      here: boolean;
    }
  | {
      id: string;
      name: string;
      partySize: number;
      status: "serving";
      here: boolean;
      graceUntil: number | null;
    }
  | { id: string; name: string; status: "awaiting-report" }
  | { id: string; name: string; status: "done" }
  | { id: string; status: "gone" };

export type PublicQueueState = {
  code: string;
  name: string;
  waitingCount: number;
  hereCount: number;
  servedCount: number;
  avgWaitMins: number;
  servingName: string | null;
  waitingPeople: number;
  entry?: EntryView;
};

export type AdminQueueState = PublicQueueState & {
  entries: QueueEntry[];
  serving: QueueEntry | null;
  served: ServedEntry[];
};
