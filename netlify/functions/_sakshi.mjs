// Sakshi (working name, Sanskrit for "witness"): our own exam integrity check. No camera, no outside service.
// The page reports simple events during the final check; the server decides the flags and keeps them with the attempt.
export function integrityFlags(report, questions) {
  const r = report && typeof report === 'object' ? report : {};
  const n = (v, max) => Math.min(Math.max(parseInt(v, 10) || 0, 0), max);
  const ev = { seconds: n(r.seconds, 86400), hidden: n(r.hidden, 999), paste: n(r.paste, 999), copy: n(r.copy, 999), fullscreenExit: n(r.fullscreenExit, 999), blur: n(r.blur, 999) };
  const flags = [];
  if (ev.seconds < 3 * Math.max(questions, 1)) flags.push('answered faster than 3 seconds per question');
  if (ev.hidden >= 3) flags.push('left the exam tab 3 or more times');
  if (ev.paste > 0) flags.push('pasted text during the exam');
  if (ev.copy > 0) flags.push('copied text during the exam');
  if (ev.fullscreenExit >= 2) flags.push('left full screen 2 or more times');
  return { events: ev, flags, review: flags.length > 0 };
}
