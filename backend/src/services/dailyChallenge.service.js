import prisma from '../config/prisma.js';

const DAILY_QUIZ_SETS = [
  {
    title: 'STEM & Logic Sprint',
    questions: [
      {
        id: 'q1',
        question: 'Which planet in our solar system has the highest surface gravity?',
        options: ['Saturn', 'Jupiter', 'Neptune', 'Earth'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        question: 'If 3x + 7 = 22, what is the value of 2x - 1?',
        options: ['7', '9', '11', '13'],
        correctIndex: 1,
      },
      {
        id: 'q3',
        question: 'Which organelle is primarily responsible for producing ATP in eukaryotic cells?',
        options: ['Golgi apparatus', 'Ribosome', 'Mitochondrion', 'Lysosome'],
        correctIndex: 2,
      },
      {
        id: 'q4',
        question: 'In binary, what decimal number does 10110 represent?',
        options: ['20', '22', '24', '26'],
        correctIndex: 1,
      },
    ],
  },
  {
    title: 'Physics, Math & Computing',
    questions: [
      {
        id: 'q1',
        question: 'What is the SI unit of electrical resistance?',
        options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
        correctIndex: 2,
      },
      {
        id: 'q2',
        question: 'What is the derivative of f(x) = 4x³ with respect to x?',
        options: ['4x²', '12x²', '12x³', '8x²'],
        correctIndex: 1,
      },
      {
        id: 'q3',
        question: 'Which data structure follows the Last-In, First-Out (LIFO) principle?',
        options: ['Queue', 'Linked List', 'Stack', 'Hash Map'],
        correctIndex: 2,
      },
      {
        id: 'q4',
        question: 'Light travels fastest through which of the following media?',
        options: ['Water', 'Glass', 'Vacuum', 'Diamond'],
        correctIndex: 2,
      },
    ],
  },
  {
    title: 'Chemistry & Analytical Thinking',
    questions: [
      {
        id: 'q1',
        question: 'What is the chemical symbol for Potassium?',
        options: ['P', 'Pt', 'K', 'Po'],
        correctIndex: 2,
      },
      {
        id: 'q2',
        question: 'A triangle has angles 45° and 65°. What is the third angle?',
        options: ['60°', '70°', '75°', '80°'],
        correctIndex: 1,
      },
      {
        id: 'q3',
        question: 'What is the pH value of pure neutral water at 25°C?',
        options: ['5', '6', '7', '8'],
        correctIndex: 2,
      },
      {
        id: 'q4',
        question: 'Which gas makes up approximately 78% of Earth’s atmosphere?',
        options: ['Oxygen', 'Carbon Dioxide', 'Argon', 'Nitrogen'],
        correctIndex: 3,
      },
    ],
  },
];

export function getTodayDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey() {
  const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return getTodayDateKey(d);
}

/**
 * Batch lookup of today's Daily Quiz scores + streaks for a list of userIds inside an institute.
 * Returns Map<userId, { dailyQuizScore: number, dailyStreak: number }>.
 */
export async function getDailyQuizScoreMap(instituteId, userIds = []) {
  const result = new Map();
  const cleanIds = Array.from(new Set(userIds.filter((id) => Number.isInteger(Number(id))).map(Number)));
  if (!instituteId || cleanIds.length === 0) return result;

  const todayKey = getTodayDateKey();
  try {
    const [users, challenge] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: cleanIds } },
        select: { id: true, dailyStreak: true },
      }),
      prisma.dailyChallenge.findUnique({
        where: { instituteId_dateKey: { instituteId, dateKey: todayKey } },
        select: { id: true },
      }),
    ]);

    for (const u of users) {
      result.set(u.id, { dailyQuizScore: 0, dailyStreak: u.dailyStreak || 0 });
    }

    if (challenge) {
      const attempts = await prisma.dailyChallengeAttempt.findMany({
        where: {
          instituteId,
          challengeId: challenge.id,
          userId: { in: cleanIds },
        },
        select: { userId: true, score: true },
      });
      for (const att of attempts) {
        const entry = result.get(att.userId) || { dailyQuizScore: 0, dailyStreak: 0 };
        entry.dailyQuizScore = att.score || 0;
        result.set(att.userId, entry);
      }
    }
  } catch (err) {
    console.warn('[DailyChallenge] getDailyQuizScoreMap warning:', err.message);
  }
  return result;
}

