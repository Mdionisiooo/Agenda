const STORAGE_KEYS = {
  tasks: "agenda-flow-tasks-v1",
  theme: "agenda-flow-theme-v1",
  notified: "agenda-flow-notified-v1",
};

const PRIORITY_LABELS = {
  low: "Baixa",
  medium: "Media",
  high: "Alta",
};

const STATUS_LABELS = {
  pending: "Pendente",
  completed: "Concluida",
};

const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
});

const fullDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
});

const weekdayDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
});

const state = {
  tasksByDate: loadTaskStore(),
  notified: loadJson(STORAGE_KEYS.notified, {}),
  currentMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selectedDateKey: formatDateKey(new Date()),
  filters: {
    search: "",
    status: "all",
    priority: "all",
  },
  editingTaskId: null,
  installPrompt: null,
  draggedTaskId: null,
};

const elements = {};

document.addEventListener("DOMContentLoaded", init);

function init() {
  cacheElements();
  applyTheme(loadTheme());
  bindEvents();
  renderAll();
  registerServiceWorker();
  checkUpcomingNotifications();
  setInterval(checkUpcomingNotifications, 60_000);
}

function cacheElements() {
  [
    "heroDate",
    "taskSearch",
    "statusFilter",
    "priorityFilter",
    "themeToggle",
    "installBtn",
    "exportBtn",
    "importInput",
    "clearAllBtn",
    "filterFeedback",
    "monthLabel",
    "prevMonthBtn",
    "todayBtn",
    "nextMonthBtn",
    "calendarGrid",
    "todayLabel",
    "quickAddTodayBtn",
    "summaryTotal",
    "summaryCompleted",
    "summaryPending",
    "todayTaskCount",
    "todayTasksList",
    "todayEmptyState",
    "upcomingList",
    "upcomingEmptyState",
    "modalShell",
    "closeModalBtn",
    "modalTitle",
    "modalSubtitle",
    "taskForm",
    "taskId",
    "taskTitle",
    "taskTime",
    "taskPriority",
    "taskTag",
    "taskStatus",
    "taskNotes",
    "saveTaskBtn",
    "cancelEditBtn",
    "selectedDateStats",
    "selectedDayTasks",
    "selectedDayEmptyState",
    "toastContainer",
  ].forEach((id) => {
    elements[id] = document.getElementById(id);
  });
}

function bindEvents() {
  elements.prevMonthBtn.addEventListener("click", () => shiftMonth(-1));
  elements.nextMonthBtn.addEventListener("click", () => shiftMonth(1));
  elements.todayBtn.addEventListener("click", goToToday);
  elements.quickAddTodayBtn.addEventListener("click", () => {
    const today = new Date();
    state.selectedDateKey = formatDateKey(today);
    state.currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    renderAll();
    openModal();
  });

  elements.themeToggle.addEventListener("click", toggleTheme);
  elements.exportBtn.addEventListener("click", exportTasks);
  elements.importInput.addEventListener("change", importTasks);
  elements.clearAllBtn.addEventListener("click", clearAgenda);

  elements.taskSearch.addEventListener("input", (event) => {
    state.filters.search = event.target.value.trim().toLowerCase();
    renderAll();
  });

  elements.statusFilter.addEventListener("change", (event) => {
    state.filters.status = event.target.value;
    renderAll();
  });

  elements.priorityFilter.addEventListener("change", (event) => {
    state.filters.priority = event.target.value;
    renderAll();
  });

  elements.calendarGrid.addEventListener("click", (event) => {
    const dayButton = event.target.closest(".calendar-day");
    if (!dayButton) {
      return;
    }

    state.selectedDateKey = dayButton.dataset.date;
    state.currentMonth = new Date(
      Number(dayButton.dataset.year),
      Number(dayButton.dataset.month),
      1,
    );
    renderAll();
    openModal();
  });

  elements.taskForm.addEventListener("submit", handleTaskSubmit);
  elements.cancelEditBtn.addEventListener("click", resetTaskForm);
  elements.closeModalBtn.addEventListener("click", closeModal);
  elements.modalShell.addEventListener("click", (event) => {
    if (event.target.dataset.closeModal === "true") {
      closeModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && elements.modalShell.getAttribute("aria-hidden") === "false") {
      closeModal();
    }
  });

  elements.todayTasksList.addEventListener("click", handleTaskListClick);
  elements.upcomingList.addEventListener("click", handleTaskListClick);
  elements.selectedDayTasks.addEventListener("click", handleTaskListClick);
  elements.todayTasksList.addEventListener("change", handleTaskListChange);
  elements.upcomingList.addEventListener("change", handleTaskListChange);
  elements.selectedDayTasks.addEventListener("change", handleTaskListChange);

  elements.selectedDayTasks.addEventListener("dragstart", handleDragStart);
  elements.selectedDayTasks.addEventListener("dragover", handleDragOver);
  elements.selectedDayTasks.addEventListener("drop", handleDrop);
  elements.selectedDayTasks.addEventListener("dragend", clearDragState);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    elements.installBtn.hidden = false;
  });

  elements.installBtn.addEventListener("click", installApp);

  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    elements.installBtn.hidden = true;
    showToast("Aplicativo instalado com sucesso.", "success");
  });
}

