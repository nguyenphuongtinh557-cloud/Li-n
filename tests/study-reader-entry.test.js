import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const start = source.indexOf('function openUserResourceViewer(');
const end = source.indexOf('window.renderStudyReader =', start);

function openViewer(chapters, category = 'lecture') {
  const calls = [];
  const nav = {
    activePage: 'study-space',
    openStudyReader: context => calls.push(JSON.parse(JSON.stringify(context)))
  };
  const open = runInNewContext(`${source.slice(start, end)}\n openUserResourceViewer`, {
    window: { NavController: nav },
    NavController: nav,
    DB: {
      getSubjectDetails: () => ({ chapters }),
      getResources: () => [{ id: 'download', type: 'exam' }]
    },
    openStudyResourceItem: (subjectId, resource, type, returnPage) => calls.push({ subjectId, resourceId: resource.id, type, returnPage })
  });
  open('FT4457', category);
  return calls;
}

test('mở tài liệu từ bài giảng đầu tiên của mục lục', () => {
  assert.deepEqual(openViewer([
    { id: 'empty', lessons: [] },
    { id: 'ch1', lessons: [{ id: 'les1' }, { id: 'les2' }] }
  ]), [{ subjectId: 'FT4457', chapterId: 'ch1', lessonId: 'les1', returnPage: 'study-space' }]);
});

test('chưa có chương vẫn mở trình đọc theo môn để chờ dữ liệu', () => {
  assert.deepEqual(openViewer([]), [{ subjectId: 'FT4457', returnPage: 'study-space' }]);
});

test('đề thi vẫn mở tài nguyên đề thi', () => {
  assert.deepEqual(openViewer([], 'exam'), [{ subjectId: 'FT4457', resourceId: 'download', type: 'exam', returnPage: 'study-space' }]);
});
