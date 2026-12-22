import { isArchived, selectableProjects, withArchiveDate } from './projectArchive';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) console.log(`  ✓ ${name}`);
  else { console.log(`  ✗ ${name}\n      очікувалось: ${e}\n      отримано:    ${a}`); failures++; }
}

const NOW = '2026-12-22T10:00:00.000Z';

console.log('\nХто в архіві');
check('завершений', isArchived({ status: 'completed' }), true);
check('на паузі — ще ні', isArchived({ status: 'on-hold' }), false);

console.log('\nСписки вибору');
const list = [{ id: 'a', status: 'active' }, { id: 'b', status: 'completed' }] as any[];
check('архівних не пропонуємо', selectableProjects(list).map(p => p.id), ['a']);
check('але вже вибраний лишається', selectableProjects(list, 'b').map(p => p.id), ['a', 'b']);

console.log('\nДата архівування');
check('завершили — ставимо',
  withArchiveDate({ status: 'active' }, { status: 'completed' }, NOW), { status: 'completed', archivedAt: NOW });
check('повернули — прибираємо',
  withArchiveDate({ status: 'completed' }, { status: 'active' }, NOW), { status: 'active', archivedAt: null });
check('редагування архівного дату не чіпає',
  withArchiveDate({ status: 'completed' }, { status: 'completed', title: 'Б' }, NOW), { status: 'completed', title: 'Б' });
check('зміни без статусу як є', withArchiveDate({ status: 'active' }, { title: 'Б' }, NOW), { title: 'Б' });
check('новий одразу завершений', withArchiveDate(undefined, { status: 'completed' }, NOW).archivedAt, NOW);

console.log(failures === 0 ? '\n✅ Усі перевірки пройдено\n' : `\n❌ Провалено: ${failures}\n`);
process.exit(failures === 0 ? 0 : 1);