/**
 * Gets or auto-creates today's 4-question Daily Challenge for the institute.
 */
export async function getOrCreateTodayChallenge(instituteId) {
  const dateKey = getTodayDateKey();
  let challenge = await prisma.dailyChallenge.findUnique({
    where: { instituteId_dateKey: { instituteId, dateKey } },
  });

  if (!challenge) {
    const dayNum = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
    const chosen = DAILY_QUIZ_SETS[dayNum % DAILY_QUIZ_SETS.length];
    try {
      challenge = await prisma.dailyChallenge.create({
        data: {
          instituteId,
          dateKey,
          title: chosen.title,
          questions: chosen.questions,
        },
      });
    } catch {
      // Handle race condition if two users open at the exact same millisecond
      challenge = await prisma.dailyChallenge.findUnique({
        where: { instituteId_dateKey: { instituteId, dateKey } },
      });
    }
  }

  return challenge;
}

/**
 * Returns today's Daily Challenge payload + user's attempt state (hiding unanswered correctIndex).
 */
export async function getDailyChallengeForUser(instituteId, userId, { isModerator = false } = {}) {
  const challenge = await getOrCreateTodayChallenge(instituteId);
  const rawQuestions = Array.isArray(challenge.questions) ? challenge.questions : [];

  const [attempt, userRow] = await Promise.all([
    prisma.dailyChallengeAttempt.findUnique({
      where: { challengeId_userId: { challengeId: challenge.id, userId } },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { dailyStreak: true, lastQuizDate: true },
    }),
  ]);

  const answersMap = attempt?.answers && typeof attempt.answers === 'object' ? attempt.answers : {};
  const isCompleted = Boolean(attempt?.completedAt);

  // Strip correctIndex for unanswered questions so answers cannot be inspected in DevTools
  const safeQuestions = rawQuestions.map((q, idx) => {
    const recorded = answersMap[String(idx)];
    return {
      id: q.id || `q${idx + 1}`,
      question: q.question,
      options: q.options || [],
      subject: q.subject || null,
      ...(isCompleted || recorded
        ? { correctIndex: q.correctIndex, explanation: q.explanation || null }
        : {}),
    };
  });

  // Determine next unanswered index
  let nextQuestionIndex = 0;
  for (let i = 0; i < rawQuestions.length; i += 1) {
    if (!answersMap[String(i)]) {
      nextQuestionIndex = i;
      break;
    }
    nextQuestionIndex = i + 1;
  }

  return {
    challenge: {
      id: challenge.id,
      dateKey: challenge.dateKey,
      title: challenge.title,
      isCustom: Boolean(challenge.createdById),
      totalQuestions: rawQuestions.length,
      questions: safeQuestions,
    },
    ...(isModerator
      ? {
          manageQuestions: rawQuestions.map((q, idx) => ({
            id: q.id || `q${idx + 1}`,
            question: q.question,
            options: q.options || [],
            correctIndex: q.correctIndex,
            explanation: q.explanation || '',
            subject: q.subject || '',
          })),
        }
      : {}),
    attempt: attempt
      ? {
          id: attempt.id,
          score: attempt.score,
          totalQuestions: attempt.totalQuestions,
          answers: answersMap,
          disqualified: Boolean(attempt.disqualified),
          disqualifiedCount: attempt.disqualifiedCount || 0,
          completedAt: attempt.completedAt,
          nextQuestionIndex: isCompleted ? rawQuestions.length : nextQuestionIndex,
        }
      : null,
    dailyStreak: userRow?.dailyStreak || 0,
  };
}

