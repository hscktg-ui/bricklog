// Raw clicks and opens may repeat or arrive out of order. Match the same
// session in the reporting window without inferring an individual identity.
export function signupSessions(intentRows, funnelRows, parsePath) {
  const clicked = new Set(intentRows.map(row => row.session_id).filter(Boolean));
  const opened = new Set();
  const submitted = new Set();
  const completed = new Set();
  for (const { session_id: id, path } of funnelRows) {
    if (!id) continue;
    const step = parsePath(path)?.step;
    if (step === "modal_open") opened.add(id);
    if (step === "form_submit") submitted.add(id);
    if (step === "signup_success") completed.add(id);
  }
  const overlap = (a, b) => [...a].filter(id => b.has(id)).length;
  const linked = overlap(opened, clicked);
  return {
    clicked: clicked.size,
    opened: opened.size,
    clickedAndOpened: linked,
    openedWithoutClick: opened.size - linked,
    openedAndSubmitted: overlap(opened, submitted),
    clickedAndCompleted: overlap(clicked, completed),
    submitted: submitted.size,
    submittedAndCompleted: overlap(submitted, completed),
  };
}
