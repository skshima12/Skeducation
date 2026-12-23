import { authUser, body, dbGet, dbGetQ } from '../fb.js';

const notFound = { ok: false, error: 'Check your roll code and roll number. The result may still be awaiting publication.' };

function roll(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  const text = String(value).trim().replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966));
  return /^\d{1,16}$/.test(text) ? text : '';
}

function normalizedName(value) {
  if (typeof value !== 'string' || value.length > 120) return '';
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Name ke shabd; "Shri", "Late" jaise title aur dot ignore hote hain.
const TITLES = new Set(['mr', 'mrs', 'ms', 'shri', 'sri', 'smt', 'late', 'dr', 'श्री', 'श्रीमती', 'स्व']);
const words = name => name.replace(/\./g, ' ').split(' ').filter(w => w && !TITLES.has(w));

// Pehla naam same hona chahiye; baaki jo shabd likhe hain wo record mein isi order mein hone chahiye.
// "claude" -> "claude ai" match karega, lekin sirf "ai" ya "clau" nahi.
function nameMatches(recorded, typed) {
  const have = words(recorded), want = words(typed);
  if (!want.length || want[0] !== have[0]) return false;
  let i = 0;
  for (const w of have) if (w === want[i]) i += 1;
  return i === want.length;
}

async function findByName(rollCode, studentName, fatherName, query) {
  const prefix = rollCode + '_';
  const range = new URLSearchParams({
    orderBy: JSON.stringify('$key'),
    startAt: JSON.stringify(prefix),
    endAt: JSON.stringify(prefix + '\uf8ff'),
  });
  const cohort = await query('examResults', range.toString());
  const matches = Object.entries(cohort || {}).filter(([key, record]) => {
    if (!key.startsWith(prefix) || !/^\d{1,16}$/.test(key.slice(prefix.length))) return false;
    return nameMatches(normalizedName(record?.studentName), studentName) &&
      nameMatches(normalizedName(record?.fatherName), fatherName);
  });
  // Ek se zyada mile to poora naam exactly milne wala chunein.
  const exact = matches.filter(([, record]) => normalizedName(record.studentName) === studentName &&
    normalizedName(record.fatherName) === fatherName);
  if (exact.length === 1) return exact[0][1];
  return matches.length === 1 ? matches[0][1] : null;
}

function studentResult(record) {
  const fields = ['school', 'exam', 'studentName', 'fatherName', 'className', 'rollCode', 'rollNumber',
    'uniqueId', 'registrationNumber', 'full', 'total', 'percentage', 'division', 'note'];
  const subjectFields = ['name', 'full', 'pass', 'theory', 'practical', 'total'];
  const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
  return { ...pick(record, fields), subjects: record.subjects.map(s => pick(s, subjectFields)) };
}

export function createHandler({ authenticate = authUser, get = dbGet, query = dbGetQ } = {}) {
  const limits = new Map();
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ ok: false, error: 'Method not allowed' });
    }
    try {
      const user = await authenticate(req, res);
      if (!user) return;
      const request = body(req);
      const code = roll(request.rollCode);
      const byName = request.mode === 'forgot-roll';
      const number = byName ? '' : roll(request.rollNumber);
      const studentName = byName ? normalizedName(request.studentName) : '';
      const fatherName = byName ? normalizedName(request.fatherName) : '';
      if (!code || (byName ? !studentName || !fatherName : !number)) {
        return res.status(400).json({
          ok: false,
          error: byName ? 'Enter a valid roll code, student name and father’s name.' : 'Enter valid roll code and roll number.',
        });
      }

      const now = Date.now();
      for (const [key, entry] of limits) if (entry.until <= now) limits.delete(key);
      const attempts = limits.get(user.uid) || { count: 0, until: now + 600000 };
      if (attempts.count >= 15) {
        const seconds = Math.ceil((attempts.until - now) / 1000);
        res.setHeader('Retry-After', String(seconds));
        return res.status(429).json({ ok: false, error: `Too many searches. Try again in ${Math.ceil(seconds / 60)} minute(s).` });
      }
      attempts.count += 1;
      limits.set(user.uid, attempts);

      const result = byName
        ? await findByName(code, studentName, fatherName, query)
        : await get('examResults/' + code + '_' + number);
      if (!result || result.published !== true || !Array.isArray(result.subjects) || !result.subjects.length) {
        return res.status(404).json(byName ? {
          ok: false,
          error: 'No unique published result found. Check the roll code and first names, or type the full names.',
        } : notFound);
      }
      return res.status(200).json({ ok: true, result: studentResult(result) });
    } catch (error) {
      console.error('Exam result lookup failed', error);
      return res.status(502).json({ ok: false, error: 'Unable to load the result right now. Please try again.' });
    }
  };
}

export default createHandler();
