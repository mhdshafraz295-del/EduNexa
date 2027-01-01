import prisma from '../config/prisma.js';
import { formatInstituteSms, sendAndLogInstituteSms, sendSms } from './notify.service.js';
import { sendPushToUsersAsync, sendPushToConnectUserAsync } from './push.service.js';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const ADMIN_HANDOFF_REGEX =
  /\b(discount|reduce|reduction|concession|kuraikka|kurakka|kuraika|kuraivu|scholarship|installment|instalment|half\s*fee|less\s*fee|bargain|refund|complaint|complain|custom\s*plan|private\s*schedule|change\s*time)\b|தள்ளுபடி|குறைக்க|புகார்/i;

const FEE_INQUIRY_REGEX =
  /\b(fee|fees|fess|course\s*fee|class\s*fee|monthly\s*fee|tuition\s*fee|payment|cost|price|rate|kattanam|charges?)\b|கட்டணம்/i;

const INFO_INQUIRY_REGEX =
  /\b(time|timing|timings|timetable|schedule|subject|subjects|class|classes|batch|medium|online|physical|eppo|eppadi|ennan|enna|evvalo|evvalavu|evalo|when|where|location|district)\b|வகுப்பு|பாடம்|நேரம்|எவ்வளவு|எப்போது/i;

export function classifyConnectInquiry(messageBody) {
  const text = String(messageBody || '').trim();
  const isAdminHandoff = ADMIN_HANDOFF_REGEX.test(text);
  const isFeeInquiry = !isAdminHandoff && FEE_INQUIRY_REGEX.test(text);
  const isInfoInquiry = !isAdminHandoff && INFO_INQUIRY_REGEX.test(text);
  return { isAdminHandoff, isFeeInquiry, isInfoInquiry };
}

function stripToGsm7Ascii(text) {
  return String(text || '')
    .replace(/[^\x20-\x7E\n\r]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

async function callGeminiAutopilot(systemInstruction, promptText) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 320 },
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => ({}));
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 1. Instant AI Auto-Reply for Connect Student Inquiries
 * Strictly scoped to verified teacher.linkedInstituteId.
 */
