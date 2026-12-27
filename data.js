/* =========================================================
   중1 스터디 다이어리 - 데이터 모델, 로컬스토리지, 날짜/진도 유틸리티
   ========================================================= */

const STORAGE_KEY = 'middle1_study_diary_v1';

const SUBJECT_PALETTE = [
  { color: '#D96B52', bg: '#FCECE8', fg: '#A33F28' }, // 코랄 (국어)
  { color: '#4E7A66', bg: '#E7F2EC', fg: '#2F5744' }, // 세이지 (영어)
  { color: '#4A7AB5', bg: '#E8F1FA', fg: '#2A5285' }, // 스카이 (수학)
  { color: '#B8892D', bg: '#FBF3DC', fg: '#7D5A13' }, // 머스타드 (사회)
  { color: '#7D64A8', bg: '#F1ECF9', fg: '#533C7D' }, // 라벤더 (과학)
  { color: '#B86485', bg: '#FAECF2', fg: '#853957' }, // 로즈 (역사)
  { color: '#4F918D', bg: '#E7F4F3', fg: '#2B6360' }, // 틸 (도덕)
  { color: '#7A7D82', bg: '#EFF0F2', fg: '#494C52' }  // 슬레이트 (기타/예체능)
];

const DEFAULT_SUBJECTS = [
  { id: 'kor', name: '국어', ...SUBJECT_PALETTE[0] },
  { id: 'eng', name: '영어', ...SUBJECT_PALETTE[1] },
  { id: 'math', name: '수학', ...SUBJECT_PALETTE[2] },
  { id: 'soc', name: '사회', ...SUBJECT_PALETTE[3] },
  { id: 'sci', name: '과학', ...SUBJECT_PALETTE[4] },
  { id: 'his', name: '역사', ...SUBJECT_PALETTE[5] },
  { id: 'eth', name: '도덕', ...SUBJECT_PALETTE[6] },
  { id: 'etc', name: '예체능·기타', ...SUBJECT_PALETTE[7] }
];

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const SCHOOL_DAYS = ['월', '화', '수', '목', '금'];

const PERIOD_TIMES = [
  '09:00',
  '09:55',
  '10:50',
  '11:45',
  '13:25',
  '14:20',
  '15:15',
  '방과후'
];

const MOODS = [
  { id: 'proud', emoji: '😊', label: '뿌듯해요' },
  { id: 'fire', emoji: '🔥', label: '열공!' },
  { id: 'calm', emoji: '😌', label: '무난해요' },
  { id: 'tired', emoji: '😴', label: '피곤해요' },
  { id: 'hard', emoji: '😵', label: '어려웠어요' }
];

/* ---------- Date Helpers ---------- */
function formatDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(dateKey, offset) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + offset);
  return formatDateKey(d);
}

function getTodayKey() {
  return formatDateKey(new Date());
}

