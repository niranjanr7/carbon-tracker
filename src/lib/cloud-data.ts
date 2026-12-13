import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { CarbonRecord, User } from "@/lib/carbon";

const userDocument = (uid: string) => doc(db, "users", uid);
const settingsDocument = (uid: string) =>
  doc(userDocument(uid), "settings", "account");
const recordsCollection = (uid: string) =>
  collection(userDocument(uid), "records");
const facilityReportsCollection = (uid: string) =>
  collection(userDocument(uid), "facility_reports");
const assistantConversationsCollection = (uid: string) =>
  collection(userDocument(uid), "assistant_conversations");
const leaderboardCollection = () => collection(db, "leaderboard");
const industryLeaderboardCollection = () =>
  collection(db, "industryLeaderboard");
const friendshipsCollection = () => collection(db, "friendships");
const recordDocument = (uid: string, recordId: string) =>
  doc(recordsCollection(uid), recordId);
const friendshipDocument = (friendshipId: string) =>
  doc(friendshipsCollection(), friendshipId);
const friendLeaderboardDocument = (uid: string) =>
  doc(userDocument(uid), "friendLeaderboard", "summary");

export type FacilityReport = {
  id: string;
  facilityName: string;
  sector: string;
  period: string;
  emissionsKg: number;
  electricityKwh: number;
  productionTonnes: number;
  intensity: number;
  createdAt: string;
};

export type LeaderboardEntry = {
  id: string;
  displayName: string;
  anonymous: boolean;
  score: number;
  weeklyKg: number;
  monthlyKg: number;
  allTimeKg: number;
  streakDays: number;
  badges: number;
  updatedAt: string;
};

export type IndustryLeaderboardEntry = {
  id: string;
  ownerId: string;
  displayName: string;
  score: number;
  hasData: boolean;
  updatedAt: string;
};

export type Friendship = {
  id: string;
  memberIds: string[];
  requesterId: string;
  recipientId: string;
  status: "pending" | "accepted";
  createdAt: string;
};

export type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

export type AssistantConversation = {
  id: string;
  title: string;
  messages: AssistantMessage[];
  updatedAt: string;
};

export async function getAccountType(
  uid: string,
): Promise<"individual" | "industry"> {
  const snapshot = await getDoc(settingsDocument(uid));
  const profile: unknown = snapshot.data()?.["profile"];
  return typeof profile === "object" &&
    profile !== null &&
    "accountType" in profile &&
    profile.accountType === "industry"
    ? "industry"
    : "individual";
}

function isProfile(value: unknown): value is User {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as User).name === "string" &&
    typeof (value as User).email === "string" &&
    typeof (value as User).joined === "string"
  );
}

