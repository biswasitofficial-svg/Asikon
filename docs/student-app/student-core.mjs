export const STORAGE_KEY = 'asikon.student.preview.v1';

export const TOPICS = [
  {
    id: 'fractions', title: 'Fraction addition', category: 'Number skills', level: 'Foundation', icon: '½',
    description: 'Find common denominators and add fractions with confidence.',
    questions: [
      {id:'fractions-1',prompt:'What is 1/2 + 1/3? Give your answer as a reduced fraction.',accepted:['5/6'],hint:'Rewrite both fractions with a denominator of 6.',explanation:'1/2 = 3/6 and 1/3 = 2/6. Add the numerators: 3/6 + 2/6 = 5/6.'},
      {id:'fractions-2',prompt:'What is 2/3 + 1/6? Give your answer as a reduced fraction.',accepted:['5/6'],hint:'Convert 2/3 into sixths before adding.',explanation:'2/3 = 4/6. Then 4/6 + 1/6 = 5/6.'}
    ]
  },
  {
    id: 'decimals', title: 'Decimal multiplication', category: 'Number skills', level: 'Foundation', icon: '0.·',
    description: 'Multiply decimal numbers and place decimal points correctly.',
    questions: [
      {id:'decimals-1',prompt:'What is 0.3 × 0.2? Enter your answer as a decimal.',accepted:['0.06'],hint:'Multiply 3 by 2, then place two decimal digits in the product.',explanation:'3 × 2 = 6. There are two decimal places in total, so the answer is 0.06.'},
      {id:'decimals-2',prompt:'What is 1.2 × 0.5? Enter your answer as a decimal.',accepted:['0.6','0.60'],hint:'Multiplying by 0.5 is the same as taking one half.',explanation:'Half of 1.2 is 0.6.'}
    ]
  },
  {
    id: 'percentages', title: 'Percentages', category: 'Everyday maths', level: 'Foundation', icon: '%',
    description: 'Calculate a percentage of a quantity using simple steps.',
    questions: [
      {id:'percentages-1',prompt:'What is 20% of 150?',accepted:['30'],hint:'10% of 150 is 15. Double that to find 20%.',explanation:'20% = 0.2, and 0.2 × 150 = 30.'},
      {id:'percentages-2',prompt:'What is 15% of 200?',accepted:['30'],hint:'10% of 200 is 20 and 5% is 10.',explanation:'20 + 10 = 30, so 15% of 200 is 30.'}
    ]
  },
  {
    id: 'linear-equations', title: 'Linear equations', category: 'Algebra', level: 'Foundation', icon: 'x=',
    description: 'Solve one-step and two-step equations by isolating the variable.',
    questions: [
      {id:'linear-1',prompt:'Solve for x: 2x + 3 = 11. Enter the value of x.',accepted:['4','x=4'],hint:'Subtract 3 from both sides first, then divide by 2.',explanation:'2x + 3 = 11 → 2x = 8 → x = 4.'},
      {id:'linear-2',prompt:'Solve for x: 3x = 21. Enter the value of x.',accepted:['7','x=7'],hint:'Divide both sides by 3.',explanation:'x = 21 ÷ 3 = 7.'}
    ]
  },
  {
    id: 'ratios', title: 'Ratios', category: 'Everyday maths', level: 'Foundation', icon: '∶',
    description: 'Compare quantities and simplify ratios to their lowest terms.',
    questions: [
      {id:'ratios-1',prompt:'Simplify the ratio 6:9 to its lowest terms.',accepted:['2:3','2/3'],hint:'Find the greatest common factor of 6 and 9.',explanation:'The greatest common factor is 3. Divide both parts by 3 to get 2:3.'},
      {id:'ratios-2',prompt:'Simplify the ratio 10:15 to its lowest terms.',accepted:['2:3','2/3'],hint:'Divide both numbers by 5.',explanation:'10 ÷ 5 = 2 and 15 ÷ 5 = 3, so the simplified ratio is 2:3.'}
    ]
  }
];

