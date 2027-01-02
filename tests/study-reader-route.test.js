import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../modules/navigation.js', import.meta.url), 'utf8');

function createRoutes() {
  const helpers = source.slice(source.indexOf('function readerRouteFor('), source.indexOf('// Ưu tiên bài giảng'));
  const method = source.slice(source.indexOf('  syncStudyReaderUrl(context'), source.indexOf('  applyActiveSubject('));
  return runInNewContext(`(() => { ${helpers}\n return {${method}}; })()`, {
    isKnownSubject: id => id === 'FT4488'
  });
}

test('mở bài từ Không gian học tập vẫn cập nhật đường dẫn bài đọc', () => {
  const routes = createRoutes();
  const calls = [];
  routes.syncUrl = (page, route) => calls.push([page, JSON.stringify(route)]);
  routes.syncStudyReaderUrl({ subjectId: 'FT4488', lessonId: 'les_123', returnPage: 'study-space' });
  assert.deepEqual(calls, [['subject-detail', JSON.stringify({ subject: 'FT4488', tab: 'lecture', item: 'les_123' })]]);
});

test('tài liệu và đề thi dùng đúng tab, bản xem trước không đổi URL', () => {
  const routes = createRoutes();
  const calls = [];
  routes.syncUrl = (page, route) => calls.push([page, JSON.stringify(route)]);
  routes.syncStudyReaderUrl({ subjectId: 'FT4488', resourceId: 'doc_1', returnPage: 'study-space' });
  routes.syncStudyReaderUrl({ subjectId: 'FT4488', resourceId: 'exam_1', resourceCategory: 'exam', returnPage: 'subject-detail' });
  routes.syncStudyReaderUrl({ subjectId: 'FT4488', lessonId: 'draft', returnPage: 'admin' });
  routes.syncStudyReaderUrl({ subjectId: 'FT4488', lessonId: 'summary', summaryResult: true });
  assert.deepEqual(calls, [
    ['subject-detail', JSON.stringify({ subject: 'FT4488', tab: 'lecture', item: 'doc_1' })],
    ['subject-detail', JSON.stringify({ subject: 'FT4488', tab: 'exam', item: 'exam_1' })]
  ]);
});
