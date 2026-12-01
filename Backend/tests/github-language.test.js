import test from 'node:test';
import assert from 'node:assert/strict';
import { describeActivity, workPhrase, cleanTitle } from '../github/utils/language.js';
import { encryptSecret, decryptSecret } from '../github/utils/crypto.js';

test('summaries hide hashes and use plain language', () => {
  const line = describeActivity({
    kind: 'update',
    personName: 'Rahul Shah',
    repoFullName: 'acme/infrastructure',
    title: 'fix login deadbeef1',
  });
  assert.match(line, /Rahul/);
  assert.match(line, /infrastructure/);
  assert.equal(line.includes('deadbeef'), false);
  const phrase = workPhrase('problem_closed', 'abc1234 login issue');
  assert.equal(phrase.verb, 'Completed');
  assert.equal(cleanTitle('abc1234').includes('abc1234'), false);
});

test('tokens round-trip through encryption', () => {
  const secret = encryptSecret('ghp_example_token_value');
  assert.equal(secret.includes('ghp_example'), false);
  assert.equal(decryptSecret(secret), 'ghp_example_token_value');
});