export function createDefaultState() {
  return {
    version: 1,
    profile: {name: 'Student', level: 'University', dailyGoal: 30, reminderTime: '19:00', reminderEnabled: false, lastReminderDate: ''},
    attempts: [], tasks: [], sessions: [], reflections: [], studyChat: [], aiChat: [], currentTopic: 'fractions'
  };
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const validDate = value => typeof value === 'number' && Number.isFinite(value) && value > 0;

export function normalizeState(input) {
  const base = createDefaultState();
  if (!isObject(input) || input.version !== 1) throw new Error('This backup is not a supported Asikon student preview file.');
  const profile = isObject(input.profile) ? input.profile : {};
  base.profile.name = safeText(profile.name, 40) || 'Student';
  base.profile.level = ['School','College','University','Self-study'].includes(profile.level) ? profile.level : 'University';
  base.profile.dailyGoal = [15,20,30,45,60].includes(profile.dailyGoal) ? profile.dailyGoal : 30;
  base.profile.reminderTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(profile.reminderTime || '') ? profile.reminderTime : '19:00';
  base.profile.reminderEnabled = profile.reminderEnabled === true;
  base.profile.lastReminderDate = safeText(profile.lastReminderDate, 20);
  base.currentTopic = TOPICS.some(topic => topic.id === input.currentTopic) ? input.currentTopic : 'fractions';
  const topicIds = new Set(TOPICS.map(topic => topic.id));
  base.attempts = Array.isArray(input.attempts) ? input.attempts.filter(item => isObject(item) && topicIds.has(item.topicId) && typeof item.correct === 'boolean' && validDate(item.at)).slice(-1000).map(item => ({topicId:item.topicId,questionId:safeText(item.questionId,80),answer:safeText(item.answer,120),correct:item.correct,at:item.at})) : [];
  base.tasks = Array.isArray(input.tasks) ? input.tasks.filter(item => isObject(item) && safeText(item.title,120) && validDate(item.createdAt)).slice(-200).map(item => ({id:safeText(item.id,80),title:safeText(item.title,120),done:item.done===true,createdAt:item.createdAt,dueDate:/^\d{4}-\d{2}-\d{2}$/.test(item.dueDate||'')?item.dueDate:''})) : [];
  base.sessions = Array.isArray(input.sessions) ? input.sessions.filter(item => isObject(item) && Number.isFinite(item.seconds) && item.seconds > 0 && validDate(item.startedAt)).slice(-1000).map(item => ({seconds:Math.min(item.seconds,86400),startedAt:item.startedAt})) : [];
  base.reflections = Array.isArray(input.reflections) ? input.reflections.filter(item => isObject(item) && (safeText(item.learned,400)||safeText(item.challenge,400)) && validDate(item.at)).slice(-300).map(item => ({learned:safeText(item.learned,400),challenge:safeText(item.challenge,400),at:item.at})) : [];
  const cleanMessages = (items, roles) => Array.isArray(items) ? items.filter(item => isObject(item) && roles.includes(item.role) && safeText(item.text,1600) && validDate(item.at)).slice(-200).map(item => ({role:item.role,text:safeText(item.text,1600),at:item.at})) : [];
  base.studyChat = cleanMessages(input.studyChat, ['student','tutor']);
  base.aiChat = cleanMessages(input.aiChat, ['user','assistant']);
  return base;
}

export function checkAnswer(topicId, questionId, answer) {
  const topic = TOPICS.find(item => item.id === topicId);
  const question = topic?.questions.find(item => item.id === questionId);
  if (!question) throw new Error('That practice question is not available.');
  const normalize = value => String(value ?? '').toLowerCase().replace(/[\s,]/g,'').replace(/−/g,'-');
  const submitted = normalize(answer);
  return question.accepted.some(value => normalize(value) === submitted);
}

export function questionFor(topicId, attempts = []) {
  const topic = TOPICS.find(item => item.id === topicId) || TOPICS[0];
  const count = attempts.filter(item => item.topicId === topic.id).length;
  return topic.questions[count % topic.questions.length];
}

export function addAttempt(state, record) {
  const next = normalizeState(state);
  if (!TOPICS.some(topic => topic.id === record.topicId)) throw new Error('Unknown topic.');
  if (typeof record.correct !== 'boolean') throw new Error('Attempt result must be true or false.');
  next.attempts.push({topicId:record.topicId,questionId:safeText(record.questionId,80),answer:safeText(record.answer,120),correct:record.correct,at:validDate(record.at)?record.at:Date.now()});
  next.attempts = next.attempts.slice(-1000);
  next.currentTopic = record.topicId;
  return next;
}

export function addTask(state, title, dueDate = '', now = Date.now(), id = `task-${now}`) {
  const next = normalizeState(state);
  const clean = safeText(title,120);
  if (clean.length < 3) throw new Error('Write a task with at least 3 characters.');
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error('Choose a valid due date.');
  next.tasks.unshift({id:safeText(id,80),title:clean,done:false,createdAt:now,dueDate});
  next.tasks = next.tasks.slice(0,200);
  return next;
}

export function setTaskDone(state, id, done) {
  const next = normalizeState(state);
  next.tasks = next.tasks.map(task => task.id === id ? {...task,done:done===true} : task);
  return next;
}

export function addSession(state, seconds, startedAt = Date.now()) {
  const next = normalizeState(state);
  if (!Number.isFinite(seconds) || seconds <= 0) return next;
  next.sessions.push({seconds:Math.min(Math.floor(seconds),86400),startedAt});
  next.sessions = next.sessions.slice(-1000);
  return next;
}

export function addReflection(state, learned, challenge, at = Date.now()) {
  const next = normalizeState(state);
  const cleanLearned = safeText(learned,400);
  const cleanChallenge = safeText(challenge,400);
  if (!cleanLearned && !cleanChallenge) throw new Error('Add at least one reflection before saving.');
  next.reflections.unshift({learned:cleanLearned,challenge:cleanChallenge,at});
  next.reflections = next.reflections.slice(0,300);
  return next;
}

export function topicStats(state, topicId) {
  const attempts = state.attempts.filter(item => item.topicId === topicId);
  const correct = attempts.filter(item => item.correct).length;
  const last = attempts.at(-1);
  return {attempts:attempts.length,correct,accuracy:attempts.length?correct/attempts.length:null,needsPractice:Boolean(last&&!last.correct)};
}

export function getWeakTopics(state) {
  return TOPICS.filter(topic => topicStats(state,topic.id).needsPractice);
}

export function getTotalStudySeconds(state) {
  return state.sessions.reduce((sum,item)=>sum+item.seconds,0);
}

export function getStudySecondsForDate(state, date = new Date()) {
  const key = date.toDateString();
  return state.sessions.filter(item => new Date(item.startedAt).toDateString() === key).reduce((sum,item)=>sum+item.seconds,0);
}

export function getStreak(state, now = new Date()) {
  const days = new Set([...state.attempts.map(item=>item.at),...state.sessions.map(item=>item.startedAt)].map(value=>new Date(value).toDateString()));
  let cursor = new Date(now.getFullYear(),now.getMonth(),now.getDate());
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate()-1);
  let streak = 0;
  while(days.has(cursor.toDateString())){streak++;cursor.setDate(cursor.getDate()-1);}
  return streak;
}

export function getOverallStats(state, now = new Date()) {
  const total = state.attempts.length;
  const correct = state.attempts.filter(item=>item.correct).length;
  return {total,correct,accuracy:total?correct/total:null,studySeconds:getStudySecondsForDate(state,now),totalStudySeconds:getTotalStudySeconds(state),streak:getStreak(state,now),weakTopics:getWeakTopics(state)};
}
