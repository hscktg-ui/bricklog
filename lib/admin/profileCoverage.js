// Resolve each difference by ID. Never return Auth identities to the browser.
export async function missingProfileCounts(db, users) {
  const counts = { unconfirmed: 0, awaitingLogin: 0, signedIn: 0, other: 0 };
  for (let start = 0; start < users.length; start += 100) {
    const part = users.slice(start, start + 100);
    const { data, error } = await db.from("profiles")
      .select("id").in("id", part.map((user) => user.id));
    if (error || !Array.isArray(data)) return null;
    const present = new Set(data.map((row) => row.id));
    for (const user of part) {
      if (present.has(user.id)) continue;
      if (user.is_anonymous || user.deleted_at) counts.other++;
      else if (user.last_sign_in_at) counts.signedIn++;
      else if (!user.email_confirmed_at && !user.phone_confirmed_at) counts.unconfirmed++;
      else counts.awaitingLogin++;
    }
  }
  return counts;
}