function diffDays(fromKey, toKey) {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function formatKoreanDate(dateKey) {
  const d = parseDateKey(dateKey);
  const dow = WEEKDAYS_KO[d.getDay()];
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${dow})`;
}

function getWeekDateKeys(anchorKey) {
  const d = parseDateKey(anchorKey);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setDate(d.getDate() + diffToMon);
  const keys = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(mon);
    cur.setDate(mon.getDate() + i);
    keys.push(formatDateKey(cur));
  }
  return keys;
}

function formatDDayLabel(targetDateKey, todayKey = getTodayKey()) {
  const diff = diffDays(todayKey, targetDateKey);
  if (diff === 0) return { text: 'D-Day', type: 'today', diff: 0 };
  if (diff > 0) return { text: `D-${diff}`, type: 'upcoming', diff };
  return { text: `D+${Math.abs(diff)}`, type: 'past', diff };
}

function calcDailyRecommendation(goal, todayKey = getTodayKey()) {
  const remaining = Math.max(0, goal.total - goal.current);
  if (remaining === 0) {
    return { remaining: 0, daysLeft: 0, perDay: 0, text: '목표 완주!' };
  }
  if (!goal.targetDate) {
    const fallback = Math.max(1, Math.ceil(remaining / 14));
    return { remaining, daysLeft: null, perDay: fallback, text: `하루 ${fallback}${goal.unit} 추천` };
  }
  const daysLeft = Math.max(1, diffDays(todayKey, goal.targetDate) + 1);
  const perDay = Math.max(1, Math.ceil(remaining / daysLeft));
  const rawDiff = diffDays(todayKey, goal.targetDate);
  if (rawDiff < 0) {
    return {
      remaining,
      daysLeft: 0,
      perDay: Math.min(remaining, Math.max(1, Math.ceil(remaining / 3))),
      text: `마감 지남 · 남은 ${remaining}${goal.unit} 재조정 추천`
    };
  }
  return {
    remaining,
    daysLeft,
    perDay,
    text: `마감까지 ${daysLeft}일 · 하루 ${perDay}${goal.unit}씩`
  };
}

function createId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/* ---------- Default Sample Middle School 1st Grade Timetable ---------- */
function createSampleTimetable() {
  // key: `${dayIndex}_${periodIndex}` (dayIndex: 0=월..4=금, periodIndex: 0=1교시..7=방과후)
  const raw = {
    '0_0': { subjectId: 'kor', room: '1-3반', memo: '국어 교과서' },
    '0_1': { subjectId: 'math', room: '1-3반', memo: '수학 익힘책' },
    '0_2': { subjectId: 'eng', room: '영어실', memo: '단어 시험' },
    '0_3': { subjectId: 'sci', room: '과학실', memo: '실험 노트' },
    '0_4': { subjectId: 'soc', room: '1-3반', memo: '' },
    '0_5': { subjectId: 'etc', room: '운동장', memo: '체육복' },

    '1_0': { subjectId: 'eng', room: '1-3반', memo: '' },
    '1_1': { subjectId: 'soc', room: '1-3반', memo: '지리 부도' },
    '1_2': { subjectId: 'math', room: '1-3반', memo: '프린트 지참' },
    '1_3': { subjectId: 'kor', room: '1-3반', memo: '' },
    '1_4': { subjectId: 'etc', room: '음악실', memo: '리코더' },
    '1_5': { subjectId: 'sci', room: '1-3반', memo: '' },
    '1_6': { subjectId: 'eth', room: '1-3반', memo: '' },

    '2_0': { subjectId: 'math', room: '1-3반', memo: '' },
    '2_1': { subjectId: 'kor', room: '도서관', memo: '독서록' },
    '2_2': { subjectId: 'sci', room: '과학실', memo: '' },
    '2_3': { subjectId: 'eng', room: '영어실', memo: '듣기 평가' },
    '2_4': { subjectId: 'his', room: '1-3반', memo: '' },
    '2_5': { subjectId: 'etc', room: '미술실', memo: '색연필' },

    '3_0': { subjectId: 'sci', room: '1-3반', memo: '' },
    '3_1': { subjectId: 'eng', room: '1-3반', memo: '' },
    '3_2': { subjectId: 'kor', room: '1-3반', memo: '' },
    '3_3': { subjectId: 'math', room: '1-3반', memo: '오답노트' },
    '3_4': { subjectId: 'eth', room: '1-3반', memo: '' },
    '3_5': { subjectId: 'soc', room: '1-3반', memo: '' },
    '3_6': { subjectId: 'etc', room: '강당', memo: '동아리 활동' },

    '4_0': { subjectId: 'his', room: '1-3반', memo: '연표 정리' },
    '4_1': { subjectId: 'math', room: '1-3반', memo: '' },
    '4_2': { subjectId: 'eng', room: '1-3반', memo: '' },
    '4_3': { subjectId: 'kor', room: '1-3반', memo: '모둠 발표' },
    '4_4': { subjectId: 'etc', room: '체육관', memo: '실내화' },
    '4_5': { subjectId: 'etc', room: '1-3반', memo: '주간 학급회의' }
  };
  return raw;
}

/* ---------- Initial Sample Data ---------- */
function createInitialState() {
  const today = getTodayKey();
  const exam1Date = addDays(today, 28);
  const exam2Date = addDays(today, 12);
  const goalMathId = 'goal_math_1';
  const goalEngId = 'goal_eng_1';
  const goalSciId = 'goal_sci_1';
  const goalKorId = 'goal_kor_1';

  return {
    studentName: '중1 스터디 노트',
    subjects: DEFAULT_SUBJECTS.map(s => ({ ...s })),
    goals: [
      {
        id: goalMathId,
        subjectId: 'math',
        title: '수학 1-1 개념서 끝내기',
        total: 120,
        current: 36,
        unit: '쪽',
        targetDate: addDays(today, 21),
        note: '소인수분해 ~ 일차방정식 핵심 문제 풀이'
      },
      {
        id: goalEngId,
        subjectId: 'eng',
        title: '중학 필수 영단어 30일 완성',
        total: 30,
        current: 9,
        unit: '일차',
        targetDate: addDays(today, 21),
        note: '매일 단어 암기 후 셀프 테스트'
      },
      {
        id: goalSciId,
        subjectId: 'sci',
        title: '과학 1단원 지권의 변화 요약',
        total: 16,
        current: 6,
        unit: '강',
        targetDate: addDays(today, 14),
        note: '인강 듣고 핵심 그림 그려보기'
      },
      {
        id: goalKorId,
        subjectId: 'kor',
        title: '비문학 독해 매일 2지문',
        total: 40,
        current: 14,
        unit: '지문',
        targetDate: addDays(today, 18),
        note: '중심 문장에 형광펜 표시하기'
      }
    ],
    dailyPlans: {
      [today]: {
        tasks: [
          {
            id: createId('task'),
            subjectId: 'math',
            title: '수학 1-1 개념서 끝내기',
            goalId: goalMathId,
            amount: 4,
            unit: '쪽',
            done: true
          },
          {
            id: createId('task'),
            subjectId: 'eng',
            title: '중학 필수 영단어 30일 완성',
            goalId: goalEngId,
            amount: 1,
            unit: '일차',
            done: false
          },
          {
            id: createId('task'),
            subjectId: 'kor',
            title: '비문학 독해 매일 2지문',
            goalId: goalKorId,
            amount: 2,
            unit: '지문',
            done: false
          },
          {
            id: createId('task'),
            subjectId: 'etc',
            title: '내일 학교 준비물 챙기기 (책가방 정리)',
            goalId: null,
            amount: 0,
            unit: '',
            done: false
          }
        ],
        mood: 'proud',
        reflection: '수학 문제를 차근차근 푸니까 덜 헷갈렸다. 오늘 영단어까지 꼭 끝내자!',
        studyMinutes: { math: 35, eng: 15 }
      }
    },
    exams: [
      {
        id: 'exam_1',
        title: '중간고사',
        date: exam1Date,
        memo: '국·영·수·사·과 전 범위 정리하기',
        pinned: true
      },
      {
        id: 'exam_2',
        title: '영어 듣기·단어 수행평가',
        date: exam2Date,
        memo: 'Lesson 1~2 핵심 표현 및 단어 복습',
        pinned: false
      }
    ],
    timetable: createSampleTimetable(),
    showPeriod8: false,
    schoolMemo: '• 매주 월요일 체육복 챙기기\n• 수요일 도서관 수업 전 독서록 기록 확인'
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.subjects)) {
      return createInitialState();
    }
    return parsed;
  } catch (e) {
    console.warn('저장된 데이터를 불러오는 중 오류가 발생했습니다.', e);
    return createInitialState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('데이터 저장 중 오류가 발생했습니다.', e);
  }
}