export function watchRecords(
  uid: string,
  onRecords: (records: CarbonRecord[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(recordsCollection(uid), orderBy("date", "desc")),
    (snapshot) =>
      onRecords(
        snapshot.docs.map(
          (record) => ({ ...record.data(), id: record.id }) as CarbonRecord,
        ),
      ),
    onError,
  );
}

export function watchFacilityReports(
  uid: string,
  onReports: (reports: FacilityReport[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(facilityReportsCollection(uid), orderBy("period", "desc")),
    (snapshot) =>
      onReports(
        snapshot.docs.map(
          (report) => ({ ...report.data(), id: report.id }) as FacilityReport,
        ),
      ),
    onError,
  );
}

export async function saveFacilityReport(uid: string, report: FacilityReport) {
  await setDoc(doc(facilityReportsCollection(uid), report.id), report);
}

export async function deleteFacilityReport(uid: string, reportId: string) {
  await deleteDoc(doc(facilityReportsCollection(uid), reportId));
}

export function watchLeaderboard(
  onEntries: (entries: LeaderboardEntry[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(leaderboardCollection(), orderBy("score", "desc")),
    (snapshot) =>
      onEntries(
        snapshot.docs.map(
          (entry) => ({ ...entry.data(), id: entry.id }) as LeaderboardEntry,
        ),
      ),
    onError,
  );
}

export async function publishLeaderboardEntry(
  uid: string,
  entry: LeaderboardEntry,
) {
  const { id, ...publicData } = entry;
  const batch = writeBatch(db);
  batch.set(doc(leaderboardCollection(), id), publicData);
  batch.set(friendLeaderboardDocument(uid), publicData);
  await batch.commit();
}

export async function removeLeaderboardEntry(uid: string, id: string) {
  const batch = writeBatch(db);
  batch.delete(doc(leaderboardCollection(), id));
  batch.delete(friendLeaderboardDocument(uid));
  await batch.commit();
}

export function watchIndustryLeaderboard(
  onEntries: (entries: IndustryLeaderboardEntry[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    industryLeaderboardCollection(),
    (snapshot) =>
      onEntries(
        snapshot.docs.map(
          (entry) =>
            ({ ...entry.data(), id: entry.id }) as IndustryLeaderboardEntry,
        ),
      ),
    onError,
  );
}

export async function syncIndustryLeaderboard(
  uid: string,
  entries: IndustryLeaderboardEntry[],
) {
  const existing = await getDocs(
    query(industryLeaderboardCollection(), where("ownerId", "==", uid)),
  );
  const nextIds = new Set(entries.map((entry) => entry.id));
  const staleIds = existing.docs
    .filter(
      (entry) => entry.data()["ownerId"] === uid && !nextIds.has(entry.id),
    )
    .map((entry) => entry.id);
  const writes = [
    ...staleIds.map((id) => ({ id, entry: null })),
    ...entries.map((entry) => ({ id: entry.id, entry })),
  ];

  for (let index = 0; index < writes.length; index += 450) {
    const batch = writeBatch(db);
    for (const write of writes.slice(index, index + 450)) {
      const reference = doc(industryLeaderboardCollection(), write.id);
      if (write.entry) {
        batch.set(reference, {
          ownerId: write.entry.ownerId,
          displayName: write.entry.displayName,
          score: write.entry.score,
          hasData: write.entry.hasData,
          updatedAt: write.entry.updatedAt,
        });
      } else {
        batch.delete(reference);
      }
    }
    await batch.commit();
  }
}

export function watchFriendships(
  uid: string,
  onFriendships: (friendships: Friendship[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(friendshipsCollection(), where("memberIds", "array-contains", uid)),
    (snapshot) =>
      onFriendships(
        snapshot.docs.map(
          (friendship) =>
            ({
              ...friendship.data(),
              id: friendship.id,
            }) as Friendship,
        ),
      ),
    onError,
  );
}

export async function requestFriend(uid: string, friendUid: string) {
  const [firstUid, secondUid] = [uid, friendUid].sort();
  const friendshipId = `${firstUid}_${secondUid}`;
  await setDoc(friendshipDocument(friendshipId), {
    memberIds: [firstUid, secondUid],
    requesterId: uid,
    recipientId: friendUid,
    status: "pending",
    createdAt: new Date().toISOString(),
  });
}

export async function acceptFriendRequest(friendshipId: string) {
  await updateDoc(friendshipDocument(friendshipId), {
    status: "accepted",
    acceptedAt: new Date().toISOString(),
  });
}

export async function removeFriendship(friendshipId: string) {
  await deleteDoc(friendshipDocument(friendshipId));
}

export function watchFriendLeaderboard(
  friendUids: string[],
  onEntries: (entries: LeaderboardEntry[]) => void,
  onError: (error: Error) => void,
) {
  const entries = new Map<string, LeaderboardEntry>();
  const emit = () => onEntries([...entries.values()]);
  if (friendUids.length === 0) {
    emit();
    return () => {};
  }
  const unsubscribes = friendUids.map((uid) =>
    onSnapshot(
      friendLeaderboardDocument(uid),
      (snapshot) => {
        if (snapshot.exists()) {
          entries.set(uid, { ...snapshot.data(), id: uid } as LeaderboardEntry);
        } else {
          entries.delete(uid);
        }
        emit();
      },
      onError,
    ),
  );
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
}

export function watchAssistantConversations(
  uid: string,
  onConversations: (conversations: AssistantConversation[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(assistantConversationsCollection(uid), orderBy("updatedAt", "desc")),
    (snapshot) =>
      onConversations(
        snapshot.docs.map(
          (conversation) =>
            ({
              ...conversation.data(),
              id: conversation.id,
            }) as AssistantConversation,
        ),
      ),
    onError,
  );
}

export async function saveAssistantConversation(
  uid: string,
  conversation: AssistantConversation,
) {
  await setDoc(
    doc(assistantConversationsCollection(uid), conversation.id),
    conversation,
  );
}

export async function deleteAssistantConversation(
  uid: string,
  conversationId: string,
) {
  await deleteDoc(doc(assistantConversationsCollection(uid), conversationId));
}

export function watchAccount(
  uid: string,
  onAccount: (account: {
    profile?: User;
    goal?: number;
    monthlyGoal?: number;
    leaderboardPublic?: boolean;
    leaderboardAnonymous?: boolean;
    leaderboardPublicId?: string;
  }) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    settingsDocument(uid),
    (snapshot) => {
      const data = snapshot.data() ?? {};
      onAccount({
        ...(isProfile(data["profile"]) ? { profile: data["profile"] } : {}),
        ...(typeof data["goal"] === "number" ? { goal: data["goal"] } : {}),
        ...(typeof data["monthlyGoal"] === "number"
          ? { monthlyGoal: data["monthlyGoal"] }
          : {}),
        ...(typeof data["leaderboardPublic"] === "boolean"
          ? { leaderboardPublic: data["leaderboardPublic"] }
          : {}),
        ...(typeof data["leaderboardAnonymous"] === "boolean"
          ? { leaderboardAnonymous: data["leaderboardAnonymous"] }
          : {}),
        ...(typeof data["leaderboardPublicId"] === "string"
          ? { leaderboardPublicId: data["leaderboardPublicId"] }
          : {}),
      });
    },
    onError,
  );
}

export async function saveCloudRecord(uid: string, record: CarbonRecord) {
  await setDoc(recordDocument(uid, record.id), record);
}

export async function deleteCloudRecord(uid: string, recordId: string) {
  await deleteDoc(recordDocument(uid, recordId));
}

export async function saveCloudAccount(
  uid: string,
  updates: {
    profile?: User;
    goal?: number;
    monthlyGoal?: number;
    leaderboardPublic?: boolean;
    leaderboardAnonymous?: boolean;
    leaderboardPublicId?: string | null;
  },
) {
  await setDoc(settingsDocument(uid), updates, { merge: true });
}

export async function migrateLocalAccountToCloud(uid: string) {
  const settingsRef = settingsDocument(uid);
  const existingSettings = await getDoc(settingsRef);
  const prefix = `carbontracker.${encodeURIComponent(uid)}`;
  const migrationKey = `${prefix}.cloudMigrationComplete`;
  if (localStorage.getItem(migrationKey) === "true") return;

  const rawRecords = localStorage.getItem(`${prefix}.records`);
  const localRecords = rawRecords
    ? (JSON.parse(rawRecords) as CarbonRecord[])
    : [];
  const cloudRecords = await getDocs(recordsCollection(uid));
  const cloudRecordIds = new Set(cloudRecords.docs.map((record) => record.id));
  const recordsToMigrate = localRecords.filter(
    (record) => !cloudRecordIds.has(record.id),
  );

  if (recordsToMigrate.length) {
    for (let start = 0; start < recordsToMigrate.length; start += 450) {
      const batch = writeBatch(db);
      for (const record of recordsToMigrate.slice(start, start + 450)) {
        batch.set(recordDocument(uid, record.id), record);
      }
      await batch.commit();
    }
  }

  const existingData = existingSettings.data() ?? {};
  const localProfileRaw = localStorage.getItem(`${prefix}.user`);
  const localProfile = localProfileRaw
    ? (JSON.parse(localProfileRaw) as User)
    : undefined;
  const goal = localStorage.getItem(`${prefix}.goal`);
  const monthlyGoal = localStorage.getItem(`${prefix}.monthlyGoal`);

  await setDoc(
    settingsRef,
    {
      ...(existingData["profile"] === undefined && localProfile
        ? { profile: localProfile }
        : {}),
      ...(existingData["goal"] === undefined && goal !== null
        ? { goal: Number(goal) }
        : {}),
      ...(existingData["monthlyGoal"] === undefined && monthlyGoal !== null
        ? { monthlyGoal: Number(monthlyGoal) }
        : {}),
    },
    { merge: true },
  );
  localStorage.setItem(migrationKey, "true");
}