export function handleConnectAutoReplyAsync({ teacherId, studentId, studentName, messageBody }) {
  if (!teacherId || !studentId || !String(messageBody || '').trim()) return;

  Promise.resolve()
    .then(async () => {
      // Always record student's latest message timestamp for 24h lead tracking
      const threadState = await prisma.connectChatThreadState.upsert({
        where: { teacherId_studentId: { teacherId, studentId } },
        create: {
          teacherId,
          studentId,
          lastStudentMessageAt: new Date(),
        },
        update: {
          lastStudentMessageAt: new Date(),
        },
      });

      // Respect manual Take Over pause
      if (threadState.aiPaused) return;

      const teacher = await prisma.connectUser.findUnique({
        where: { id: teacherId },
        select: {
          id: true,
          name: true,
          role: true,
          district: true,
          medium: true,
          subjects: true,
          hourlyRate: true,
          qualification: true,
          experience: true,
          linkedInstituteId: true,
          aiAutoReplyEnabled: true,
        },
      });

      // Must be a verified linked teacher with AI Auto-Reply enabled
      if (!teacher || teacher.role !== 'TEACHER' || !teacher.linkedInstituteId || !teacher.aiAutoReplyEnabled) {
        return;
      }

      const instituteId = teacher.linkedInstituteId;

      const [inst, classes, timetable, schedules, recentMsgs] = await Promise.all([
        prisma.institute.findUnique({
          where: { id: instituteId },
          select: { name: true, phone: true, address: true },
        }),
        prisma.class.findMany({
          where: { instituteId, isActive: true },
          select: { name: true, section: true, medium: true, classType: true },
          take: 15,
        }),
        prisma.timetableSession.findMany({
          where: { instituteId, isActive: true },
          include: {
            class: { select: { name: true } },
            subject: { select: { name: true } },
          },
          take: 20,
        }),
        prisma.connectTeacherSchedule.findMany({
          where: { teacherId, isActive: true },
          select: { dayOfWeek: true, startTime: true, endTime: true, mode: true, subject: true },
          take: 12,
        }),
        prisma.connectMessage.findMany({
          where: {
            OR: [
              { senderId: studentId, receiverId: teacherId },
              { senderId: teacherId, receiverId: studentId },
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 4,
          select: { senderId: true, body: true },
        }),
      ]);

      const realFacts = {
        instituteName: inst?.name || teacher.name,
        district: teacher.district,
        medium: teacher.medium,
        subjects: teacher.subjects || '',
        hourlyFeeLkr: teacher.hourlyRate ?? null,
        qualification: teacher.qualification || '',
        experience: teacher.experience || '',
        classes: classes.map((c) => `${c.name}${c.section ? ` - ${c.section}` : ''} (${c.medium}, ${c.classType})`),
        timetable: timetable.map((t) => `${t.dayOfWeek} ${t.startTime}-${t.endTime}: ${t.subject?.name || t.class?.name || ''}`),
        connectSchedule: schedules.map((s) => `${s.dayOfWeek} ${s.startTime}-${s.endTime} (${s.mode}${s.subject ? `, ${s.subject}` : ''})`),
      };

      const historyText = recentMsgs
        .reverse()
        .map((m) => `${m.senderId === studentId ? 'Student' : 'Institute'}: ${m.body}`)
        .join('\n');

      const intent = classifyConnectInquiry(messageBody);
      const hasFeeData = realFacts.hourlyFeeLkr !== null && realFacts.hourlyFeeLkr !== undefined && Number(realFacts.hourlyFeeLkr) > 0;
      const hasInfoData = Boolean(
        realFacts.subjects ||
          realFacts.classes.length > 0 ||
          realFacts.timetable.length > 0 ||
          realFacts.connectSchedule.length > 0
      );

      const systemInstruction = [
        `You are the helpful AI assistant for "${realFacts.instituteName}" on EduNexa Connect.`,
        `Reply ONLY using these verified real institute facts (never invent fees, discounts, or schedules): ${JSON.stringify(realFacts)}.`,
        `Reply concisely (2-3 short sentences max) in the EXACT language/style the student used (English, Tamil, or Tanglish).`,
        `IMPORTANT: Natural English, Tamil, or Tanglish fee questions (e.g. "course fees", "course fees evvalo sir", "class fee evalo", "monthly fee", "kattanam", "கட்டணம்", "fees eppadi") are STANDARD fee inquiries — answer directly using hourlyFeeLkr (e.g. LKR ${realFacts.hourlyFeeLkr ?? 'N/A'}) and DO NOT output [NEEDS_ADMIN] when hourlyFeeLkr is available.`,
        `Similarly, questions about subjects, classes, medium, district, or timetable/schedule ("time", "timetable", "schedule", "eppadi", "eppo", "subject", "class") are STANDARD info inquiries — answer directly from the facts above and DO NOT output [NEEDS_ADMIN].`,
        `Output the exact prefix [NEEDS_ADMIN] ONLY if the student asks for discounts/bargaining ("discount", "kuraikka", "reduce", "scholarship", "installment", "half fee"), personal complaints, custom schedule changes, or something with zero matching data in the facts above.`,
      ].join(' ');

      const rawReply = await callGeminiAutopilot(
        systemInstruction,
        `Recent conversation:\n${historyText}\n\nLatest student message from ${studentName || 'Student'}: ${messageBody}`
      );
      if (!rawReply) return;

      const modelFlaggedAdmin = rawReply.includes('[NEEDS_ADMIN]');
      // Prevent false escalations on standard fee/info questions when real DB data exists
      let needsAdmin = intent.isAdminHandoff
        ? true
        : (intent.isFeeInquiry && hasFeeData) || (intent.isInfoInquiry && hasInfoData)
        ? false
        : modelFlaggedAdmin;

      let cleanReply = rawReply.replace(/\[NEEDS_ADMIN\]/gi, '').trim().slice(0, 1500);

      // If model accidentally wrote an admin-handoff refusal for a standard fee question when real fee exists, supply a clean grounded fee answer
      if (
        !needsAdmin &&
        intent.isFeeInquiry &&
        hasFeeData &&
        modelFlaggedAdmin
      ) {
        const feeFormatted = `LKR ${Number(realFacts.hourlyFeeLkr).toLocaleString()}`;
        const subjText = realFacts.subjects ? ` for ${realFacts.subjects}` : '';
        cleanReply = `The class fee at ${realFacts.instituteName}${subjText} is ${feeFormatted} (${realFacts.medium || 'Standard'} Medium). You can book a session or demo class directly here on EduNexa Connect.`;
      }

      if (!cleanReply) return;

      await prisma.connectMessage.create({
        data: {
          senderId: teacherId,
          receiverId: studentId,
          body: cleanReply,
        },
      });

      // Notify student with a Connect Web Push heads-up notification + sound
      sendPushToConnectUserAsync({
        userId: studentId,
        title: realFacts.instituteName || teacher.name || 'EduNexa Connect',
        body: cleanReply.slice(0, 140),
        url: '/connect?tab=chat',
        tag: `connect-autopilot-${teacherId}`,
      });

      if (needsAdmin) {
        await prisma.connectChatThreadState.update({
          where: { teacherId_studentId: { teacherId, studentId } },
          data: { needsAdminReply: true },
        });
        sendPushToUsersAsync({
          instituteId,
          role: 'ADMIN',
          title: `Needs Admin Reply: ${studentName || 'Student'}`,
          body: String(messageBody).slice(0, 120),
          url: '/connect',
          tag: `connect-needs-admin-${studentId}`,
        });
      }
    })
    .catch(() => {});
}

/**
 * 2. Instant Booking Confirmation (GSM-7 SMS to student + Admin Web Push alert)
 */
export function handleConnectBookingNotificationsAsync({ booking, student, teacher }) {
  if (!booking || !student || !teacher) return;

  Promise.resolve()
    .then(async () => {
      const dt = new Date(booking.scheduledAt);
      const dateStr = isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
      const timeStr = isNaN(dt.getTime())
        ? ''
        : dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo' });
      const whenPart = dateStr ? ` on ${dateStr}${timeStr ? ` at ${timeStr}` : ''}` : '';
      const subjectClean = stripToGsm7Ascii(booking.subject || 'your class');
      const smsBody = `Booking confirmed: ${subjectClean}${whenPart}. Open edunexa.lk/connect for details.`;

      if (teacher.linkedInstituteId) {
        const inst = await prisma.institute.findUnique({
          where: { id: teacher.linkedInstituteId },
          select: { name: true },
        });
        const instituteName = inst?.name || teacher.name || 'EduNexa';

        if (student.phone) {
          await sendAndLogInstituteSms({
            instituteId: teacher.linkedInstituteId,
            instituteName,
            phone: student.phone,
            recipientName: student.name,
            triggerType: 'BOOKING_CONFIRM',
            body: smsBody,
          });
        }

        // Real-time Push Alert to Linked Institute Admin
        sendPushToUsersAsync({
          instituteId: teacher.linkedInstituteId,
          role: 'ADMIN',
          title: 'New Connect Booking',
          body: `New booking: ${student.name} booked ${booking.subject}`,
          url: '/connect',
          tag: `connect-booking-${booking.id}`,
        });
      } else if (student.phone) {
        const formatted = formatInstituteSms('EduNexa Connect', smsBody).slice(0, 500);
        const result = await sendSms({ to: student.phone, message: formatted });
        const status = result.ok ? 'SENT' : result.skipped ? 'SKIPPED' : 'FAILED';
        await prisma.connectSmsLog
          .create({
            data: {
              recipientPhone: String(result.normalizedPhone || student.phone).slice(0, 20),
              recipientUserId: student.id,
              triggerType: 'BOOKING_CONFIRM',
              message: formatted,
              status,
              errorMessage: result.ok ? null : String(result.reason || 'Unknown').slice(0, 255),
            },
          })
          .catch(() => {});
      }
    })
    .catch(() => {});
}

/**
 * 3. Smart 24-Hour Pending Lead Follow-Up Query (strictly scoped to instituteId)
 */
export async function getPendingConnectLeadsForInstitute(instituteId) {
  const teacher = await prisma.connectUser.findFirst({
    where: { linkedInstituteId: instituteId, role: 'TEACHER' },
    select: { id: true, name: true, aiAutoReplyEnabled: true },
  });

  if (!teacher) {
    return {
      linked: false,
      teacherName: null,
      count: 0,
      leads: [],
      message: 'No EduNexa Connect teacher account is linked to your institute yet. Link it in Institute Settings.',
    };
  }

  const cutoff = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);
  const threads = await prisma.connectChatThreadState.findMany({
    where: {
      teacherId: teacher.id,
      lastStudentMessageAt: { lte: cutoff },
      followUpSentAt: null,
    },
    orderBy: { lastStudentMessageAt: 'desc' },
    take: 25,
  });

  if (threads.length === 0) {
    return { linked: true, teacherName: teacher.name, count: 0, leads: [] };
  }

  const studentIds = threads.map((t) => t.studentId);
  const [bookedRows, students] = await Promise.all([
    prisma.connectBooking.findMany({
      where: { teacherId: teacher.id, studentId: { in: studentIds } },
      select: { studentId: true },
    }),
    prisma.connectUser.findMany({
      where: { id: { in: studentIds }, role: 'STUDENT' },
      select: { id: true, name: true, phone: true, district: true, medium: true, subjects: true },
    }),
  ]);

  const bookedSet = new Set(bookedRows.map((b) => b.studentId));
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const leads = threads
    .filter((t) => !bookedSet.has(t.studentId) && studentMap.has(t.studentId))
    .map((t) => {
      const st = studentMap.get(t.studentId);
      return {
        studentId: st.id,
        name: st.name,
        phone: st.phone || '',
        district: st.district || 'Sri Lanka',
        medium: st.medium || 'English',
        subjects: st.subjects || '',
        needsAdminReply: Boolean(t.needsAdminReply),
        lastMessageAt: t.lastStudentMessageAt,
      };
    });

  return {
    linked: true,
    teacherName: teacher.name,
    count: leads.length,
    leads,
  };
}