function renderAll() {
  elements.heroDate.textContent = capitalize(fullDateFormatter.format(new Date()));
  renderFilterFeedback();
  renderThemeLabel();
  renderCalendar();
  renderDashboard();
  renderSelectedDateTasks();
}

function renderCalendar() {
  elements.monthLabel.textContent = capitalize(monthFormatter.format(state.currentMonth));
  elements.calendarGrid.innerHTML = "";

  const firstDay = new Date(
    state.currentMonth.getFullYear(),
    state.currentMonth.getMonth(),
    1,
  );
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - getMondayFirstIndex(firstDay));

  for (let index = 0; index < 42; index += 1) {
    const cellDate = new Date(gridStart);
    cellDate.setDate(gridStart.getDate() + index);

    const dateKey = formatDateKey(cellDate);
    const tasks = getTasksForDate(dateKey);
    const prioritySummary = getPrioritySummary(tasks);
    const overdueCount = tasks.filter((task) => isTaskLate(dateKey, task)).length;
    const button = document.createElement("button");
    const isCurrentMonth = cellDate.getMonth() === state.currentMonth.getMonth();
    const isToday = dateKey === formatDateKey(new Date());
    const isSelected = dateKey === state.selectedDateKey;

    button.type = "button";
    button.className = [
      "calendar-day",
      tasks.length ? "has-tasks" : "is-empty",
      overdueCount ? "has-overdue" : "",
      isToday ? "is-today" : "",
      isSelected ? "is-selected" : "",
      isCurrentMonth ? "" : "is-muted",
    ]
      .filter(Boolean)
      .join(" ");
    button.dataset.date = dateKey;
    button.dataset.year = String(cellDate.getFullYear());
    button.dataset.month = String(cellDate.getMonth());

    button.innerHTML = `
      <div class="day-head">
        <span class="day-number">${cellDate.getDate()}</span>
        ${tasks.length ? `<span class="task-total">${tasks.length}</span>` : ""}
      </div>
      <div class="priority-strip">
        ${prioritySummary
          .map((priority) => `<span class="priority-dot priority-${priority}"></span>`)
          .join("")}
      </div>
      ${
        tasks.length
          ? `
            <div class="day-preview-list">
              ${tasks
                .slice(0, 2)
                .map(
                  (task) => `
                    <div class="day-preview-item ${task.completed ? "is-done" : ""}">
                      <span class="task-accent priority-${task.priority}"></span>
                      <span>${escapeHtml(task.title)}</span>
                    </div>
                  `,
                )
                .join("")}
              ${
                tasks.length > 2
                  ? `<span class="preview-more">+${tasks.length - 2} itens</span>`
                  : ""
              }
              ${
                overdueCount
                  ? `<span class="preview-more">${overdueCount} atrasada(s)</span>`
                  : ""
              }
            </div>
          `
          : '<p class="empty-preview">Dia livre</p>'
      }
    `;

    elements.calendarGrid.appendChild(button);
  }
}

