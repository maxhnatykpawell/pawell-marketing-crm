import React, { useState } from 'react';
import { useAppContext } from '../App';
import { Project } from '../types';
import ProjectModal from './ProjectModal';
import {
  FolderKanban, FolderOpen, Folder, Plus, Calendar, CalendarRange, CheckSquare,
  Trash2, Edit2, Play, Pause, CheckCircle2, ChevronDown, ChevronRight,
  Pencil, Check, X, Lock, Target, FileText, Archive, ArchiveRestore
} from 'lucide-react';
import { canManageProjectAccess, isProjectRestricted, projectAccessIds } from '../lib/projectAccess';
import { isArchived } from '../lib/projectArchive';
import { pluralUk, tasksWord } from '../lib/plural';
import { format } from 'date-fns';
import { uk } from 'date-fns/locale';

const UNGROUPED_KEY = '__ungrouped__';

export default function ProjectsView() {
  const { state, currentUser, deleteProject, updateProject, setActiveView, setActiveProjectId, confirmAction, hasEditRights } = useAppContext();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [filterStatus, setFilterStatus] = useState<'active' | 'archive'>('active');

  // Which groups are collapsed
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Inline group rename state: { groupKey: 'currentName', value: 'editing...' }
  const [renamingGroup, setRenamingGroup] = useState<{ key: string; value: string } | null>(null);

  const projects = state.projects || [];

  const showingArchive = filterStatus === 'archive';
  const archivedCount = projects.filter(isArchived).length;

  // В архіві вгорі те, що завершили останнім; дати немає — рахуємо від створення
  const sortDate = (p: Project) => new Date((showingArchive && p.archivedAt) || p.createdAt).getTime();
  const filteredProjects = projects
    .filter(p => isArchived(p) === showingArchive)
    .sort((a, b) => sortDate(b) - sortDate(a));

  // Група спільна для активних і архівних, тож перейменування й видалення
  // стосуються всіх її проєктів, а не лише тих, що зараз на екрані
  const projectsInGroup = (key: string) => projects.filter(p => p.groupName?.trim() === key);

  // Build groups: Map<groupKey, { label, projects }>
  const groupMap = new Map<string, { label: string; projects: Project[] }>();
  filteredProjects.forEach(p => {
    const key = p.groupName?.trim() || UNGROUPED_KEY;
    const label = key === UNGROUPED_KEY ? 'Без групи' : key;
    if (!groupMap.has(key)) groupMap.set(key, { label, projects: [] });
    groupMap.get(key)!.projects.push(p);
  });

  // Named groups first (sorted), then ungrouped
  const sortedKeys = [
    ...[...groupMap.keys()].filter(k => k !== UNGROUPED_KEY).sort(),
    ...(groupMap.has(UNGROUPED_KEY) ? [UNGROUPED_KEY] : []),
  ];

  const toggleCollapse = (key: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const handleEdit = (p: Project) => {
    setEditingProject(p);
    setIsModalOpen(true);
  };

  const handleArchive = (p: Project) => {
    const open = state.cards.filter(c => c.projectId === p.id && !c.isCompleted).length;
    const openNote = open > 0
      ? ` У ньому ще ${open} ${pluralUk(open, 'незавершена', 'незавершені', 'незавершених')} ${tasksWord(open)} — вони залишаться як є.`
      : '';
    confirmAction(
      `Завершити проєкт «${p.title}» і перенести в архів?${openNote} Повернути його можна будь-коли.`,
      () => updateProject(p.id, { status: 'completed' }),
    );
  };

  const handleOpenProjectBoard = (p: Project) => {
    setActiveProjectId(p.id);
    setActiveView('board');
  };

  const handleOpenProjectGantt = (p: Project) => {
    setActiveProjectId(p.id);
    setActiveView('gantt');
  };

  // Rename group: update all projects in the group
  const handleRenameCommit = (oldKey: string) => {
    if (!renamingGroup) return;
    const newName = renamingGroup.value.trim();
    projectsInGroup(oldKey).forEach(p => {
      updateProject(p.id, { groupName: newName || null });
    });
    setRenamingGroup(null);
  };

  // Delete group: clear groupName for all projects inside
  const handleDeleteGroup = (key: string) => {
    const group = groupMap.get(key);
    if (!group) return;
    confirmAction(
      `Видалити групу «${group.label}»? Проєкти залишаться, але перейдуть у «Без групи».`,
      () => {
        projectsInGroup(key).forEach(p => updateProject(p.id, { groupName: null }));
      }
    );
  };

  const getStatusIcon = (status: Project['status']) => {
    switch (status) {
      case 'active': return <Play className="w-3.5 h-3.5" />;
      case 'on-hold': return <Pause className="w-3.5 h-3.5" />;
      case 'completed': return <CheckCircle2 className="w-3.5 h-3.5" />;
      case 'planning': return <Calendar className="w-3.5 h-3.5" />;
    }
  };

  const getStatusBg = (status: Project['status']) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700';
      case 'on-hold': return 'bg-amber-100 text-amber-700';
      case 'completed': return 'bg-purple-100 text-purple-700';
      case 'planning': return 'bg-blue-100 text-blue-700';
    }
  };

  const getStatusLabel = (status: Project['status']) => {
    switch (status) {
      case 'active': return 'В процесі';
      case 'on-hold': return 'На паузі';
      case 'completed': return 'Завершено';
      case 'planning': return 'Планування';
    }
  };

  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 mb-2">
            <FolderKanban className="w-6 h-6 text-blue-600" />
            Проєкти
          </h1>
          <p className="text-sm text-gray-500 max-w-xl">
            Організація та групування пов'язаних завдань. Проєкти дозволяють відслідковувати прогрес по великих цілях.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-gray-100 p-1 rounded-xl flex">
            {[
              { id: 'active', label: 'Активні' },
              { id: 'archive', label: archivedCount > 0 ? `Архів (${archivedCount})` : 'Архів' }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setFilterStatus(f.id as any)}
                className={`px-4 py-1.5 text-sm font-medium rounded-lg transition ${filterStatus === f.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {hasEditRights && (isAdmin || currentUser) && (
            <button
              onClick={() => { setEditingProject(undefined); setIsModalOpen(true); }}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shadow-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Новий проєкт
            </button>
          )}
        </div>
      </div>

      {/* Empty state */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-12 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-4">
            {showingArchive ? <Archive className="w-8 h-8" /> : <FolderKanban className="w-8 h-8" />}
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">{showingArchive ? 'Архів порожній' : 'Немає активних проєктів'}</h3>
          <p className="text-gray-500 max-w-md mb-6">{showingArchive
            ? 'Сюди потрапляють завершені проєкти разом з усіма задачами та файлами.'
            : 'Створіть проєкт, щоб згрупувати задачі та відстежувати загальний прогрес.'}</p>
          {hasEditRights && !showingArchive && (
            <button
              onClick={() => { setEditingProject(undefined); setIsModalOpen(true); }}
              className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition"
            >
              Створити проєкт
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sortedKeys.map(groupKey => {
            const group = groupMap.get(groupKey)!;
            const isCollapsed = collapsedGroups.has(groupKey);
            const isUngrouped = groupKey === UNGROUPED_KEY;
            const isRenaming = renamingGroup?.key === groupKey;

            return (
              <div key={groupKey} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                {/* Group header */}
                <div
                  className="flex items-center gap-3 px-5 py-3.5 cursor-pointer select-none hover:bg-gray-50 transition group border-b border-gray-100"
                  onClick={() => {
                    if (!isRenaming) toggleCollapse(groupKey);
                  }}
                >
                  <span className="text-gray-400 shrink-0">
                    {isCollapsed
                      ? <ChevronRight className="w-4 h-4" />
                      : <ChevronDown className="w-4 h-4" />}
                  </span>

                  <span className="text-gray-400 shrink-0">
                    {isCollapsed
                      ? <Folder className="w-4.5 h-4.5" />
                      : <FolderOpen className="w-4.5 h-4.5 text-blue-500" />}
                  </span>

                  {/* Name / inline edit */}
                  {isRenaming && !isUngrouped ? (
                    <div className="flex items-center gap-2 flex-1" onClick={e => e.stopPropagation()}>
                      <input
                        autoFocus
                        className="flex-1 text-sm font-semibold text-gray-800 border border-blue-400 rounded-lg px-2 py-0.5 outline-none focus:ring-2 focus:ring-blue-300"
                        value={renamingGroup.value}
                        onChange={e => setRenamingGroup({ key: groupKey, value: e.target.value })}
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleRenameCommit(groupKey);
                          if (e.key === 'Escape') setRenamingGroup(null);
                        }}
                      />
                      <button
                        onClick={() => handleRenameCommit(groupKey)}
                        className="p-1 text-green-600 hover:bg-green-50 rounded-lg transition"
                        title="Зберегти"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setRenamingGroup(null)}
                        className="p-1 text-gray-400 hover:bg-gray-100 rounded-lg transition"
                        title="Скасувати"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <span className={`flex-1 text-sm font-semibold ${isUngrouped ? 'text-gray-400 italic' : 'text-gray-800'}`}>
                      {group.label}
                    </span>
                  )}

                  <span className="text-xs text-gray-400 font-medium shrink-0 ml-1">
                    {group.projects.length} {group.projects.length === 1 ? 'проєкт' : group.projects.length < 5 ? 'проєкти' : 'проєктів'}
                  </span>

                  {/* Group actions — only for named groups, admin */}
                  {hasEditRights && isAdmin && !isUngrouped && !isRenaming && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => setRenamingGroup({ key: groupKey, value: group.label })}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                        title="Перейменувати групу"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteGroup(groupKey)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Видалити групу"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Projects grid */}
                {!isCollapsed && (
                  <div className="p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {group.projects.map(project => {
                        const projectCards = state.cards.filter(c => c.projectId === project.id);
                        const totalCards = projectCards.length;

                        const completedCards = projectCards.filter(c => c.isCompleted).length;

                        const progress = totalCards === 0 ? 0 : Math.round((completedCards / totalCards) * 100);

                        return (
                          <div key={project.id} className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden hover:shadow-md hover:border-gray-300 transition flex flex-col">
                            <div className="h-1.5 w-full" style={{ backgroundColor: project.color }} />
                            <div className="p-4 flex-1 flex flex-col">
                              <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 uppercase tracking-wide ${getStatusBg(project.status)}`}>
                                    {getStatusIcon(project.status)}
                                    {getStatusLabel(project.status)}
                                  </span>
                                  {/*
                                    Замок — не прикраса: коли проєкт закритий, це
                                    має бути видно з першого погляду, інакше
                                    легко здивуватись, чому колега не бачить
                                    задачі, про яку ви говорите.
                                  */}
                                  {isProjectRestricted(project) && (
                                    <span
                                      className="px-2 py-1 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1"
                                      title={`Доступ мають лише: ${projectAccessIds(project)
                                        .map(id => state.users.find(u => u.id === id)?.name)
                                        .filter(Boolean).join(', ') || '—'} (та адміністратори)`}
                                    >
                                      <Lock className="w-3 h-3" />
                                      {projectAccessIds(project).length}
                                    </span>
                                  )}
                                </div>
                                {/* Власника сюди додано навмисно: без цього він не міг би
                                    відкрити власний закритий проєкт і роздати до нього доступ */}
                                {hasEditRights && (canManageProjectAccess(project, currentUser || { userId: '' }) || project.managerIds.includes(currentUser?.userId || '')) && (
                                  <div className="flex items-center gap-1">
                                    <button onClick={() => handleEdit(project)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Редагувати">
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    {isArchived(project) ? (
                                      <button
                                        onClick={() => updateProject(project.id, { status: 'active' })}
                                        className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition"
                                        title="Повернути з архіву в роботу"
                                      >
                                        <ArchiveRestore className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        onClick={() => handleArchive(project)}
                                        className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition"
                                        title="Завершити й перенести в архів"
                                      >
                                        <Archive className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => confirmAction('Видалити цей проєкт? Задачі не будуть видалені, але втратять прив\'язку до проєкту.', () => deleteProject(project.id))}
                                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                      title="Видалити"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <h3 className="text-base font-bold text-gray-900 mb-1 leading-tight">{project.title}</h3>
                              {project.goal && (
                                <p className="text-sm text-blue-600 italic line-clamp-1 mb-1 flex items-center gap-1">
                                  <Target className="w-3 h-3 shrink-0" />
                                  {project.goal}
                                </p>
                              )}
                              {project.description && (
                                <p className="text-sm text-gray-500 line-clamp-2 mb-1">{project.description}</p>
                              )}
                              {(project.infoFiles?.length ?? 0) > 0 && (
                                <div className="flex items-center gap-1 text-xs text-gray-400 mb-1">
                                  <FileText className="w-3 h-3" />
                                  <span>{project.infoFiles!.length} {project.infoFiles!.length === 1 ? 'документ' : project.infoFiles!.length < 5 ? 'документи' : 'документів'}</span>
                                </div>
                              )}

                              {isArchived(project) && project.archivedAt && (
                                <div className="flex items-center gap-1 text-xs text-gray-400 mb-1">
                                  <Archive className="w-3 h-3" />
                                  <span>В архіві з {format(new Date(project.archivedAt), 'd MMM yyyy', { locale: uk })}</span>
                                </div>
                              )}

                              <div className="mt-auto space-y-3 pt-3">
                                <div className="flex items-center justify-between text-xs text-gray-500">
                                  <div className="flex items-center gap-1.5" title="Дедлайн">
                                    <Calendar className="w-3.5 h-3.5" />
                                    {project.deadline ? format(new Date(project.deadline), 'd MMM yyyy', { locale: uk }) : 'Без дедлайну'}
                                  </div>
                                  <div className="flex items-center gap-1.5" title="Задачі (Виконано / Всього)">
                                    <CheckSquare className="w-3.5 h-3.5" />
                                    {completedCards} / {totalCards}
                                  </div>
                                </div>

                                <div>
                                  <div className="flex justify-between text-xs mb-1">
                                    <span className="font-medium text-gray-700">Прогрес</span>
                                    <span className="font-bold text-gray-900">{progress}%</span>
                                  </div>
                                  <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
                                    <div
                                      className="h-full transition-all duration-500 ease-out"
                                      style={{ width: `${progress}%`, backgroundColor: project.color }}
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                                  <div className="flex -space-x-2">
                                    {project.managerIds.slice(0, 3).map(id => {
                                      const user = state.users.find(u => u.id === id);
                                      if (!user) return null;
                                      return <img key={id} src={user.avatar} className="w-6 h-6 rounded-full border-2 border-white ring-1 ring-gray-100" title={user.name} alt="" />;
                                    })}
                                    {project.managerIds.length > 3 && (
                                      <div className="w-6 h-6 rounded-full border-2 border-white bg-gray-100 text-gray-600 text-[10px] font-bold flex items-center justify-center">
                                        +{project.managerIds.length - 3}
                                      </div>
                                    )}
                                    {project.managerIds.length === 0 && (
                                      <span className="text-xs text-gray-400">Немає менеджерів</span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleOpenProjectGantt(project)}
                                      className="text-xs font-medium text-gray-500 hover:text-gray-800 transition px-2 py-1 hover:bg-gray-100 rounded-lg flex items-center gap-1"
                                      title="Розкласти задачі проєкту по днях"
                                    >
                                      <CalendarRange className="w-3.5 h-3.5" />
                                      Планування
                                    </button>
                                    <button
                                      onClick={() => handleOpenProjectBoard(project)}
                                      className="text-xs font-medium text-blue-600 hover:text-blue-800 transition px-2 py-1 hover:bg-blue-50 rounded-lg"
                                    >
                                      Дошка →
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <ProjectModal
          project={editingProject}
          onClose={() => { setIsModalOpen(false); setEditingProject(undefined); }}
        />
      )}
    </div>
  );
}
