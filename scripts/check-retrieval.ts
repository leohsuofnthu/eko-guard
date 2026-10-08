import { runGoldenRetrievalChecks } from '../src/legal/goldenRetrieval.ts';

const errors = runGoldenRetrievalChecks();
if (errors.length) {
  console.error('Golden retrieval FAILED:');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('Golden retrieval OK');
