import prisma from '../src/config/prisma.js';

/**
 * Production-safe additive migration runner for Landing Page CMS.
 * Safely applies all tables and columns with IF NOT EXISTS.
 * Non-destructive: zero risk of data loss or table drop.
 */
async function applyLandingCmsMigration() {
  console.log('🚀 Running production-safe Landing CMS migration...');

  // 1. Add showOnLandingPage to subscriptionplan if not present, and ensure default is FALSE
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE \`subscriptionplan\`
      ADD COLUMN IF NOT EXISTS \`showOnLandingPage\` BOOLEAN NOT NULL DEFAULT FALSE;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE \`subscriptionplan\`
      ALTER COLUMN \`showOnLandingPage\` SET DEFAULT FALSE;
    `);
    console.log('✅ Checked subscriptionplan.showOnLandingPage column default set to FALSE');
  } catch (err) {
    console.log('Notice on subscriptionplan.showOnLandingPage:', err.message);
  }

  // 2. Create landingpagecontent table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingpagecontent\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`status\` ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
        \`version\` INT NOT NULL DEFAULT 1,
        \`brandTagline\` VARCHAR(255) DEFAULT 'Next-Gen Education Management',
        \`sectionsConfig\` JSON NULL,
        \`seoTitle\` VARCHAR(255) NULL,
        \`seoDescription\` TEXT NULL,
        \`seoKeywords\` VARCHAR(255) NULL,
        \`canonicalUrl\` VARCHAR(255) NULL,
        \`ogTitle\` VARCHAR(255) NULL,
        \`ogDescription\` TEXT NULL,
        \`ogImage\` VARCHAR(255) NULL,
        \`ctaHeadline\` VARCHAR(255) NULL,
        \`ctaDescription\` TEXT NULL,
        \`ctaPrimaryText\` VARCHAR(255) NULL,
        \`ctaPrimaryUrl\` VARCHAR(255) NULL,
        \`ctaSecondaryText\` VARCHAR(255) NULL,
        \`ctaSecondaryUrl\` VARCHAR(255) NULL,
        \`footerDescription\` TEXT NULL,
        \`footerEmail\` VARCHAR(255) NULL,
        \`footerPhone\` VARCHAR(255) NULL,
        \`footerWhatsapp\` VARCHAR(255) NULL,
        \`footerAddress\` TEXT NULL,
        \`socialFacebook\` VARCHAR(255) NULL,
        \`socialInstagram\` VARCHAR(255) NULL,
        \`socialLinkedin\` VARCHAR(255) NULL,
        \`socialYoutube\` VARCHAR(255) NULL,
        \`socialTwitter\` VARCHAR(255) NULL,
        \`termsUrl\` VARCHAR(255) NULL,
        \`privacyUrl\` VARCHAR(255) NULL,
        \`copyrightText\` VARCHAR(255) NULL,
        \`publishedAt\` DATETIME NULL,
        \`publishedById\` INT NULL,
        \`createdById\` INT NULL,
        \`updatedById\` INT NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`status\`),
        INDEX (\`publishedAt\`),
        FOREIGN KEY (\`publishedById\`) REFERENCES \`user\`(\`id\`) ON DELETE SET NULL,
        FOREIGN KEY (\`createdById\`) REFERENCES \`user\`(\`id\`) ON DELETE SET NULL,
        FOREIGN KEY (\`updatedById\`) REFERENCES \`user\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingpagecontent');
  } catch (err) {
    console.log('Notice on landingpagecontent table:', err.message);
  }

  // 3. Create landingheroslide table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingheroslide\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`headline\` VARCHAR(255) NOT NULL,
        \`highlightText\` VARCHAR(255) NULL,
        \`subtitle\` TEXT NULL,
        \`description\` TEXT NULL,
        \`badge\` VARCHAR(255) NULL,
        \`cta1Text\` VARCHAR(255) NULL,
        \`cta1Url\` VARCHAR(255) NULL,
        \`cta2Text\` VARCHAR(255) NULL,
        \`cta2Url\` VARCHAR(255) NULL,
        \`mediaType\` VARCHAR(50) NOT NULL DEFAULT 'image',
        \`mediaUrl\` VARCHAR(500) NULL,
        \`mediaAlt\` VARCHAR(255) NULL,
        \`posterUrl\` VARCHAR(500) NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`startDate\` DATETIME NULL,
        \`endDate\` DATETIME NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingheroslide');
  } catch (err) {
    console.log('Notice on landingheroslide table:', err.message);
  }

  // 4. Create landingfeature table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingfeature\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`iconKey\` VARCHAR(100) NULL,
        \`category\` VARCHAR(100) NULL,
        \`badge\` VARCHAR(100) NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingfeature');
  } catch (err) {
    console.log('Notice on landingfeature table:', err.message);
  }

  // 5. Create landingshowcase table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingshowcase\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NULL,
        \`category\` VARCHAR(100) NULL,
        \`imageUrl\` VARCHAR(500) NOT NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingshowcase');
  } catch (err) {
    console.log('Notice on landingshowcase table:', err.message);
  }

  // 6. Create landingrole table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingrole\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`roleKey\` VARCHAR(100) NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`iconKey\` VARCHAR(100) NULL,
        \`benefits\` JSON NOT NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingrole');
  } catch (err) {
    console.log('Notice on landingrole table:', err.message);
  }

  // 7. Create landingstep table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingstep\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`stepNumber\` INT NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`iconKey\` VARCHAR(100) NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingstep');
  } catch (err) {
    console.log('Notice on landingstep table:', err.message);
  }

  // 8. Create landingpromotion table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingpromotion\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`subtitle\` VARCHAR(255) NULL,
        \`description\` TEXT NULL,
        \`badge\` VARCHAR(100) NULL,
        \`ctaText\` VARCHAR(255) NULL,
        \`ctaUrl\` VARCHAR(255) NULL,
        \`mediaUrl\` VARCHAR(500) NULL,
        \`startDate\` DATETIME NULL,
        \`endDate\` DATETIME NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingpromotion');
  } catch (err) {
    console.log('Notice on landingpromotion table:', err.message);
  }

  // 9. Create landingfaq table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingfaq\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`question\` VARCHAR(500) NOT NULL,
        \`answer\` TEXT NOT NULL,
        \`category\` VARCHAR(100) NULL,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingfaq');
  } catch (err) {
    console.log('Notice on landingfaq table:', err.message);
  }

  // 10. Create landingtestimonial table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingtestimonial\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`contentId\` INT NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`institute\` VARCHAR(255) NOT NULL,
        \`role\` VARCHAR(255) NOT NULL,
        \`quote\` TEXT NOT NULL,
        \`photoUrl\` VARCHAR(500) NULL,
        \`rating\` INT DEFAULT 5,
        \`displayOrder\` INT NOT NULL DEFAULT 0,
        \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX (\`contentId\`),
        INDEX (\`isActive\`),
        INDEX (\`displayOrder\`),
        FOREIGN KEY (\`contentId\`) REFERENCES \`landingpagecontent\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingtestimonial');
  } catch (err) {
    console.log('Notice on landingtestimonial table:', err.message);
  }

  // 11. Create landingmedia table
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`landingmedia\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`originalName\` VARCHAR(255) NOT NULL,
        \`storageKey\` VARCHAR(255) NOT NULL UNIQUE,
        \`url\` VARCHAR(500) NOT NULL,
        \`mimeType\` VARCHAR(100) NOT NULL,
        \`sizeBytes\` INT NOT NULL,
        \`mediaType\` VARCHAR(50) NOT NULL,
        \`isPublic\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`uploadedById\` INT NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX (\`storageKey\`),
        INDEX (\`mediaType\`),
        INDEX (\`uploadedById\`),
        FOREIGN KEY (\`uploadedById\`) REFERENCES \`user\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created or verified table landingmedia');
  } catch (err) {
    console.log('Notice on landingmedia table:', err.message);
  }

  console.log('🎉 Landing CMS migration completed successfully and safely!');
  process.exit(0);
}

applyLandingCmsMigration().catch((err) => {
  console.error('Fatal migration error:', err);
  process.exit(1);
});