function renderDashboard() {
  const todayKey = formatDateKey(new Date());
  elements.todayLabel.textContent = capitalize(fullDateFormatter.format(new Date()));

  const visibleEntries = getAllEntries().filter((entry) => matchesFilters(entry.task));
  const total = visibleEntries.length;
  const completed = visibleEntries.filter((entry) => entry.task.completed).length;
  const pending = total - completed;

  elements.summaryTotal.textContent = String(total);
  elements.summaryCompleted.textContent = String(completed);
  elements.summaryPending.textContent = String(pending);

  const todayTasks = getTasksForDate(todayKey).filter((task) => matchesFilters(task));
  const totalTodayTasks = getTasksForDate(todayKey).length;
  elements.todayTaskCount.textContent =
    totalTodayTasks === todayTasks.length
      ? `${todayTasks.length} tarefa(s)`
      : `${todayTasks.length} de ${totalTodayTasks} visiveis`;
  renderTaskCollection(elements.todayTasksList, todayTasks, todayKey, "today");
  toggleEmptyState(
    elements.todayEmptyState,
    todayTasks.length === 0,
    totalTodayTasks > 0 && todayTasks.length === 0
      ? "Nenhuma tarefa de hoje corresponde aos filtros atuais."
      : "Nada por aqui. Planeje algo importante e o dia ja ganha clareza.",
  );

  const upcomingEntries = getUpcomingEntries();
  renderUpcomingCollection(upcomingEntries);
  toggleEmptyState(
    elements.upcomingEmptyState,
    upcomingEntries.length === 0,
    "Nenhum compromisso futuro cadastrado.",
  );
}

function renderSelectedDateTasks() {
  const selectedDate = parseDateKey(state.selectedDateKey);
  const allTasks = getTasksForDate(state.selectedDateKey);
  const visibleTasks = allTasks.filter((task) => matchesFilters(task));
  const completedCount = allTasks.filter((task) => task.completed).length;
  const pendingCount = allTasks.length - completedCount;

  elements.modalTitle.textContent = capitalize(fullDateFormatter.format(selectedDate));
  elements.modalSubtitle.textContent =
    allTasks.length === 0
      ? "Dia livre. Crie a primeira tarefa para esse dia."
      : `${allTasks.length} tarefa(s) registradas para essa data.`;
  elements.selectedDateStats.textContent = `${pendingCount} pendente(s) · ${completedCount} concluida(s)`;

  renderTaskCollection(elements.selectedDayTasks, visibleTasks, state.selectedDateKey, "selected");
  toggleEmptyState(
    elements.selectedDayEmptyState,
    visibleTasks.length === 0,
    allTasks.length > 0 && visibleTasks.length === 0
      ? "Nenhuma tarefa desse dia corresponde aos filtros atuais."
      : "Nenhuma tarefa neste dia. Use o formulario para comecar.",
  );
}

