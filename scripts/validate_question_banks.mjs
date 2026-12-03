import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveQuestionAnswer } from '../src/utils/answerResolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function walkJsonFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkJsonFiles(full));
    else if (entry.name.endsWith('.json')) results.push(full);
  }
  return results;
}

const dirsToValidate = [
  path.join(rootDir, 'public', 'data'),
  path.join(rootDir, 'public', 'assessment-bank'),
];

const errors = [];
let totalChecked = 0;

for (const dir of dirsToValidate) {
  for (const file of walkJsonFiles(dir)) {
    const rel = path.relative(rootDir, file);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      errors.push(`${rel}: Invalid JSON (${err.message})`);
      continue;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
    if (!items) continue;

    items.forEach((q, idx) => {
      if (!q || typeof q !== 'object') {
        errors.push(`${rel}[${idx}]: Question entry is not an object`);
        return;
      }
      // Skip non-question metadata entries if any
      const text = q.question || q.question_text;
      if (!text && !q.options) return;

      totalChecked++;
      const qId = q.id || q.question_id || `#${idx}`;

      if (!text || typeof text !== 'string' || !text.trim()) {
        errors.push(`${rel} (${qId}): Missing question text`);
        return;
      }

      const resolved = resolveQuestionAnswer(q);
      if (resolved.options.length < 2) {
        errors.push(`${rel} (${qId}): Must have at least 2 options`);
        return;
      }

      // Draft / Needs Review items may temporarily have unavailable keys, but NEVER invalid/corrupted keys,
      // and published items MUST have a valid resolvable answer key.
      const isQuarantined = q.status === 'draft' || q.verification_status === 'Needs Review';
      if (resolved.status === 'invalid') {
        errors.push(`${rel} (${qId}): Answer key does not match any option`);
      } else if (resolved.status === 'unavailable' && !isQuarantined) {
        errors.push(`${rel} (${qId}): Published question has unavailable/missing answer key`);
      }
    });
  }
}

console.log(`Validated ${totalChecked} questions across public/data and public/assessment-bank.`);
if (errors.length > 0) {
  console.error(`\n❌ Question bank validation failed with ${errors.length} error(s):`);
  errors.slice(0, 30).forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

console.log('✅ All question banks passed validation.');
