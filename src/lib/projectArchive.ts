/**
 * Архів проєктів.
 *
 * Архів — це і є завершені проєкти, а не окрема позначка поруч зі статусом:
 * дві ознаки рано чи пізно розійшлися б, і «завершений, але не в архіві»
 * довелося б пояснювати. Тож завершили — проєкт в архіві, повернули в роботу —
 * його там немає. Проєкти, завершені раніше, потрапляють туди самі.
 *
 * Архівування нічого не видаляє: задачі, етапи й файли лишаються при проєкті.
 */
import { Project } from '../types';

export function isArchived(project: Pick<Project, 'status'>): boolean {
  return project.status === 'completed';
}

/**
 * Проєкти, які можна вибрати у фільтрі чи списку.
 *
 * Уже вибраний проєкт лишається, навіть якщо він в архіві: інакше список
 * показав би «Без проєкту» там, де проєкт насправді є.
 */
export function selectableProjects(projects: Project[], currentId?: string | null): Project[] {
  return projects.filter(p => !isArchived(p) || p.id === currentId);
}

/**
 * Дописати до змін дату архівування, якщо вони переводять проєкт в архів чи з
 * нього. Форма проєкту надсилає статус при кожному збереженні, тому дивимось
 * на перехід, а не на саму наявність статусу: виправлена назва не має
 * «завершувати» проєкт удруге.
 */
export function withArchiveDate(
  before: Pick<Project, 'status'> | undefined,
  updates: Partial<Project>,
  nowIso: string,
): Partial<Project> {
  if (!updates.status) return updates;
  const was = !!before && isArchived(before);
  const will = isArchived({ status: updates.status });
  if (was === will) return updates;
  return { ...updates, archivedAt: will ? nowIso : null };
}