function renderTaskCollection(container, tasks, dateKey, context) {
  container.innerHTML = "";

  tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = [
      "task-card",
      `priority-${task.priority}`,
      task.completed ? "done" : "",
      isTaskLate(dateKey, task) ? "overdue" : "",
      state.editingTaskId === task.id ? "is-editing" : "",
    ]
      .filter(Boolean)
      .join(" ");
    item.dataset.taskId = task.id;
    item.dataset.date = dateKey;
    item.draggable = context === "selected";

    item.innerHTML = `
      <div class="task-leading">
        <input
          class="task-toggle"
          type="checkbox"
          data-role="toggle-task"
          data-date="${dateKey}"
          data-task-id="${task.id}"
          ${task.completed ? "checked" : ""}
          aria-label="Marcar tarefa como concluida"
        />
        ${
          context === "selected"
            ? '<span class="drag-handle" aria-hidden="true">&#8942;&#8942;</span>'
            : `<span class="task-accent priority-${task.priority}" aria-hidden="true"></span>`
        }
      </div>
      <div class="task-content">
        <div class="task-topline">
          <div class="task-title-wrap">
            <span class="priority-pill ${task.priority}">${PRIORITY_LABELS[task.priority]}</span>
            <strong class="task-title-text">${escapeHtml(task.title)}</strong>
          </div>
          <div class="task-actions">
            <button class="mini-button" type="button" data-action="edit-task" data-date="${dateKey}" data-task-id="${task.id}">
              Editar
            </button>
            <button class="mini-button" type="button" data-action="open-day" data-date="${dateKey}" data-task-id="${task.id}">
              Abrir
            </button>
            <button class="mini-button" type="button" data-action="delete-task" data-date="${dateKey}" data-task-id="${task.id}">
              Excluir
            </button>
          </div>
        </div>
        <div class="task-meta">
          <span class="date-chip">${escapeHtml(getTaskDateLabel(dateKey, context))}</span>
          ${task.time ? `<span class="task-time">${escapeHtml(task.time)}</span>` : ""}
          ${task.tag ? `<span class="tag-chip">${escapeHtml(task.tag)}</span>` : ""}
          <span class="status-chip ${getStatusClass(dateKey, task)}">${getStatusText(dateKey, task)}</span>
        </div>
        ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ""}
      </div>
    `;

    container.appendChild(item);
  });
}

function renderUpcomingCollection(entries) {
  elements.upcomingList.innerHTML = "";

  entries.forEach(({ dateKey, task }) => {
    const item = document.createElement("li");
    item.className = [
      "task-card",
      `priority-${task.priority}`,
      isTaskLate(dateKey, task) ? "overdue" : "",
    ]
      .filter(Boolean)
      .join(" ");
    item.dataset.date = dateKey;
    item.dataset.taskId = task.id;

    item.innerHTML = `
      <div class="task-leading">
        <input
          class="task-toggle"
          type="checkbox"
          data-role="toggle-task"
          data-date="${dateKey}"
          data-task-id="${task.id}"
          ${task.completed ? "checked" : ""}
          aria-label="Marcar tarefa como concluida"
        />
        <span class="task-accent priority-${task.priority}" aria-hidden="true"></span>
      </div>
      <div class="task-content">
        <div class="task-topline">
          <div class="task-title-wrap">
            <span class="priority-pill ${task.priority}">${PRIORITY_LABELS[task.priority]}</span>
            <strong class="task-title-text">${escapeHtml(task.title)}</strong>
          </div>
          <div class="task-actions">
            <button class="mini-button" type="button" data-action="edit-task" data-date="${dateKey}" data-task-id="${task.id}">
              Editar
            </button>
            <button class="mini-button" type="button" data-action="delete-task" data-date="${dateKey}" data-task-id="${task.id}">
              Excluir
            </button>
          </div>
        </div>
        <div class="task-meta">
          <span class="date-chip">${escapeHtml(getTaskDateLabel(dateKey, "upcoming"))}</span>
          ${task.time ? `<span class="task-time">${escapeHtml(task.time)}</span>` : ""}
          ${task.tag ? `<span class="tag-chip">${escapeHtml(task.tag)}</span>` : ""}
          <span class="status-chip ${getStatusClass(dateKey, task)}">${getStatusText(dateKey, task)}</span>
        </div>
        ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ""}
      </div>
    `;

    elements.upcomingList.appendChild(item);
  });
}

