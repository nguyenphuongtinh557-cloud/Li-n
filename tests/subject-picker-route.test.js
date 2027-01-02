import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../modules/navigation.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));

test('đường dẫn môn mở bảng chọn, liên kết tab cũ chuyển tới chức năng', () => {
  const parse = runInNewContext(`(() => {
    const SUBJECT_SLUG_TABS = { 'tai-lieu': 'lecture', 'ngan-hang-cau-hoi': 'bank', 'de-thi': 'exam', 'on-tap': 'review', video: 'video' };
    ${section('function parseSubjectRoute(', 'function readerRouteFor(')}
    return parseSubjectRoute;
  })()`);
  assert.equal(parse(['mon', 'FT4488']).page, 'subject-detail');
  assert.equal(parse(['mon', 'FT4488', 'tai-lieu']).page, 'subject-destination');
  assert.equal(parse(['mon', 'FT4488', 'de-thi']).tab, 'exam');
  assert.equal(parse(['mon', 'FT4488', 'tai-lieu', 'les_123']).page, 'study-reader');
});

test('mở môn từ mọi điểm vào bảng chọn và tab đi thẳng tới đích', () => {
  const calls = [];
  const controller = runInNewContext(`({${section('  openSubjectDetail(subjectId,', '  // ─── FTECA VIDEO')}})`, {
    isKnownSubject: id => id === 'FT4488',
    window: {
      openStudySpaceOverlay: id => calls.push(['picker', id]),
      chooseStudySpaceOverlaySection: (id, tab) => calls.push(['destination', id, tab])
    }
  });
  controller.activePage = 'home';
  controller.navigateToPage = page => { calls.push(['page', page]); controller.activePage = page; };
  controller.openSubjectDetail('FT4488');
  controller.openSubjectDetail('FT4488', 'study-space', { tab: 'bank' });
  assert.deepEqual(calls, [['page', 'study-space'], ['picker', 'FT4488'], ['destination', 'FT4488', 'bank']]);
});
