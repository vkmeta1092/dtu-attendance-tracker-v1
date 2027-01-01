import { supabase, getVerifiedGoogleSession } from "./auth.js";

const DIRTY_KEY = "dtu-sync-dirty";
const LAST_SYNC_KEY = "dtu-last-sync";

export function markDirty() {
  localStorage.setItem(DIRTY_KEY, "1");
}

export function isDirty() {
  return localStorage.getItem(DIRTY_KEY) === "1";
}

export function getLastSync() {
  return localStorage.getItem(LAST_SYNC_KEY);
}

// Push local changes to Supabase so Saturday's email digest always has fresh data
export async function syncNow(onStatus) {
  if (!navigator.onLine) {
    onStatus?.("Offline — saved locally");
    return false;
  }

  const session = await getVerifiedGoogleSession();
  if (!session) {
    onStatus?.("Local mode");
    return false;
  }

  const userId = session.user.id;
  const tt = JSON.parse(localStorage.getItem("dtu-timetable") || "null");
  const sem = JSON.parse(localStorage.getItem("dtu-semester") || "null");
  const names = JSON.parse(localStorage.getItem("dtu-subject-names") || "{}");
  const records = JSON.parse(localStorage.getItem("dtu-records") || "{}");

  try {
    onStatus?.("Syncing…");

    // 1. Profile (group + email + full timetable for multi-device restore)
    await supabase.from("profiles").upsert({
      user_id: userId,
      email: session.user.email,
      selected_group: tt?.group || null,
      timetable_data: tt || null,
      updated_at: new Date().toISOString(),
    });

    // 2. Semester config & holidays
    if (sem?.startDate && sem?.endDate) {
      await supabase.from("semester_config").upsert({
        user_id: userId,
        start_date: sem.startDate,
        end_date: sem.endDate,
        mid_term_date: sem.midTermDate || sem.endDate,
        holidays: sem.holidays || [],
        updated_at: new Date().toISOString(),
      });
    }

    // 3. Subjects (friendly renamed names)
    const subjectRows = Object.entries(names).map(([code, display_name]) => ({
      user_id: userId,
      code,
      display_name,
    }));
    if (subjectRows.length) {
      await supabase.from("subjects").upsert(subjectRows, { onConflict: "user_id,code" });
    }

    // 4. Attendance records (upsert all local marks)
    const recordRows = Object.entries(records).map(([key, status]) => {
      const [class_date, code, kind, start_time] = key.split("|");
      return {
        user_id: userId,
        class_date,
        code,
        kind,
        start_time,
        status,
        updated_at: new Date().toISOString(),
      };
    });
    if (recordRows.length) {
      await supabase
        .from("attendance_records")
        .upsert(recordRows, { onConflict: "user_id,class_date,code,kind,start_time" });
    }

    localStorage.removeItem(DIRTY_KEY);
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    onStatus?.("Synced ✓");
    return true;
  } catch (err) {
    console.warn("Sync failed, will retry when online:", err);
    onStatus?.("Sync pending");
    return false;
  }
}

// Auto-trigger sync whenever the phone switches internet back on
export function initAutoSync(onStatus) {
  window.addEventListener("online", () => {
    if (isDirty()) syncNow(onStatus);
    else onStatus?.("Online");
  });
  window.addEventListener("offline", () => {
    onStatus?.("Offline — saved locally");
  });

  if (navigator.onLine && isDirty()) {
    syncNow(onStatus);
  }
}

// Clear ONLY this app's localStorage keys (leaves other sites/browser data alone)
export function clearLocalAppData() {
  const keys = [
    "dtu-timetable",
    "dtu-semester",
    "dtu-subject-names",
    "dtu-records",
    DIRTY_KEY,
    LAST_SYNC_KEY
  ];
  keys.forEach((k) => localStorage.removeItem(k));
}

// Pull saved data from Supabase back into localStorage (for login on any device)
export async function pullFromCloud(onStatus) {
  if (!navigator.onLine) return false;
  const session = await getVerifiedGoogleSession();
  if (!session) return false;

  const userId = session.user.id;
  try {
    onStatus?.("Restoring data…");

    const [
      { data: profile },
      { data: semRow },
      { data: subjectRows },
      { data: recordRows }
    ] = await Promise.all([
      supabase.from("profiles").select("selected_group, timetable_data").eq("user_id", userId).maybeSingle(),
      supabase.from("semester_config").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("subjects").select("code, display_name").eq("user_id", userId),
      supabase.from("attendance_records").select("class_date, code, kind, start_time, status").eq("user_id", userId)
    ]);

    // 0. Restore full timetable slots
    if (profile?.timetable_data) {
      localStorage.setItem("dtu-timetable", JSON.stringify(profile.timetable_data));
    }

    // 1. Restore semester dates & holidays
    if (semRow) {
      localStorage.setItem("dtu-semester", JSON.stringify({
        startDate: semRow.start_date,
        endDate: semRow.end_date,
        midTermDate: semRow.mid_term_date || semRow.end_date,
        holidays: semRow.holidays || []
      }));
    }

    // 2. Restore friendly subject names
    if (subjectRows?.length) {
      const names = {};
      for (const r of subjectRows) names[r.code] = r.display_name;
      localStorage.setItem("dtu-subject-names", JSON.stringify(names));
    }

    // 3. Restore attendance marks
    if (recordRows?.length) {
      const records = {};
      for (const r of recordRows) {
        records[`${r.class_date}|${r.code}|${r.kind}|${r.start_time}`] = r.status;
      }
      localStorage.setItem("dtu-records", JSON.stringify(records));
    }

    // 4. Keep selected group synced if timetable already exists locally
    if (profile?.selected_group) {
      const tt = JSON.parse(localStorage.getItem("dtu-timetable") || "null");
      if (tt) {
        tt.group = profile.selected_group;
        localStorage.setItem("dtu-timetable", JSON.stringify(tt));
      }
    }

    localStorage.removeItem(DIRTY_KEY);
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    onStatus?.("Synced ✓");
    return true;
  } catch (err) {
    console.warn("Could not restore from cloud:", err);
    onStatus?.("Sync pending");
    return false;
  }
}