/**
 * Admin / Teacher: Add a custom UTF-8 daily quiz question (Tamil, English, Sinhala, etc.)
 * Automatically replaces auto-generated fallback questions on first custom publish.
 */
export async function addDailyChallengeQuestion(instituteId, userId, payload = {}) {
  const question = String(payload.question || '').trim();
  const rawOptions = Array.isArray(payload.options) ? payload.options : [];
  const options = rawOptions.map((o) => String(o || '').trim());
  const correctIndex = parseInt(payload.correctIndex, 10);
  const explanation = String(payload.explanation || '').trim();
  const subject = String(payload.subject || '').trim();
  const dateKey =
    payload.activeDate && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.activeDate).trim())
      ? String(payload.activeDate).trim()
      : getTodayDateKey();

  if (!question) {
    const err = new Error('Question text is required.');
    err.status = 400;
    throw err;
  }
  if (options.length !== 4 || options.some((o) => !o)) {
    const err = new Error('Exactly 4 non-empty answer options are required.');
    err.status = 400;
    throw err;
  }
  if (isNaN(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    const err = new Error('Correct option index must be between 0 and 3.');
    err.status = 400;
    throw err;
  }

  let challenge = await prisma.dailyChallenge.findUnique({
    where: { instituteId_dateKey: { instituteId, dateKey } },
  });

  const newQ = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    question,
    options,
    correctIndex,
    explanation: explanation || null,
    subject: subject || null,
  };

  if (!challenge) {
    challenge = await prisma.dailyChallenge.create({
      data: {
        instituteId,
        dateKey,
        title: subject ? `Daily Quiz • ${subject}` : 'Institute Daily Quiz',
        questions: [newQ],
        createdById: userId,
      },
    });
  } else {
    // If existing challenge was auto-generated fallback (createdById === null), replace with custom set
    const existingList = challenge.createdById && Array.isArray(challenge.questions)
      ? challenge.questions
      : [];
    if (existingList.length >= 4) {
      const err = new Error('Maximum of 4 daily questions reached for this date. Delete one first.');
      err.status = 400;
      throw err;
    }
    const nextList = [...existingList, newQ];
    challenge = await prisma.dailyChallenge.update({
      where: { id: challenge.id },
      data: {
        questions: nextList,
        createdById: userId,
        title: challenge.createdById ? challenge.title : (subject ? `Daily Quiz • ${subject}` : 'Institute Daily Quiz'),
      },
    });
  }

  return {
    challengeId: challenge.id,
    dateKey: challenge.dateKey,
    question: newQ,
    questions: challenge.questions,
  };
}

/**
 * Admin: Bulk publish 1 to 4 UTF-8 daily quiz questions (Tamil, English, Sinhala, etc.) in a single request.
 */
