import test from 'node:test';
import assert from 'node:assert/strict';
import { countsByCat, filterItems, latestUnread, unreadCount } from '../src/lib/inboxView.js';
import { CATS, catOf, channelId } from '../src/lib/pushCats.js';

const items = [
  { id: 'a', category: 'urgent', read: true },
  { id: 'b', category: 'cheer', read: false },
  { id: 'c', category: 'cheer', read: false },
  { id: 'd', category: 'announce', read: true },
];

test('أحدث غير مقروء وعدّاد غير المقروء', () => {
  assert.equal(latestUnread(items).id, 'b');
  assert.equal(unreadCount(items), 2);
  assert.equal(latestUnread([{ id: 'x', read: true }]), null);
});

test('فلترة الصندوق بالتصنيف وعدّ كل تصنيف', () => {
  assert.deepEqual(filterItems(items, 'cheer').map((n) => n.id), ['b', 'c']);
  assert.equal(filterItems(items, 'all').length, 4);
  assert.deepEqual(countsByCat(items), { urgent: 1, cheer: 2, announce: 1 });
});

test('التصنيفات: خمسة، والعاجل وحده لا يُكتم، وقناة أندرويد لكل تصنيف', () => {
  assert.equal(CATS.length, 5);
  assert.deepEqual(CATS.filter((c) => !c.mutable).map((c) => c.id), ['urgent']);
  assert.equal(channelId('urgent'), 'kalima_urgent');
  assert.equal(catOf('غير معروف').id, 'announce');
});

test('الأنواع القابلة للكتم في صفحة التحكم لا تتضمن العاجل', () => {
  const ids = CATS.filter((c) => c.mutable).map((c) => c.id);
  assert.deepEqual(ids, ['announce', 'reminder', 'lessons', 'cheer']);
});
