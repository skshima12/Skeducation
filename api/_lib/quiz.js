// Shared by the question listing and scoring endpoints. The list order must be identical.
export function normQs(raw) {
  return (Array.isArray(raw) ? raw : Object.values(raw || {})).flatMap(row => {
    if (!row || typeof row.q !== 'string' || !row.q.trim() || !Array.isArray(row.o)) return [];
    const o = row.o.map(x => typeof x === 'string' ? x : String(x ?? ''));
    const a = row.a === null || row.a === '' || row.a === undefined ? -1 : Number(row.a);
    if (o.length < 2 || o.length > 6 || !Number.isInteger(a) || a < 0 || a >= o.length) return [];
    return [{ q: row.q, o, a, e: typeof row.e === 'string' ? row.e : '' }];
  });
}
export const publicQuizQuestions = raw => normQs(raw).map(({ q, o }) => ({ q, o }));
export const reviewQuizQuestions = (questions, order) => order.map(i => ({ i, ...questions[i] }));
