// Chạy: node tests/intent.test.mjs
import assert from 'node:assert/strict';
import { parseIntent } from '../js/intent.js';
const t = (s) => parseIntent(s).type;
assert.equal(t('đi thẳng được không'), 'path');
assert.equal(t('dẫn đường giúp tôi'), 'path');
assert.equal(t('dừng dẫn đường'), 'cancel');
assert.equal(t('chế độ trình diễn'), 'demo');
assert.equal(t('tìm cái ghế'), 'find');
assert.equal(t('phía trước có gì'), 'describe');
assert.equal(t('khẩn cấp'), 'sos');
console.log('intent: tất cả kiểm thử đạt');
