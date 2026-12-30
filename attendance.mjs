// Step 1 & Step 2: Core Attendance Math + Checkpoints & Alert Logic
// Exact integer floor math (no optimistic rounding: 74.9% fails, 75.0% passes)

export function calcStats(attended, held, targetPct) {
  if (held <= 0) {
    return { attended: 0, held: 0, pct: 100.0, meets: true, safeBunks: 0, toRecover: 0 };
  }
  const pct = Math.floor((attended * 1000) / held) / 10;
  const meets = attended * 100 >= targetPct * held;
  let safeBunks = 0;
  let toRecover = 0;

  if (meets) {
    safeBunks = Math.floor((attended * 100 - targetPct * held) / targetPct);
  } else {
    const num = targetPct * held - attended * 100;
    const den = 100 - targetPct;
    toRecover = Math.ceil(num / den);
  }
  return { attended, held, pct, meets, safeBunks, toRecover };
}

export function evaluateAlert(attended, held, remaining, isPostMidTerm) {
  const activeTarget = isPostMidTerm ? 75 : 70;
  const st = calcStats(attended, held, activeTarget);

  // Critical: even attending every remaining class cannot reach 75% by end-of-semester
  const maxPossibleAttended = attended + Math.max(0, remaining);
  const maxPossibleHeld = held + Math.max(0, remaining);
  const canReach75 = maxPossibleHeld === 0 || maxPossibleAttended * 100 >= 75 * maxPossibleHeld;

  let level = 'safe';
  let message = `${st.safeBunks} safe bunk${st.safeBunks === 1 ? '' : 's'} left`;

  if (!canReach75) {
    level = 'critical';
    message = 'Cannot reach 75% even if you attend every remaining class.';
  } else if (!st.meets) {
    level = 'danger';
    message = isPostMidTerm
      ? `Below 75% — you could be detained. Attend next ${st.toRecover} in a row.`
      : `Below 70% mid-term mark. Attend next ${st.toRecover} in a row.`;
  } else if (st.safeBunks <= 1) {
    level = 'warning';
    message = st.safeBunks === 0
      ? `At ${activeTarget}% edge — 0 safe bunks left.`
      : `Only 1 safe bunk left before dropping below ${activeTarget}%.`;
  }

  return { ...st, activeTarget, remaining, level, message };
}

export function calcWeightedOverall(components) {
  let totalA = 0;
  let totalH = 0;
  for (const c of components) {
    totalA += c.attended;
    totalH += c.held;
  }
  const pct = totalH === 0 ? 100.0 : Math.floor((totalA * 1000) / totalH) / 10;
  return { attended: totalA, held: totalH, pct };
}
