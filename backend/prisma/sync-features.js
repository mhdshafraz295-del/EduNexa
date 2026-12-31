import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const NEW_FEATURES = [
  {
    code: 'COMMUNITY',
    name: 'Community Workspace (Groups & Stories)',
    category: 'Engagement',
    description: 'Tenant-isolated class/subject group chats, voice notes, polls, and 48h stories',
  },
  {
    code: 'DAILY_QUIZ',
    name: 'Daily Quiz & Streak Challenge',
    category: 'Engagement',
    description: 'Daily timed MCQ challenges with anti-cheat lock, streaks, and glowing DP rings',
  },
  {
    code: 'SMS_NOTIFICATIONS',
    name: 'SMS Alerts & Notifications',
    category: 'Communication',
    description: 'Prepaid SMS alerts for attendance, fee reminders, and exam announcements',
  },
  {
    code: 'BULK_IMPORT',
    name: 'Bulk CSV / TXT Import',
    category: 'Academic',
    description: 'Bulk import students, MCQ exam questions, and daily quizzes via CSV or TXT files',
  },
];

async function main() {
  console.log('🔄 Syncing EduNexa Feature Catalog (idempotent upsert)...');
  for (const f of NEW_FEATURES) {
    await prisma.feature.upsert({
      where: { code: f.code },
      update: { name: f.name, category: f.category, description: f.description },
      create: { code: f.code, name: f.name, category: f.category, description: f.description },
    });
    console.log(`  ✓ ${f.code} (${f.category}) — ${f.name}`);
  }
  const total = await prisma.feature.count();
  console.log(`✅ Feature catalog sync complete. Total features in DB: ${total}`);
}

main()
  .catch((err) => {
    console.error('❌ Feature sync failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