function handleTaskSubmit(event) {
  event.preventDefault();

  const title = elements.taskTitle.value.trim();
  if (!title) {
    showToast("Digite um titulo para a tarefa.", "warning");
    elements.taskTitle.focus();
    return;
  }

  const dateKey = state.selectedDateKey;
  const tasks = getTasksForDate(dateKey);
  const taskPayload = {
    id: state.editingTaskId || createId(),
    title,
    time: elements.taskTime.value,
    priority: elements.taskPriority.value,
    tag: elements.taskTag.value.trim(),
    notes: elements.taskNotes.value.trim(),
    completed: elements.taskStatus.value === "completed",
    createdAt: state.editingTaskId
      ? getTaskById(dateKey, state.editingTaskId)?.createdAt || new Date().toISOString()
      : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextTasks = state.editingTaskId
    ? tasks.map((task) => (task.id === state.editingTaskId ? taskPayload : task))
    : [...tasks, taskPayload];

  setTasksForDate(dateKey, nextTasks);
  saveTaskStore();
  renderAll();

  if (state.editingTaskId) {
    showToast("Tarefa atualizada com sucesso.", "success");
  } else {
    showToast("Tarefa criada e salva na agenda.", "success");
  }

  resetTaskForm();
}

function handleTaskListClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) {
    return;
  }

  const { action, date, taskId } = button.dataset;
  if (!date || !taskId) {
    return;
  }

  if (action === "edit-task") {
    startEditingTask(date, taskId);
    return;
  }

  if (action === "delete-task") {
    deleteTask(date, taskId);
    return;
  }

  if (action === "open-day") {
    const parsedDate = parseDateKey(date);
    state.selectedDateKey = date;
    state.currentMonth = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1);
    renderAll();
    openModal();
  }
}

function handleTaskListChange(event) {
  const toggle = event.target.closest('[data-role="toggle-task"]');
  if (!toggle) {
    return;
  }

  const { date, taskId } = toggle.dataset;
  const tasks = getTasksForDate(date).map((task) =>
    task.id === taskId
      ? {
          ...task,
          completed: toggle.checked,
          updatedAt: new Date().toISOString(),
        }
      : task,
  );

  setTasksForDate(date, tasks);
  saveTaskStore();
  renderAll();
  showToast(toggle.checked ? "Tarefa concluida." : "Tarefa marcada como pendente.", "info");
}

function startEditingTask(dateKey, taskId) {
  const task = getTaskById(dateKey, taskId);
  if (!task) {
    return;
  }

  const parsedDate = parseDateKey(dateKey);
  state.selectedDateKey = dateKey;
  state.currentMonth = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1);
  state.editingTaskId = task.id;

  elements.taskId.value = task.id;
  elements.taskTitle.value = task.title;
  elements.taskTime.value = task.time;
  elements.taskPriority.value = task.priority;
  elements.taskTag.value = task.tag;
  elements.taskStatus.value = task.completed ? "completed" : "pending";
  elements.taskNotes.value = task.notes;
  elements.saveTaskBtn.textContent = "Salvar alteracoes";
  elements.cancelEditBtn.hidden = false;

  openModal(false);
  renderAll();
  elements.taskTitle.focus();
}

function resetTaskForm() {
  state.editingTaskId = null;
  elements.taskForm.reset();
  elements.taskPriority.value = "medium";
  elements.taskStatus.value = "pending";
  elements.taskId.value = "";
  elements.saveTaskBtn.textContent = "Salvar tarefa";
  elements.cancelEditBtn.hidden = true;
  renderSelectedDateTasks();
}

function deleteTask(dateKey, taskId) {
  const task = getTaskById(dateKey, taskId);
  if (!task) {
    return;
  }

  const confirmed = window.confirm(`Excluir a tarefa "${task.title}"?`);
  if (!confirmed) {
    return;
  }

  const nextTasks = getTasksForDate(dateKey).filter((item) => item.id !== taskId);
  setTasksForDate(dateKey, nextTasks);
  saveTaskStore();

  if (state.editingTaskId === taskId) {
    resetTaskForm();
  }

  renderAll();
  showToast("Tarefa removida da agenda.", "danger");
}

function handleDragStart(event) {
  const item = event.target.closest(".task-card");
  if (!item) {
    return;
  }

  state.draggedTaskId = item.dataset.taskId;
  item.classList.add("is-dragging");
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", state.draggedTaskId);
  }
}

function handleDragOver(event) {
  event.preventDefault();
  const item = event.target.closest(".task-card");
  clearDragTargets();
  if (item && item.dataset.taskId !== state.draggedTaskId) {
    item.classList.add("drag-target");
  }
}

