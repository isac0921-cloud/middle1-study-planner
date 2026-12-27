/* =========================================================
   중1 스터디 다이어리 - 메인 애플리케이션 로직
   ========================================================= */

(function () {
  'use strict';

  let state = loadState();
  let activeTab = 'today';
  let selectedDateKey = getTodayKey();
  let todayFilterSubject = 'all';
  let goalsFilterSubject = 'all';
  let selectedSwatchIdx = 0;

  // Timer State
  const TIMER_MODES = {
    pomo25: { label: '뽀모도로 25분', seconds: 25 * 60, countUp: false },
    class45: { label: '중등 수업 45분', seconds: 45 * 60, countUp: false },
    break10: { label: '휴식 10분', seconds: 10 * 60, countUp: false },
    stopwatch: { label: '자유 스톱워치', seconds: 0, countUp: true }
  };

  let timer = {
    mode: 'pomo25',
    running: false,
    remainingSec: 25 * 60,
    elapsedSec: 0,
    intervalId: null
  };

  const RING_CIRCUMFERENCE = 2 * Math.PI * 78;

  /* ---------- Utilities ---------- */
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSubject(subjectId) {
    return (
      state.subjects.find(s => s.id === subjectId) ||
      state.subjects[state.subjects.length - 1] || {
        id: 'etc',
        name: '기타',
        color: '#7A7D82',
        bg: '#EFF0F2',
        fg: '#494C52'
      }
    );
  }

  function ensureDailyPlan(dateKey) {
    if (!state.dailyPlans[dateKey]) {
      state.dailyPlans[dateKey] = {
        tasks: [],
        mood: '',
        reflection: '',
        studyMinutes: {}
      };
    }
    if (!state.dailyPlans[dateKey].studyMinutes) {
      state.dailyPlans[dateKey].studyMinutes = {};
    }
    return state.dailyPlans[dateKey];
  }

  function persist() {
    saveState(state);
  }

  let toastTimeout = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
  }

  function computeStreak() {
    let streak = 0;
    let cursor = getTodayKey();
    for (let i = 0; i < 365; i++) {
      const plan = state.dailyPlans[cursor];
      const hasDoneTask = plan && plan.tasks && plan.tasks.some(t => t.done);
      const totalMins = plan && plan.studyMinutes
        ? Object.values(plan.studyMinutes).reduce((a, b) => a + b, 0)
        : 0;
      if (hasDoneTask || totalMins > 0) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        // If today has nothing yet, check from yesterday so yesterday's streak isn't instantly lost at morning
        if (i === 0) {
          cursor = addDays(cursor, -1);
          continue;
        }
        break;
      }
    }
    return streak;
  }

  function getPrimaryExam() {
    if (!state.exams || state.exams.length === 0) return null;
    const pinned = state.exams.find(e => e.pinned);
    if (pinned) return pinned;
    const today = getTodayKey();
    const upcoming = state.exams
      .filter(e => diffDays(today, e.date) >= 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] || state.exams[0];
  }

  /* ---------- Master Render ---------- */
  function renderAll() {
    renderHeaderAndSidebar();
    populateSubjectSelects();
    renderTodayTab();
    renderGoalsTab();
    renderTimetableTab();
    renderExamsAndWeeklyTab();
    renderTimerDisplay();
  }

  function renderHeaderAndSidebar() {
    const today = getTodayKey();
    document.getElementById('headerDateText').textContent = formatKoreanDate(selectedDateKey);
    const isToday = selectedDateKey === today;
    document.getElementById('headerTodayPill').style.display = isToday ? 'inline-block' : 'none';
    document.getElementById('btnJumpToday').style.display = isToday ? 'none' : 'inline-block';

    // Primary D-Day
    const exam = getPrimaryExam();
    const headerChip = document.getElementById('headerDDayChip');
    if (exam) {
      const info = formatDDayLabel(exam.date, today);
      document.getElementById('headerDDayName').textContent = exam.title;
      document.getElementById('headerDDayNum').textContent = info.text;
      headerChip.style.display = 'inline-flex';

      document.getElementById('sidebarDDayTitle').textContent = exam.title;
      document.getElementById('sidebarDDayCount').textContent = info.text;
      document.getElementById('sidebarDDayDate').textContent = exam.date;
    } else {
      document.getElementById('headerDDayName').textContent = '시험 등록하기';
      document.getElementById('headerDDayNum').textContent = 'D-?';
      document.getElementById('sidebarDDayTitle').textContent = '시험을 등록해 보세요';
      document.getElementById('sidebarDDayCount').textContent = 'D-?';
      document.getElementById('sidebarDDayDate').textContent = '클릭해서 추가';
    }

    // Streak
    const streak = computeStreak();
    document.getElementById('sidebarStreakText').textContent = `${streak}일째`;
  }

  function populateSubjectSelects() {
    const selects = [
      { id: 'quickTaskSubject', includeEmpty: false },
      { id: 'timerSubjectSelect', includeEmpty: false },
      { id: 'goalSubjectInput', includeEmpty: false },
      { id: 'ttSubjectSelect', includeEmpty: true }
    ];

    selects.forEach(({ id, includeEmpty }) => {
      const el = document.getElementById(id);
      if (!el) return;
      const prev = el.value;
      let html = includeEmpty ? '<option value="">(비어 있음 / 공강)</option>' : '';
      html += state.subjects
        .map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
        .join('');
      el.innerHTML = html;
      if (prev && (state.subjects.some(s => s.id === prev) || (includeEmpty && prev === ''))) {
        el.value = prev;
      }
    });
  }

  /* =========================================================
     TAB 1: 오늘의 계획 (Checklist, Mini Timetable, Mood)
     ========================================================= */
  function renderTodayTab() {
    const plan = ensureDailyPlan(selectedDateKey);

    // Filter chips
    const filterEl = document.getElementById('todaySubjectFilters');
    const usedIds = new Set(plan.tasks.map(t => t.subjectId));
    let chipsHtml = `<button class="chip-btn ${todayFilterSubject === 'all' ? 'active' : ''}" data-filter-today="all">전체 (${plan.tasks.length})</button>`;
    state.subjects.forEach(s => {
      if (usedIds.has(s.id)) {
        const count = plan.tasks.filter(t => t.subjectId === s.id).length;
        chipsHtml += `<button class="chip-btn ${todayFilterSubject === s.id ? 'active' : ''}" data-filter-today="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${count})</button>`;
      }
    });
    filterEl.innerHTML = chipsHtml;

    // Progress Bar
    const total = plan.tasks.length;
    const doneCount = plan.tasks.filter(t => t.done).length;
    const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);
    document.getElementById('dailyProgressPct').textContent = `${pct}%`;
    document.getElementById('dailyProgressFill').style.width = `${pct}%`;

    let msg = '오늘의 첫 공부를 계획해 볼까요?';
    if (total > 0 && pct === 0) msg = `총 ${total}개의 계획이 있어요. 하나씩 체크해 봐요!`;
    else if (pct > 0 && pct < 50) msg = `좋은 출발이에요! (${doneCount}/${total} 완료)`;
    else if (pct >= 50 && pct < 100) msg = `절반 넘게 해냈어요! 조금만 더 힘내요 (${doneCount}/${total})`;
    else if (pct === 100 && total > 0) msg = `🎉 오늘 계획을 모두 완주했어요! 정말 멋져요!`;
    document.getElementById('dailyProgressMsg').textContent = msg;

    // Task list
    const listEl = document.getElementById('todayTaskList');
    const visibleTasks = todayFilterSubject === 'all'
      ? plan.tasks
      : plan.tasks.filter(t => t.subjectId === todayFilterSubject);

    if (visibleTasks.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <span class="empty-emoji">📒</span>
          아직 등록된 계획이 없어요.<br/>
          위에서 할 일을 적거나 <strong>'목표 분량 불러오기'</strong>를 눌러보세요!
        </div>
      `;
    } else {
      listEl.innerHTML = visibleTasks
        .map(task => {
          const subj = getSubject(task.subjectId);
          const amountTag = task.amount > 0
            ? `<span class="amount-badge">+${task.amount}${escapeHtml(task.unit || '')} 진도 연동</span>`
            : '';
          return `
            <div class="task-item ${task.done ? 'done' : ''}" style="--subject-color:${subj.color};">
              <button class="task-checkbox" data-toggle-task="${escapeHtml(task.id)}" aria-label="완료 체크">
                ${task.done ? '✓' : ''}
              </button>
              <div class="task-main">
                <div class="task-meta-row">
                  <span class="subject-tag" style="--tag-bg:${subj.bg}; --tag-fg:${subj.fg};">${escapeHtml(subj.name)}</span>
                  ${amountTag}
                </div>
                <div class="task-title">${escapeHtml(task.title)}</div>
              </div>
              <div class="task-actions">
                <button class="btn-icon-sm btn-danger-text" data-delete-task="${escapeHtml(task.id)}" aria-label="삭제">✕</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Today's study total minutes
    const totalMins = Object.values(plan.studyMinutes).reduce((a, b) => a + b, 0);
    const hrs = Math.floor(totalMins / 60);
    const remMins = totalMins % 60;
    document.getElementById('todayStudyMinutesText').textContent =
      hrs > 0 ? `${hrs}시간 ${remMins}분` : `${remMins}분`;

    // Mini Timetable
    renderMiniTimetable();

    // Mood & Reflection
    const moodRow = document.getElementById('moodRow');
    moodRow.innerHTML = MOODS.map(m => `
      <button class="mood-btn ${plan.mood === m.id ? 'active' : ''}" data-mood="${m.id}">
        <span class="mood-emoji">${m.emoji}</span>
        <span>${m.label}</span>
      </button>
    `).join('');

    const reflectionEl = document.getElementById('dailyReflectionInput');
    if (document.activeElement !== reflectionEl) {
      reflectionEl.value = plan.reflection || '';
    }
  }

  function renderMiniTimetable() {
    const d = parseDateKey(selectedDateKey);
    const dow = d.getDay(); // 0 Sun, 1 Mon .. 5 Fri, 6 Sat
    let schoolDayIdx = dow - 1;
    let titleText = `${WEEKDAYS_KO[dow]}요일 학교 시간표`;
    if (dow === 0 || dow === 6) {
      schoolDayIdx = 0; // Monday preview on weekend
      titleText = '월요일 시간표 미리보기';
    }
    document.getElementById('miniTimetableTitle').textContent = titleText;

    const maxPeriods = state.showPeriod8 ? 8 : 7;
    const items = [];
    for (let p = 0; p < maxPeriods; p++) {
      const cell = state.timetable[`${schoolDayIdx}_${p}`];
      if (cell && cell.subjectId) {
        const subj = getSubject(cell.subjectId);
        const memoParts = [cell.room, cell.memo].filter(Boolean).join(' · ');
        items.push(`
          <div class="mini-period-item">
            <div class="mini-period-num">${p === 7 ? '방' : p + 1}</div>
            <div class="mini-period-info">
              <div class="mini-period-subj">
                <span class="color-dot" style="background:${subj.color};"></span>
                <span>${escapeHtml(subj.name)}</span>
              </div>
              <div class="mini-period-memo">${escapeHtml(memoParts || PERIOD_TIMES[p])}</div>
            </div>
          </div>
        `);
      }
    }

    const container = document.getElementById('miniTimetableList');
    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1; padding:18px;">
          등록된 수업이 없어요. '시간표' 탭에서 채워보세요!
        </div>
      `;
    } else {
      container.innerHTML = items.join('');
    }
  }

  function toggleTaskDone(taskId) {
    const plan = ensureDailyPlan(selectedDateKey);
    const task = plan.tasks.find(t => t.id === taskId);
    if (!task) return;
    task.done = !task.done;

    // Sync with linked goal progress
    if (task.goalId && task.amount > 0) {
      const goal = state.goals.find(g => g.id === task.goalId);
      if (goal) {
        if (task.done) {
          goal.current = Math.min(goal.total, goal.current + task.amount);
          showToast(`✨ '${goal.title}' 진도 +${task.amount}${goal.unit} 반영!`);
        } else {
          goal.current = Math.max(0, goal.current - task.amount);
          showToast(`진도 -${task.amount}${goal.unit} 되돌렸어요.`);
        }
      }
    }
    persist();
    renderAll();
  }

  function autoPullGoalsToToday() {
    const plan = ensureDailyPlan(selectedDateKey);
    let added = 0;

    state.goals.forEach(goal => {
      if (goal.current >= goal.total) return;
      const alreadyExists = plan.tasks.some(t => t.goalId === goal.id);
      if (alreadyExists) return;

      const rec = calcDailyRecommendation(goal, selectedDateKey);
      if (rec.perDay > 0) {
        plan.tasks.push({
          id: createId('task'),
          subjectId: goal.subjectId,
          title: goal.title,
          goalId: goal.id,
          amount: rec.perDay,
          unit: goal.unit,
          done: false
        });
        added++;
      }
    });

    if (added > 0) {
      persist();
      renderAll();
      showToast(`📚 목표에서 오늘 분량 ${added}건을 불러왔어요!`);
    } else {
      showToast('불러올 새 목표 분량이 없거나 이미 추가되어 있어요.');
    }
  }

  function postponeUndoneTasks() {
    const plan = ensureDailyPlan(selectedDateKey);
    const undone = plan.tasks.filter(t => !t.done);
    if (undone.length === 0) {
      showToast('미룰 미완료 계획이 없어요! 👏');
      return;
    }
    const nextDateKey = addDays(selectedDateKey, 1);
    const nextPlan = ensureDailyPlan(nextDateKey);
    undone.forEach(t => nextPlan.tasks.push({ ...t }));
    plan.tasks = plan.tasks.filter(t => t.done);
    persist();
    renderAll();
    showToast(`⏭️ 미완료 ${undone.length}건을 다음 날(${nextDateKey})로 옮겼어요.`);
  }

  /* =========================================================
     TAB 2: 과목별 목표 & 진도
     ========================================================= */
  function renderGoalsTab() {
    const filterEl = document.getElementById('goalsSubjectFilters');
    let chipsHtml = `<button class="chip-btn ${goalsFilterSubject === 'all' ? 'active' : ''}" data-filter-goals="all">전체 과목 (${state.goals.length})</button>`;
    state.subjects.forEach(s => {
      const cnt = state.goals.filter(g => g.subjectId === s.id).length;
      if (cnt > 0) {
        chipsHtml += `<button class="chip-btn ${goalsFilterSubject === s.id ? 'active' : ''}" data-filter-goals="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${cnt})</button>`;
      }
    });
    filterEl.innerHTML = chipsHtml;

    const visibleGoals = goalsFilterSubject === 'all'
      ? state.goals
      : state.goals.filter(g => g.subjectId === goalsFilterSubject);

    const grid = document.getElementById('goalsGrid');
    if (visibleGoals.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <span class="empty-emoji">🎯</span>
          아직 등록된 과목 목표가 없어요.<br/>
          오른쪽 위 <strong>'+ 새 목표 등록'</strong>을 눌러 문제집이나 인강 목표를 추가해 보세요!
        </div>
      `;
      return;
    }

    grid.innerHTML = visibleGoals
      .map(goal => {
        const subj = getSubject(goal.subjectId);
        const pct = Math.min(100, Math.round((goal.current / Math.max(1, goal.total)) * 100));
        const isDone = goal.current >= goal.total;
        const rec = calcDailyRecommendation(goal, getTodayKey());

        return `
          <article class="goal-card ${isDone ? 'completed' : ''}" style="--subject-color:${subj.color};">
            ${isDone ? '<div class="goal-stamp">완주! 🎉</div>' : ''}
            <div class="goal-header">
              <div>
                <span class="subject-tag" style="--tag-bg:${subj.bg}; --tag-fg:${subj.fg};">${escapeHtml(subj.name)}</span>
                <h4 class="goal-title">${escapeHtml(goal.title)}</h4>
                <div class="goal-subtitle">${escapeHtml(goal.note || (goal.targetDate ? `목표일: ${goal.targetDate}` : '마감일 미지정'))}</div>
              </div>
              <div style="display:flex; gap:4px;">
                <button class="btn-icon-sm" data-edit-goal="${escapeHtml(goal.id)}" title="수정">✎</button>
                <button class="btn-icon-sm btn-danger-text" data-delete-goal="${escapeHtml(goal.id)}" title="삭제">✕</button>
              </div>
            </div>

            <div>
              <div class="goal-progress-stats">
                <span class="goal-progress-nums">${goal.current} / ${goal.total} ${escapeHtml(goal.unit)}</span>
                <span class="goal-progress-pct">${pct}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${pct}%; background:${subj.color};"></div>
              </div>
            </div>

            <div class="goal-recommend-box">
              <span>📅 ${escapeHtml(rec.text)}</span>
              ${goal.targetDate ? `<strong>~${goal.targetDate.slice(5)}</strong>` : ''}
            </div>

            <div class="goal-controls">
              <button class="btn-icon-sm" data-step-goal="${escapeHtml(goal.id)}" data-delta="-1">-1${escapeHtml(goal.unit)}</button>
              <button class="btn-icon-sm" data-step-goal="${escapeHtml(goal.id)}" data-delta="1">+1${escapeHtml(goal.unit)}</button>
              ${!isDone && rec.perDay > 1
                ? `<button class="btn-icon-sm" data-step-goal="${escapeHtml(goal.id)}" data-delta="${rec.perDay}">+${rec.perDay}${escapeHtml(goal.unit)}</button>`
                : ''
              }
              ${!isDone
                ? `<button class="btn-secondary" style="flex:1.5; min-height:38px; padding:6px 10px; font-size:12.5px;" data-add-goal-today="${escapeHtml(goal.id)}">오늘 계획 넣기</button>`
                : ''
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  function stepGoalProgress(goalId, delta) {
    const goal = state.goals.find(g => g.id === goalId);
    if (!goal) return;
    const prev = goal.current;
    goal.current = Math.max(0, Math.min(goal.total, goal.current + delta));
    persist();
    renderAll();
    if (goal.current === goal.total && prev < goal.total) {
      showToast(`🎉 축하해요! '${goal.title}' 목표를 완주했어요!`);
    }
  }

  function addSingleGoalToSelectedDay(goalId) {
    const goal = state.goals.find(g => g.id === goalId);
    if (!goal) return;
    const plan = ensureDailyPlan(selectedDateKey);
    const rec = calcDailyRecommendation(goal, selectedDateKey);
    plan.tasks.push({
      id: createId('task'),
      subjectId: goal.subjectId,
      title: goal.title,
      goalId: goal.id,
      amount: Math.max(1, rec.perDay),
      unit: goal.unit,
      done: false
    });
    persist();
    renderAll();
    showToast(`📝 '${goal.title}' (+${Math.max(1, rec.perDay)}${goal.unit})을 ${selectedDateKey} 계획에 추가했어요!`);
  }

  function openGoalModal(goalId = null) {
    const form = document.getElementById('goalForm');
    form.reset();
    populateSubjectSelects();

    if (goalId) {
      const g = state.goals.find(item => item.id === goalId);
      if (!g) return;
      document.getElementById('goalModalTitle').textContent = '목표 수정';
      document.getElementById('goalIdInput').value = g.id;
      document.getElementById('goalSubjectInput').value = g.subjectId;
      document.getElementById('goalTitleInput').value = g.title;
      document.getElementById('goalTotalInput').value = g.total;
      document.getElementById('goalUnitInput').value = g.unit;
      document.getElementById('goalCurrentInput').value = g.current;
      document.getElementById('goalTargetDateInput').value = g.targetDate || '';
      document.getElementById('goalNoteInput').value = g.note || '';
    } else {
      document.getElementById('goalModalTitle').textContent = '새 목표 등록';
      document.getElementById('goalIdInput').value = '';
      document.getElementById('goalTargetDateInput').value = addDays(getTodayKey(), 21);
    }
    openModal('goalModal');
  }

  /* ---------- Subject Manager ---------- */
  function renderSubjectModalContent() {
    const swatchesEl = document.getElementById('subjectColorSwatches');
    swatchesEl.innerHTML = SUBJECT_PALETTE.map((p, idx) => `
      <button
        type="button"
        class="color-swatch ${idx === selectedSwatchIdx ? 'selected' : ''}"
        style="background:${p.color};"
        data-swatch-idx="${idx}"
        aria-label="색상 ${idx + 1}"
      ></button>
    `).join('');

    const listEl = document.getElementById('subjectManageList');
    listEl.innerHTML = state.subjects.map(s => `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; border:1px solid var(--line-soft); border-radius:10px; background:var(--bg-paper-soft);">
        <span class="subject-tag" style="--tag-bg:${s.bg}; --tag-fg:${s.fg}; font-size:13px; padding:4px 10px;">${escapeHtml(s.name)}</span>
        ${state.subjects.length > 1
          ? `<button type="button" class="btn-icon-sm btn-danger-text" data-delete-subject="${escapeHtml(s.id)}">삭제</button>`
          : ''
        }
      </div>
    `).join('');
  }

  /* =========================================================
     TAB 3: 학교 시간표
     ========================================================= */
  function renderTimetableTab() {
    const table = document.getElementById('timetableTable');
    const todayDow = new Date().getDay(); // 1..5 Mon..Fri
    const todaySchoolIdx = todayDow >= 1 && todayDow <= 5 ? todayDow - 1 : -1;
    const rows = state.showPeriod8 ? 8 : 7;

    document.getElementById('btnTogglePeriod8').textContent = state.showPeriod8
      ? '방과후/8교시 숨기기'
      : '방과후/8교시 표시';

    let thead = `<thead><tr><th class="col-period">교시</th>`;
    SCHOOL_DAYS.forEach((day, idx) => {
      thead += `<th class="${idx === todaySchoolIdx ? 'is-today-col' : ''}">${day}요일${idx === todaySchoolIdx ? ' ✨' : ''}</th>`;
    });
    thead += `</tr></thead>`;

    let tbody = '<tbody>';
    for (let p = 0; p < rows; p++) {
      tbody += `<tr>
        <td class="period-label-cell">
          ${p === 7 ? '방과후' : `${p + 1}교시`}
          <span class="period-time-hint">${PERIOD_TIMES[p]}</span>
        </td>`;
      for (let d = 0; d < 5; d++) {
        const key = `${d}_${p}`;
        const cell = state.timetable[key];
        const isTodayCol = d === todaySchoolIdx;
        if (cell && cell.subjectId) {
          const subj = getSubject(cell.subjectId);
          const meta = [cell.room, cell.memo].filter(Boolean).join(' · ');
          tbody += `
            <td class="${isTodayCol ? 'is-today-col' : ''}">
              <button class="tt-cell-btn" data-edit-tt="${key}">
                <span class="tt-subj-pill" style="--tag-bg:${subj.bg}; --tag-fg:${subj.fg};">${escapeHtml(subj.name)}</span>
                ${meta ? `<span class="tt-cell-meta">${escapeHtml(meta)}</span>` : ''}
              </button>
            </td>
          `;
        } else {
          tbody += `
            <td class="${isTodayCol ? 'is-today-col' : ''}">
              <button class="tt-cell-btn" data-edit-tt="${key}">
                <span class="tt-cell-empty">+ 입력</span>
              </button>
            </td>
          `;
        }
      }
      tbody += '</tr>';
    }
    tbody += '</tbody>';
    table.innerHTML = thead + tbody;

    const memoEl = document.getElementById('schoolMemoInput');
    if (document.activeElement !== memoEl) {
      memoEl.value = state.schoolMemo || '';
    }
  }

  function openTimetableModal(cellKey) {
    const [dIdx, pIdx] = cellKey.split('_').map(Number);
    populateSubjectSelects();
    document.getElementById('timetableModalTitle').textContent =
      `${SCHOOL_DAYS[dIdx]}요일 ${pIdx === 7 ? '방과후/학원' : `${pIdx + 1}교시`}`;
    document.getElementById('ttCellKeyInput').value = cellKey;

    const cell = state.timetable[cellKey] || {};
    document.getElementById('ttSubjectSelect').value = cell.subjectId || '';
    document.getElementById('ttRoomInput').value = cell.room || '';
    document.getElementById('ttMemoInput').value = cell.memo || '';
    openModal('timetableModal');
  }

  /* =========================================================
     TAB 4: 시험 D-Day & 주간 기록
     ========================================================= */
  function renderExamsAndWeeklyTab() {
    const today = getTodayKey();
    const examsGrid = document.getElementById('examsGrid');

    if (!state.exams || state.exams.length === 0) {
      examsGrid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <span class="empty-emoji">⏰</span>
          등록된 시험이나 수행평가가 없어요.<br/>
          <strong>'+ 시험 D-Day 추가'</strong>를 눌러 카운트다운을 시작해 보세요!
        </div>
      `;
    } else {
      const sorted = [...state.exams].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.date.localeCompare(b.date);
      });

      examsGrid.innerHTML = sorted
        .map(exam => {
          const info = formatDDayLabel(exam.date, today);
          return `
            <article class="dday-card ${exam.pinned ? 'pinned' : ''}">
              <div class="dday-card-top">
                <div>
                  <div class="dday-big-badge ${info.type}">${info.text}</div>
                  <h4 class="dday-card-title">${escapeHtml(exam.title)}</h4>
                  <div class="dday-card-date">${formatKoreanDate(exam.date)}</div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="btn-icon-sm" data-pin-exam="${escapeHtml(exam.id)}" title="대표 D-Day 고정">
                    ${exam.pinned ? '📌 고정됨' : '📌'}
                  </button>
                  <button class="btn-icon-sm" data-edit-exam="${escapeHtml(exam.id)}" title="수정">✎</button>
                  <button class="btn-icon-sm btn-danger-text" data-delete-exam="${escapeHtml(exam.id)}" title="삭제">✕</button>
                </div>
              </div>
              ${exam.memo ? `<div class="dday-card-memo">${escapeHtml(exam.memo)}</div>` : ''}
            </article>
          `;
        })
        .join('');
    }

    // Weekly Stamps
    const weekKeys = getWeekDateKeys(selectedDateKey);
    const stampsEl = document.getElementById('weeklyStampsGrid');
    const weeklyMinutesBySubj = {};
    let weeklyTotalMinutes = 0;

    stampsEl.innerHTML = weekKeys
      .map(key => {
        const d = parseDateKey(key);
        const plan = state.dailyPlans[key];
        const total = plan && plan.tasks ? plan.tasks.length : 0;
        const done = plan && plan.tasks ? plan.tasks.filter(t => t.done).length : 0;
        const pct = total === 0 ? 0 : Math.round((done / total) * 100);

        if (plan && plan.studyMinutes) {
          Object.entries(plan.studyMinutes).forEach(([sId, mins]) => {
            weeklyMinutesBySubj[sId] = (weeklyMinutesBySubj[sId] || 0) + mins;
            weeklyTotalMinutes += mins;
          });
        }

        let stamp = '·';
        let stampedClass = '';
        if (total > 0 && pct === 100) {
          stamp = '🌟';
          stampedClass = 'stamped';
        } else if (pct >= 60) {
          stamp = '🍀';
          stampedClass = 'stamped';
        } else if (done > 0) {
          stamp = '✏️';
          stampedClass = 'stamped';
        }

        return `
          <button class="day-stamp-card ${key === today ? 'is-today' : ''} ${key === selectedDateKey ? 'is-selected' : ''}" data-jump-date="${key}">
            <span class="day-stamp-dow">${WEEKDAYS_KO[d.getDay()]}</span>
            <span class="day-stamp-num">${d.getMonth() + 1}/${d.getDate()}</span>
            <div class="day-stamp-circle ${stampedClass}">${stamp}</div>
            <span class="day-stamp-pct">${total > 0 ? `${pct}%` : '-'}</span>
          </button>
        `;
      })
      .join('');

    // Weekly Subject Minutes Bars
    const hrs = Math.floor(weeklyTotalMinutes / 60);
    const rem = weeklyTotalMinutes % 60;
    document.getElementById('weeklyTotalMinutesBadge').textContent =
      hrs > 0 ? `총 ${hrs}시간 ${rem}분` : `총 ${rem}분`;

    const barsEl = document.getElementById('weeklySubjectBars');
    const entries = Object.entries(weeklyMinutesBySubj)
      .filter(([, mins]) => mins > 0)
      .sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      barsEl.innerHTML = `
        <div class="empty-state" style="padding:22px;">
          아직 이번 주에 집중 타이머로 기록된 시간이 없어요.<br/>
          '오늘의 계획'에서 타이머를 사용해 보세요!
        </div>
      `;
    } else {
      const maxMins = Math.max(...entries.map(([, m]) => m), 1);
      barsEl.innerHTML = entries
        .map(([sId, mins]) => {
          const subj = getSubject(sId);
          const widthPct = Math.max(6, Math.round((mins / maxMins) * 100));
          return `
            <div class="stat-bar-row">
              <span class="subject-tag" style="--tag-bg:${subj.bg}; --tag-fg:${subj.fg}; justify-content:center;">${escapeHtml(subj.name)}</span>
              <div class="stat-bar-track">
                <div class="stat-bar-fill" style="width:${widthPct}%; background:${subj.color};"></div>
              </div>
              <strong style="text-align:right; color:var(--ink-secondary);">${mins}분</strong>
            </div>
          `;
        })
        .join('');
    }
  }

  function openExamModal(examId = null) {
    document.getElementById('examForm').reset();
    if (examId) {
      const exam = state.exams.find(e => e.id === examId);
      if (!exam) return;
      document.getElementById('examModalTitle').textContent = '시험 D-Day 수정';
      document.getElementById('examIdInput').value = exam.id;
      document.getElementById('examTitleInput').value = exam.title;
      document.getElementById('examDateInput').value = exam.date;
      document.getElementById('examMemoInput').value = exam.memo || '';
      document.getElementById('examPinnedInput').checked = !!exam.pinned;
    } else {
      document.getElementById('examModalTitle').textContent = '시험 D-Day 추가';
      document.getElementById('examIdInput').value = '';
      document.getElementById('examDateInput').value = addDays(getTodayKey(), 14);
      document.getElementById('examPinnedInput').checked = state.exams.length === 0;
    }
    openModal('examModal');
  }

  /* =========================================================
     FOCUS TIMER LOGIC
     ========================================================= */
  function setTimerMode(modeKey) {
    stopTimer();
    timer.mode = modeKey;
    const cfg = TIMER_MODES[modeKey];
    timer.remainingSec = cfg.seconds;
    timer.elapsedSec = 0;

    document.querySelectorAll('.timer-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === modeKey);
    });
    document.getElementById('timerModeBadge').textContent = cfg.label;
    renderTimerDisplay();
  }

  function renderTimerDisplay() {
    const cfg = TIMER_MODES[timer.mode];
    const displaySec = cfg.countUp ? timer.elapsedSec : timer.remainingSec;
    const mins = Math.floor(displaySec / 60);
    const secs = displaySec % 60;
    document.getElementById('timerDigits').textContent =
      `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const ring = document.getElementById('timerRingProgress');
    ring.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;

    let progressRatio = 0;
    if (cfg.countUp) {
      progressRatio = (timer.elapsedSec % 3600) / 3600;
    } else {
      progressRatio = cfg.seconds > 0 ? (cfg.seconds - timer.remainingSec) / cfg.seconds : 0;
    }
    ring.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - progressRatio)}`;

    document.getElementById('btnTimerToggle').textContent = timer.running ? '⏸ 일시정지' : '▶ 시작';
    document.getElementById('timerStatusLabel').textContent = timer.running
      ? (timer.mode === 'break10' ? '잠시 쉬는 중 ☕' : '집중하는 중 🔥')
      : (timer.elapsedSec > 0 ? '잠시 멈춤' : '준비 완료');
  }

  function startTimer() {
    if (timer.running) return;
    timer.running = true;
    timer.intervalId = setInterval(() => {
      const cfg = TIMER_MODES[timer.mode];
      timer.elapsedSec++;
      if (!cfg.countUp) {
        timer.remainingSec = Math.max(0, timer.remainingSec - 1);
        if (timer.remainingSec === 0) {
          stopTimer();
          if (timer.mode !== 'break10') {
            recordTimerMinutes(Math.round(cfg.seconds / 60));
          } else {
            showToast('☕ 휴식 시간이 끝났어요! 다시 집중해 볼까요?');
          }
          timer.remainingSec = cfg.seconds;
          timer.elapsedSec = 0;
        }
      }
      renderTimerDisplay();
    }, 1000);
    renderTimerDisplay();
  }

  function stopTimer() {
    timer.running = false;
    if (timer.intervalId) {
      clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
    renderTimerDisplay();
  }

  function recordTimerMinutes(forceMins = null) {
    const mins = forceMins !== null ? forceMins : Math.floor(timer.elapsedSec / 60);
    if (mins < 1) {
      showToast('1분 이상 집중한 뒤에 기록할 수 있어요!');
      return;
    }
    const subjId = document.getElementById('timerSubjectSelect').value || state.subjects[0].id;
    const plan = ensureDailyPlan(selectedDateKey);
    plan.studyMinutes[subjId] = (plan.studyMinutes[subjId] || 0) + mins;
    timer.elapsedSec = 0;
    if (!TIMER_MODES[timer.mode].countUp) {
      timer.remainingSec = TIMER_MODES[timer.mode].seconds;
    }
    stopTimer();
    persist();
    renderAll();
    showToast(`⏱️ ${getSubject(subjId).name} ${mins}분 집중 기록 완료!`);
  }

  /* =========================================================
     NAVIGATION & EVENT BINDING
     ========================================================= */
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(p => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
    document.querySelectorAll('.nav-item, .mobile-nav-btn').forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      if (btn.getAttribute('role') === 'tab') {
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    });
  }

  function bindEvents() {
    // Tab switching
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Date navigation
    document.getElementById('btnPrevDate').addEventListener('click', () => {
      selectedDateKey = addDays(selectedDateKey, -1);
      todayFilterSubject = 'all';
      renderAll();
    });
    document.getElementById('btnNextDate').addEventListener('click', () => {
      selectedDateKey = addDays(selectedDateKey, 1);
      todayFilterSubject = 'all';
      renderAll();
    });
    document.getElementById('btnJumpToday').addEventListener('click', () => {
      selectedDateKey = getTodayKey();
      todayFilterSubject = 'all';
      renderAll();
    });

    // Shortcuts to D-Day / Timetable
    document.getElementById('headerDDayChip').addEventListener('click', () => switchTab('exams'));
    document.getElementById('sidebarDDayCard').addEventListener('click', () => switchTab('exams'));
    document.getElementById('btnGoTimetable').addEventListener('click', () => switchTab('timetable'));

    // Quick add task
    document.getElementById('quickAddTaskForm').addEventListener('submit', e => {
      e.preventDefault();
      const titleInput = document.getElementById('quickTaskTitle');
      const title = titleInput.value.trim();
      if (!title) return;
      const subjectId = document.getElementById('quickTaskSubject').value;
      const plan = ensureDailyPlan(selectedDateKey);
      plan.tasks.push({
        id: createId('task'),
        subjectId,
        title,
        goalId: null,
        amount: 0,
        unit: '',
        done: false
      });
      titleInput.value = '';
      persist();
      renderAll();
    });

    document.getElementById('btnAutoPullGoals').addEventListener('click', autoPullGoalsToToday);
    document.getElementById('btnPostponeUndone').addEventListener('click', postponeUndoneTasks);

    // Delegated clicks for Today tab
    document.getElementById('todaySubjectFilters').addEventListener('click', e => {
      const btn = e.target.closest('[data-filter-today]');
      if (!btn) return;
      todayFilterSubject = btn.dataset.filterToday;
      renderTodayTab();
    });

    document.getElementById('todayTaskList').addEventListener('click', e => {
      const toggleBtn = e.target.closest('[data-toggle-task]');
      if (toggleBtn) {
        toggleTaskDone(toggleBtn.dataset.toggleTask);
        return;
      }
      const delBtn = e.target.closest('[data-delete-task]');
      if (delBtn) {
        const plan = ensureDailyPlan(selectedDateKey);
        plan.tasks = plan.tasks.filter(t => t.id !== delBtn.dataset.deleteTask);
        persist();
        renderAll();
      }
    });

    // Mood & Reflection
    document.getElementById('moodRow').addEventListener('click', e => {
      const btn = e.target.closest('[data-mood]');
      if (!btn) return;
      const plan = ensureDailyPlan(selectedDateKey);
      plan.mood = plan.mood === btn.dataset.mood ? '' : btn.dataset.mood;
      persist();
      renderTodayTab();
    });

    document.getElementById('dailyReflectionInput').addEventListener('input', e => {
      const plan = ensureDailyPlan(selectedDateKey);
      plan.reflection = e.target.value;
      persist();
    });

    // Timer controls
    document.getElementById('timerModes').addEventListener('click', e => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      setTimerMode(btn.dataset.mode);
    });
    document.getElementById('btnTimerToggle').addEventListener('click', () => {
      if (timer.running) stopTimer();
      else startTimer();
    });
    document.getElementById('btnTimerSave').addEventListener('click', () => recordTimerMinutes());
    document.getElementById('btnTimerReset').addEventListener('click', () => {
      setTimerMode(timer.mode);
      showToast('타이머를 초기화했어요.');
    });

    // Goals tab
    document.getElementById('btnOpenNewGoal').addEventListener('click', () => openGoalModal());
    document.getElementById('goalsSubjectFilters').addEventListener('click', e => {
      const btn = e.target.closest('[data-filter-goals]');
      if (!btn) return;
      goalsFilterSubject = btn.dataset.filterGoals;
      renderGoalsTab();
    });

    document.getElementById('goalsGrid').addEventListener('click', e => {
      const stepBtn = e.target.closest('[data-step-goal]');
      if (stepBtn) {
        stepGoalProgress(stepBtn.dataset.stepGoal, Number(stepBtn.dataset.delta));
        return;
      }
      const addTodayBtn = e.target.closest('[data-add-goal-today]');
      if (addTodayBtn) {
        addSingleGoalToSelectedDay(addTodayBtn.dataset.addGoalToday);
        return;
      }
      const editBtn = e.target.closest('[data-edit-goal]');
      if (editBtn) {
        openGoalModal(editBtn.dataset.editGoal);
        return;
      }
      const delBtn = e.target.closest('[data-delete-goal]');
      if (delBtn) {
        if (!confirm('이 목표를 삭제할까요?')) return;
        state.goals = state.goals.filter(g => g.id !== delBtn.dataset.deleteGoal);
        persist();
        renderAll();
        showToast('목표를 삭제했어요.');
      }
    });

    document.getElementById('goalForm').addEventListener('submit', e => {
      e.preventDefault();
      const id = document.getElementById('goalIdInput').value;
      const total = Math.max(1, Number(document.getElementById('goalTotalInput').value));
      const current = Math.max(0, Math.min(total, Number(document.getElementById('goalCurrentInput').value)));
      const payload = {
        subjectId: document.getElementById('goalSubjectInput').value,
        title: document.getElementById('goalTitleInput').value.trim(),
        total,
        current,
        unit: document.getElementById('goalUnitInput').value,
        targetDate: document.getElementById('goalTargetDateInput').value,
        note: document.getElementById('goalNoteInput').value.trim()
      };

      if (id) {
        const idx = state.goals.findIndex(g => g.id === id);
        if (idx >= 0) state.goals[idx] = { ...state.goals[idx], ...payload };
        showToast('목표를 수정했어요.');
      } else {
        state.goals.unshift({ id: createId('goal'), ...payload });
        showToast('🎯 새 목표를 등록했어요!');
      }
      persist();
      closeModal('goalModal');
      renderAll();
    });

    // Subject management modal
    document.getElementById('btnOpenSubjectModal').addEventListener('click', () => {
      renderSubjectModalContent();
      openModal('subjectModal');
    });

    document.getElementById('subjectColorSwatches').addEventListener('click', e => {
      const btn = e.target.closest('[data-swatch-idx]');
      if (!btn) return;
      selectedSwatchIdx = Number(btn.dataset.swatchIdx);
      renderSubjectModalContent();
    });

    document.getElementById('subjectForm').addEventListener('submit', e => {
      e.preventDefault();
      const nameInput = document.getElementById('newSubjectName');
      const name = nameInput.value.trim();
      if (!name) return;
      const pal = SUBJECT_PALETTE[selectedSwatchIdx] || SUBJECT_PALETTE[0];
      state.subjects.push({
        id: createId('subj'),
        name,
        ...pal
      });
      nameInput.value = '';
      persist();
      renderSubjectModalContent();
      renderAll();
      showToast(`'${name}' 과목을 추가했어요.`);
    });

    document.getElementById('subjectManageList').addEventListener('click', e => {
      const delBtn = e.target.closest('[data-delete-subject]');
      if (!delBtn) return;
      if (state.subjects.length <= 1) return;
      if (!confirm('이 과목을 목록에서 삭제할까요?')) return;
      state.subjects = state.subjects.filter(s => s.id !== delBtn.dataset.deleteSubject);
      persist();
      renderSubjectModalContent();
      renderAll();
    });

    // Timetable tab
    document.getElementById('timetableTable').addEventListener('click', e => {
      const cellBtn = e.target.closest('[data-edit-tt]');
      if (!cellBtn) return;
      openTimetableModal(cellBtn.dataset.editTt);
    });

    document.getElementById('timetableForm').addEventListener('submit', e => {
      e.preventDefault();
      const key = document.getElementById('ttCellKeyInput').value;
      const subjectId = document.getElementById('ttSubjectSelect').value;
      const room = document.getElementById('ttRoomInput').value.trim();
      const memo = document.getElementById('ttMemoInput').value.trim();
      if (!subjectId) {
        delete state.timetable[key];
      } else {
        state.timetable[key] = { subjectId, room, memo };
      }
      persist();
      closeModal('timetableModal');
      renderAll();
      showToast('시간표를 저장했어요.');
    });

    document.getElementById('btnClearSingleCell').addEventListener('click', () => {
      const key = document.getElementById('ttCellKeyInput').value;
      delete state.timetable[key];
      persist();
      closeModal('timetableModal');
      renderAll();
    });

    document.getElementById('btnTogglePeriod8').addEventListener('click', () => {
      state.showPeriod8 = !state.showPeriod8;
      persist();
      renderAll();
    });

    document.getElementById('btnFillSampleTimetable').addEventListener('click', () => {
      if (!confirm('중1 기본 시간표 예시로 채울까요? 기존 시간표가 덮어씌워집니다.')) return;
      state.timetable = createSampleTimetable();
      persist();
      renderAll();
      showToast('🗓️ 중1 예시 시간표를 채웠어요!');
    });

    document.getElementById('btnClearTimetable').addEventListener('click', () => {
      if (!confirm('시간표를 모두 비울까요?')) return;
      state.timetable = {};
      persist();
      renderAll();
      showToast('시간표를 비웠어요.');
    });

    document.getElementById('schoolMemoInput').addEventListener('input', e => {
      state.schoolMemo = e.target.value;
      persist();
    });

    // Exams & Weekly tab
    document.getElementById('btnOpenNewExam').addEventListener('click', () => openExamModal());

    document.getElementById('examsGrid').addEventListener('click', e => {
      const pinBtn = e.target.closest('[data-pin-exam]');
      if (pinBtn) {
        const id = pinBtn.dataset.pinExam;
        state.exams.forEach(ex => {
          ex.pinned = ex.id === id;
        });
        persist();
        renderAll();
        showToast('📌 대표 시험 D-Day로 고정했어요!');
        return;
      }
      const editBtn = e.target.closest('[data-edit-exam]');
      if (editBtn) {
        openExamModal(editBtn.dataset.editExam);
        return;
      }
      const delBtn = e.target.closest('[data-delete-exam]');
      if (delBtn) {
        if (!confirm('이 시험 D-Day를 삭제할까요?')) return;
        state.exams = state.exams.filter(ex => ex.id !== delBtn.dataset.deleteExam);
        persist();
        renderAll();
        showToast('시험 일정을 삭제했어요.');
      }
    });

    document.getElementById('examForm').addEventListener('submit', e => {
      e.preventDefault();
      const id = document.getElementById('examIdInput').value;
      const pinned = document.getElementById('examPinnedInput').checked;
      const payload = {
        title: document.getElementById('examTitleInput').value.trim(),
        date: document.getElementById('examDateInput').value,
        memo: document.getElementById('examMemoInput').value.trim(),
        pinned
      };

      if (pinned) {
        state.exams.forEach(ex => { ex.pinned = false; });
      }

      if (id) {
        const idx = state.exams.findIndex(ex => ex.id === id);
        if (idx >= 0) state.exams[idx] = { ...state.exams[idx], ...payload };
        showToast('시험 D-Day를 수정했어요.');
      } else {
        state.exams.push({ id: createId('exam'), ...payload });
        showToast('⏰ 새 시험 D-Day를 추가했어요!');
      }
      persist();
      closeModal('examModal');
      renderAll();
    });

    document.getElementById('weeklyStampsGrid').addEventListener('click', e => {
      const btn = e.target.closest('[data-jump-date]');
      if (!btn) return;
      selectedDateKey = btn.dataset.jumpDate;
      todayFilterSubject = 'all';
      switchTab('today');
      renderAll();
    });

    // Backup & Settings Modal
    document.getElementById('btnOpenBackup').addEventListener('click', () => openModal('backupModal'));
    document.getElementById('btnMobileBackup').addEventListener('click', () => openModal('backupModal'));

    document.getElementById('btnExportJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-diary-backup-${getTodayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('📥 백업 파일을 저장했어요!');
    });

    document.getElementById('importJsonInput').addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.subjects)) {
            throw new Error('Invalid format');
          }
          state = parsed;
          persist();
          closeModal('backupModal');
          renderAll();
          showToast('📤 백업 데이터를 복원했어요!');
        } catch {
          alert('올바른 스터디 다이어리 백업 파일이 아닙니다.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btnResetSample').addEventListener('click', () => {
      if (!confirm('중1 샘플 데이터로 되돌릴까요? 현재 기록이 교체됩니다.')) return;
      state = createInitialState();
      selectedDateKey = getTodayKey();
      persist();
      closeModal('backupModal');
      renderAll();
      showToast('🔄 샘플 데이터로 초기화했어요.');
    });

    document.getElementById('btnClearAllData').addEventListener('click', () => {
      if (!confirm('모든 목표, 계획, 시간표, 시험 기록을 비우고 새로 시작할까요?')) return;
      state = {
        studentName: '중1 스터디 노트',
        subjects: DEFAULT_SUBJECTS.map(s => ({ ...s })),
        goals: [],
        dailyPlans: {},
        exams: [],
        timetable: {},
        showPeriod8: false,
        schoolMemo: ''
      };
      selectedDateKey = getTodayKey();
      persist();
      closeModal('backupModal');
      renderAll();
      showToast('✨ 깨끗한 새 노트로 시작해요!');
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });
    });
  }

  /* ---------- Init ---------- */
  bindEvents();
  renderAll();
})();
