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

    // 1. Profile (group + email)
    await supabase.from("profiles").upsert({
      user_id: userId,
      email: session.user.email,
      selected_group: tt?.group || null,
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