function handleDrop(event) {
  event.preventDefault();
  const target = event.target.closest(".task-card");
  const draggedTaskId = state.draggedTaskId;
  clearDragTargets();

  if (!draggedTaskId) {
    return;
  }

  const tasks = [...getTasksForDate(state.selectedDateKey)];
  const fromIndex = tasks.findIndex((task) => task.id === draggedTaskId);
  const toIndex = target ? tasks.findIndex((task) => task.id === target.dataset.taskId) : -1;

  if (fromIndex === -1) {
    clearDragState();
    return;
  }

  const [movedTask] = tasks.splice(fromIndex, 1);
  if (toIndex === -1) {
    tasks.push(movedTask);
  } else {
    tasks.splice(fromIndex < toIndex ? toIndex : toIndex, 0, movedTask);
  }

  setTasksForDate(state.selectedDateKey, tasks);
  saveTaskStore();
  clearDragState();
  renderAll();
  showToast("Ordem das tarefas atualizada.", "info");
}

function clearDragState() {
  state.draggedTaskId = null;
  document.querySelectorAll(".task-card.is-dragging").forEach((item) => {
    item.classList.remove("is-dragging");
  });
  clearDragTargets();
}

function clearDragTargets() {
  document.querySelectorAll(".task-card.drag-target").forEach((item) => {
    item.classList.remove("drag-target");
  });
}

function openModal(resetFormState = true) {
  if (resetFormState) {
    resetTaskForm();
  }
  renderSelectedDateTasks();
  elements.modalShell.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setTimeout(() => elements.taskTitle.focus(), 60);
}

function closeModal() {
  elements.modalShell.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  resetTaskForm();
}

function shiftMonth(offset) {
  state.currentMonth = new Date(
    state.currentMonth.getFullYear(),
    state.currentMonth.getMonth() + offset,
    1,
  );
  renderCalendar();
}

function goToToday() {
  const today = new Date();
  state.currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  state.selectedDateKey = formatDateKey(today);
  renderAll();
}

function toggleTheme() {
  const currentTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  applyTheme(currentTheme === "dark" ? "light" : "dark");
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "dark" ? "#08111f" : "#112038");
  }
  renderThemeLabel();
}

function renderThemeLabel() {
  elements.themeToggle.textContent =
    document.documentElement.dataset.theme === "dark" ? "Modo claro" : "Modo escuro";
}

async function installApp() {
  if (!state.installPrompt) {
    return;
  }

  state.installPrompt.prompt();
  const choice = await state.installPrompt.userChoice;
  if (choice.outcome === "accepted") {
    showToast("Instalacao iniciada no navegador.", "success");
  }
  state.installPrompt = null;
  elements.installBtn.hidden = true;
}

function exportTasks() {
  const payload = {
    app: "Agenda Flow",
    version: 1,
    exportedAt: new Date().toISOString(),
    tasksByDate: state.tasksByDate,
    theme: document.documentElement.dataset.theme,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = downloadUrl;
  anchor.download = `agenda-flow-${formatDateKey(new Date())}.json`;
  anchor.click();
  URL.revokeObjectURL(downloadUrl);
  showToast("Backup exportado em JSON.", "success");
}

function importTasks(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      const source = parsed.tasksByDate || parsed.tasks || parsed;
      state.tasksByDate = normalizeTaskStore(source);
      saveTaskStore();
      renderAll();
      showToast("Agenda importada com sucesso.", "success");
    } catch (error) {
      console.error(error);
      showToast("Nao foi possivel importar esse arquivo JSON.", "danger");
    } finally {
      elements.importInput.value = "";
    }
  };
  reader.readAsText(file);
}

function clearAgenda() {
  const confirmed = window.confirm(
    "Tem certeza que deseja apagar todas as tarefas salvas nesta agenda?",
  );
  if (!confirmed) {
    return;
  }

  state.tasksByDate = {};
  state.notified = {};
  localStorage.removeItem(STORAGE_KEYS.tasks);
  localStorage.removeItem(STORAGE_KEYS.notified);
  resetTaskForm();
  renderAll();
  showToast("Agenda limpa com sucesso.", "warning");
}