export async function bulkSetDailyChallengeQuestions(instituteId, userId, payload = {}) {
  const rawList = Array.isArray(payload.questions) ? payload.questions : [];
  if (rawList.length === 0) {
    const err = new Error('Please provide at least 1 question to publish.');
    err.status = 400;
    throw err;
  }
  if (rawList.length > 4) {
    const err = new Error('A maximum of 4 questions can be published per daily quiz.');
    err.status = 400;
    throw err;
  }

  const dateKey =
    payload.activeDate && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.activeDate).trim())
      ? String(payload.activeDate).trim()
      : getTodayDateKey();

  const normalized = rawList.map((item, idx) => {
    const question = String(item?.question || '').trim();
    const options = (Array.isArray(item?.options) ? item.options : []).map((o) => String(o || '').trim());
    const correctIndex = parseInt(item?.correctIndex, 10);
    const explanation = String(item?.explanation || '').trim();
    const subject = String(item?.subject || '').trim();

    if (!question) {
      const err = new Error(`Question #${idx + 1} text is required.`);
      err.status = 400;
      throw err;
    }
    if (options.length !== 4 || options.some((o) => !o)) {
      const err = new Error(`Question #${idx + 1} must have exactly 4 non-empty options.`);
      err.status = 400;
      throw err;
    }
    if (isNaN(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      const err = new Error(`Question #${idx + 1} must have a valid correct option (A–D).`);
      err.status = 400;
      throw err;
    }

    return {
      id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      question,
      options,
      correctIndex,
      explanation: explanation || null,
      subject: subject || null,
    };
  });

  const firstSubject = normalized.find((q) => q.subject)?.subject || null;
  const title = firstSubject ? `Daily Quiz • ${firstSubject}` : 'Institute Daily Quiz';

  const saved = await prisma.dailyChallenge.upsert({
    where: { instituteId_dateKey: { instituteId, dateKey } },
    create: {
      instituteId,
      dateKey,
      title,
      questions: normalized,
      createdById: userId,
    },
    update: {
      title,
      questions: normalized,
      createdById: userId,
    },
  });

  return {
    challengeId: saved.id,
    dateKey: saved.dateKey,
    count: normalized.length,
    questions: saved.questions,
  };
}

/**
 * Admin: Remove a question from today's (or activeDate's) Daily Challenge.
 */
export async function deleteDailyChallengeQuestion(instituteId, questionId, activeDate = null) {
  const dateKey =
    activeDate && /^\d{4}-\d{2}-\d{2}$/.test(String(activeDate).trim())
      ? String(activeDate).trim()
      : getTodayDateKey();

  const challenge = await prisma.dailyChallenge.findUnique({
    where: { instituteId_dateKey: { instituteId, dateKey } },
  });
  if (!challenge) {
    const err = new Error('Daily challenge not found for this date.');
    err.status = 404;
    throw err;
  }

  const currentList = Array.isArray(challenge.questions) ? challenge.questions : [];
  const nextList = currentList.filter((q, idx) => String(q.id || `q${idx + 1}`) !== String(questionId));

  if (nextList.length === currentList.length) {
    const err = new Error('Question not found in today’s daily challenge.');
    err.status = 404;
    throw err;
  }

  const updated = await prisma.dailyChallenge.update({
    where: { id: challenge.id },
    data: {
      questions: nextList,
    },
  });

  return {
    challengeId: updated.id,
    dateKey: updated.dateKey,
    questions: updated.questions,
  };
}

/**
 * Records a single question answer, timeout, or anti-cheat disqualification immediately on the server
 * so refreshing the page never allows retrying a locked or answered question.
 */
export async function recordDailyChallengeAttempt(instituteId, userId, challengeId, payload = {}) {
  const cId = parseInt(challengeId, 10);
  const challenge = await prisma.dailyChallenge.findFirst({
    where: { id: cId, instituteId },
  });
  if (!challenge) {
    const err = new Error('Daily challenge not found in your institute.');
    err.status = 404;
    throw err;
  }

  const rawQuestions = Array.isArray(challenge.questions) ? challenge.questions : [];
  const totalQuestions = rawQuestions.length;
  const qIdx = parseInt(payload.questionIndex, 10);

  if (isNaN(qIdx) || qIdx < 0 || qIdx >= totalQuestions) {
    const err = new Error('Invalid question index.');
    err.status = 400;
    throw err;
  }

  let attempt = await prisma.dailyChallengeAttempt.findUnique({
    where: { challengeId_userId: { challengeId: challenge.id, userId } },
  });

  if (attempt?.completedAt) {
    return {
      alreadyCompleted: true,
      attempt,
      questionResult: null,
    };
  }

  const answersMap =
    attempt?.answers && typeof attempt.answers === 'object' ? { ...attempt.answers } : {};

  // Do not allow overwriting an already answered or disqualified question
  if (answersMap[String(qIdx)]) {
    return {
      alreadyRecorded: true,
      attempt,
      questionResult: answersMap[String(qIdx)],
    };
  }

  const targetQ = rawQuestions[qIdx];
  const isDisqualified = Boolean(payload.disqualified);
  const isTimedOut = Boolean(payload.timedOut);
  const selectedOpt =
    payload.selectedOptionIndex !== undefined && payload.selectedOptionIndex !== null
      ? parseInt(payload.selectedOptionIndex, 10)
      : null;

  let questionResult;
  if (isDisqualified) {
    questionResult = {
      status: 'DISQUALIFIED',
      selectedOptionIndex: null,
      isCorrect: false,
      correctIndex: targetQ.correctIndex,
      recordedAt: new Date().toISOString(),
    };
  } else if (isTimedOut || selectedOpt === null || isNaN(selectedOpt)) {
    questionResult = {
      status: 'TIMEOUT',
      selectedOptionIndex: null,
      isCorrect: false,
      correctIndex: targetQ.correctIndex,
      recordedAt: new Date().toISOString(),
    };
  } else {
    const isCorrect = selectedOpt === targetQ.correctIndex;
    questionResult = {
      status: 'ANSWERED',
      selectedOptionIndex: selectedOpt,
      isCorrect,
      correctIndex: targetQ.correctIndex,
      recordedAt: new Date().toISOString(),
    };
  }

  answersMap[String(qIdx)] = questionResult;

  const answeredKeys = Object.keys(answersMap);
  const newScore = answeredKeys.reduce((sum, k) => sum + (answersMap[k]?.isCorrect ? 1 : 0), 0);
  const newDisqCount = answeredKeys.reduce(
    (sum, k) => sum + (answersMap[k]?.status === 'DISQUALIFIED' ? 1 : 0),
    0
  );
  const allDone = answeredKeys.length >= totalQuestions || Boolean(payload.finish);
  const completedAt = allDone ? new Date() : null;

  const savedAttempt = await prisma.dailyChallengeAttempt.upsert({
    where: { challengeId_userId: { challengeId: challenge.id, userId } },
    create: {
      instituteId,
      challengeId: challenge.id,
      userId,
      score: newScore,
      totalQuestions,
      answers: answersMap,
      disqualified: newDisqCount > 0,
      disqualifiedCount: newDisqCount,
      completedAt,
    },
    update: {
      score: newScore,
      answers: answersMap,
      disqualified: newDisqCount > 0,
      disqualifiedCount: newDisqCount,
      completedAt,
    },
  });

  // Update daily streak once all questions are completed
  let dailyStreak = 0;
  if (allDone) {
    const userRow = await prisma.user.findUnique({
      where: { id: userId },
      select: { dailyStreak: true, lastQuizDate: true },
    });
    const yesterdayKey = getYesterdayDateKey();
    if (userRow?.lastQuizDate === challenge.dateKey) {
      dailyStreak = userRow.dailyStreak || 0;
    } else if (newScore >= 1) {
      dailyStreak = userRow?.lastQuizDate === yesterdayKey ? (userRow.dailyStreak || 0) + 1 : 1;
    } else {
      dailyStreak = 0;
    }
    await prisma.user.update({
      where: { id: userId },
      data: { dailyStreak, lastQuizDate: challenge.dateKey },
    });
  } else {
    const userRow = await prisma.user.findUnique({
      where: { id: userId },
      select: { dailyStreak: true },
    });
    dailyStreak = userRow?.dailyStreak || 0;
  }

  return {
    attempt: {
      id: savedAttempt.id,
      score: savedAttempt.score,
      totalQuestions: savedAttempt.totalQuestions,
      answers: answersMap,
      disqualified: Boolean(savedAttempt.disqualified),
      disqualifiedCount: savedAttempt.disqualifiedCount || 0,
      completedAt: savedAttempt.completedAt,
      nextQuestionIndex: allDone ? totalQuestions : qIdx + 1,
    },
    dailyStreak,
    questionResult,
  };
}