function renderFilterFeedback() {
  const activeFilters = [];
  if (state.filters.search) {
    activeFilters.push(`busca: "${state.filters.search}"`);
  }
  if (state.filters.status !== "all") {
    activeFilters.push(
      `status: ${state.filters.status === "pending" ? "pendentes" : "concluidas"}`,
    );
  }
  if (state.filters.priority !== "all") {
    activeFilters.push(`prioridade: ${PRIORITY_LABELS[state.filters.priority].toLowerCase()}`);
  }

  elements.filterFeedback.textContent = activeFilters.length
    ? `Filtros ativos - ${activeFilters.join(" · ")}`
    : "Sem filtros ativos.";
}

function checkUpcomingNotifications() {
  pruneNotifications();
  const now = new Date();
  const todayKey = formatDateKey(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  getTasksForDate(todayKey).forEach((task) => {
    if (task.completed || !task.time) {
      return;
    }

    const taskMinutes = timeToMinutes(task.time);
    const diff = taskMinutes - currentMinutes;
    const ledgerKey = `${todayKey}:${task.id}`;

    if (diff >= 0 && diff <= 45 && state.notified[ledgerKey] !== todayKey) {
      state.notified[ledgerKey] = todayKey;
      localStorage.setItem(STORAGE_KEYS.notified, JSON.stringify(state.notified));
      showToast(
        diff === 0
          ? `Agora: ${task.title}`
          : `${task.title} comeca em ${diff} minuto(s).`,
        "info",
      );
    }
  });
}

function pruneNotifications() {
  const todayKey = formatDateKey(new Date());
  let hasChanges = false;

  Object.keys(state.notified).forEach((key) => {
    if (state.notified[key] !== todayKey) {
      delete state.notified[key];
      hasChanges = true;
    }
  });

  if (hasChanges) {
    localStorage.setItem(STORAGE_KEYS.notified, JSON.stringify(state.notified));
  }
}

function showToast(message, variant = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${variant}`;
  toast.textContent = message;
  elements.toastContainer.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 3200);
}

function getUpcomingEntries() {
  const today = new Date();
  const todayKey = formatDateKey(today);
  const nowMinutes = today.getHours() * 60 + today.getMinutes();

  return getAllEntries()
    .filter(({ dateKey, task }) => {
      if (task.completed || !matchesFilters(task)) {
        return false;
      }
      if (dateKey > todayKey) {
        return true;
      }
      if (dateKey < todayKey) {
        return false;
      }
      return task.time ? timeToMinutes(task.time) >= nowMinutes : true;
    })
    .sort(sortEntryBySchedule)
    .slice(0, 6);
}

function getTaskDateLabel(dateKey, context) {
  const todayKey = formatDateKey(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = formatDateKey(tomorrow);

  if (context === "today" && dateKey === todayKey) {
    return "Hoje";
  }

  if (dateKey === todayKey) {
    return "Hoje";
  }

  if (dateKey === tomorrowKey) {
    return "Amanha";
  }

  return capitalize(weekdayDateFormatter.format(parseDateKey(dateKey)));
}

function getStatusClass(dateKey, task) {
  if (task.completed) {
    return "success";
  }
  if (isTaskLate(dateKey, task)) {
    return "danger";
  }
  return "warning";
}

function getStatusText(dateKey, task) {
  if (task.completed) {
    return STATUS_LABELS.completed;
  }
  if (isTaskLate(dateKey, task)) {
    return "Atrasada";
  }
  if (isTaskApproaching(dateKey, task)) {
    return "Proxima do horario";
  }
  return STATUS_LABELS.pending;
}

function isTaskApproaching(dateKey, task) {
  if (task.completed || !task.time || dateKey !== formatDateKey(new Date())) {
    return false;
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const diff = timeToMinutes(task.time) - currentMinutes;
  return diff >= 0 && diff <= 45;
}

function isTaskLate(dateKey, task) {
  if (task.completed) {
    return false;
  }

  const today = new Date();
  const todayKey = formatDateKey(today);
  if (dateKey < todayKey) {
    return true;
  }

  if (dateKey === todayKey && task.time) {
    return timeToMinutes(task.time) < today.getHours() * 60 + today.getMinutes();
  }

  return false;
}

function matchesFilters(task) {
  const matchesStatus =
    state.filters.status === "all" ||
    (state.filters.status === "completed" && task.completed) ||
    (state.filters.status === "pending" && !task.completed);

  const matchesPriority =
    state.filters.priority === "all" || task.priority === state.filters.priority;

  if (!matchesStatus || !matchesPriority) {
    return false;
  }

  if (!state.filters.search) {
    return true;
  }

  const haystack = `${task.title} ${task.notes} ${task.tag}`.toLowerCase();
  return haystack.includes(state.filters.search);
}

function getAllEntries() {
  return Object.entries(state.tasksByDate).flatMap(([dateKey, tasks]) =>
    tasks.map((task) => ({ dateKey, task })),
  );
}

function getTasksForDate(dateKey) {
  return state.tasksByDate[dateKey] || [];
}

function setTasksForDate(dateKey, tasks) {
  const normalizedTasks = tasks.map(normalizeTask).filter(Boolean);
  if (normalizedTasks.length === 0) {
    delete state.tasksByDate[dateKey];
    return;
  }

  state.tasksByDate[dateKey] = normalizedTasks;
}

function getTaskById(dateKey, taskId) {
  return getTasksForDate(dateKey).find((task) => task.id === taskId);
}

function saveTaskStore() {
  localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(state.tasksByDate));
}

function loadTaskStore() {
  return normalizeTaskStore(loadJson(STORAGE_KEYS.tasks, {}));
}

function normalizeTaskStore(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return {};
  }

  return Object.entries(source).reduce((accumulator, [dateKey, tasks]) => {
    if (!Array.isArray(tasks)) {
      return accumulator;
    }

    const normalizedTasks = tasks.map(normalizeTask).filter(Boolean);
    if (normalizedTasks.length) {
      accumulator[dateKey] = normalizedTasks;
    }
    return accumulator;
  }, {});
}

function normalizeTask(task) {
  if (!task || typeof task !== "object") {
    return null;
  }

  const priority = ["low", "medium", "high"].includes(task.priority)
    ? task.priority
    : "medium";
  const title = String(task.title || "").trim().slice(0, 80);
  if (!title) {
    return null;
  }

  return {
    id: String(task.id || createId()),
    title,
    time: isValidTime(task.time) ? task.time : "",
    priority,
    tag: String(task.tag || "").trim().slice(0, 30),
    notes: String(task.notes || "").trim(),
    completed: Boolean(task.completed),
    createdAt: task.createdAt || new Date().toISOString(),
    updatedAt: task.updatedAt || new Date().toISOString(),
  };
}

function loadTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
  if (savedTheme === "light" || savedTheme === "dark") {
    return savedTheme;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(error);
    return fallback;
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  if (!window.location.protocol.startsWith("http")) {
    return;
  }

  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("./service-worker.js");
    } catch (error) {
      console.warn("Nao foi possivel registrar o service worker.", error);
    }
  });
}

function toggleEmptyState(element, isVisible, message) {
  element.hidden = !isVisible;
  element.textContent = message;
}

function getPrioritySummary(tasks) {
  return [...new Set(tasks.map((task) => task.priority))];
}

function createId() {
  if (window.crypto && "randomUUID" in window.crypto) {
    return window.crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sortEntryBySchedule(left, right) {
  const leftStamp = `${left.dateKey}T${left.task.time || "23:59"}`;
  const rightStamp = `${right.dateKey}T${right.task.time || "23:59"}`;
  return leftStamp.localeCompare(rightStamp);
}

function formatDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getMondayFirstIndex(date) {
  return (date.getDay() + 6) % 7;
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function isValidTime(value) {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
}

function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
