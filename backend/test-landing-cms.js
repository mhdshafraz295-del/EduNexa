import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from './src/config/prisma.js';
import * as landingCmsService from './src/services/landingCms.service.js';
import { validateLandingMediaMagicBytes } from './src/middleware/upload.middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runLandingCmsTests() {
  console.log('🧪 Starting EduNexa Landing CMS Verification Suite...\n');

  // =========================================================================
  // 1. SUPER ADMIN AUTHENTICATION
  // =========================================================================
  const superAdmin = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
  });
  assert(superAdmin, 'Super Admin user must exist in database.');
  console.log(`✅ Found Super Admin: ${superAdmin.email}`);

  // =========================================================================
  // 2. PUBLIC CONTENT RETRIEVAL & PRICING PLANS REUSE
  // =========================================================================
  console.log('\n▶ [Test Group 1] Public Landing Content & Pricing Reuse...');
  const publicContent = await landingCmsService.getPublishedLandingContent();
  assert(publicContent, 'Public content should be returned.');
  assert(publicContent.version >= 1, 'Version should be >= 1.');
  assert(Array.isArray(publicContent.sectionsConfig), 'sectionsConfig must be an array.');
  assert(Array.isArray(publicContent.heroSlides), 'heroSlides must be an array.');
  assert(publicContent.heroSlides.length > 0, 'Should have initial active hero slides.');
  assert(Array.isArray(publicContent.features), 'features must be an array.');
  assert(Array.isArray(publicContent.roles), 'roles must be an array.');
  assert(Array.isArray(publicContent.steps), 'steps must be an array.');
  assert(Array.isArray(publicContent.pricing), 'pricing must be an array.');
  assert(Array.isArray(publicContent.faqs), 'faqs must be an array.');
  assert(publicContent.seo && publicContent.seo.title, 'SEO title must be present.');
  assert(publicContent.cta && publicContent.cta.headline, 'CTA headline must be present.');
  assert(publicContent.footer && publicContent.footer.email, 'Footer email must be present.');
  console.log(`✅ Public Landing Content verified (Hero: ${publicContent.heroSlides.length}, Features: ${publicContent.features.length}, Pricing: ${publicContent.pricing.length})`);

  const dbPlansCount = await prisma.subscriptionPlan.count({
    where: { isActive: true, showOnLandingPage: true },
  });
  assert.strictEqual(publicContent.pricing.length, dbPlansCount, 'Pricing plans count must match active visible subscription plans in DB.');
  console.log(`✅ Pricing section strictly reused existing SubscriptionPlan records (${dbPlansCount} active plans).`);

  // =========================================================================
  // 3. EXISTING PRODUCTION PLANS PRESERVATION
  // =========================================================================
  console.log('\n▶ [Test Group 2] Existing Production Plan Visibility Preservation...');
  const existingExpected = ['Starter Tier', 'Standard Institute', 'Premium Enterprise'];
  for (const name of existingExpected) {
    const plan = await prisma.subscriptionPlan.findFirst({ where: { name } });
    assert(plan, `Existing production plan "${name}" must exist.`);
    assert.strictEqual(plan.isActive, true, `Plan "${name}" must be active.`);
    assert.strictEqual(plan.showOnLandingPage, true, `Plan "${name}" must retain showOnLandingPage = true!`);
    console.log(`  ✓ Verified plan "${name}": isActive=true, showOnLandingPage=true`);
  }
  console.log('✅ All existing production plans preserved with showOnLandingPage = true.');

  // =========================================================================
  // 4. SUBSCRIPTION PLAN CREATE & UPDATE VALIDATION
  // =========================================================================
  console.log('\n▶ [Test Group 3] Subscription Plan Create & Update Visibility Rules...');
  
  // A. Create new plan WITHOUT specifying showOnLandingPage -> must default to false!
  const testPlanName = `Auto Test Hidden Plan ${Date.now()}`;
  const newCreatedPlan = await prisma.subscriptionPlan.create({
    data: {
      name: testPlanName,
      description: 'Automated test plan for visibility default',
      price: 4999.00,
      currency: 'LKR',
      duration: 1,
      durationType: 'MONTHS',
      isActive: true,
      // showOnLandingPage omitted to test database column default
    },
  });
  assert.strictEqual(
    newCreatedPlan.showOnLandingPage,
    false,
    'NEW subscription plan created without showOnLandingPage MUST default to false!'
  );
  console.log(`  ✓ Database column default verified: newly created plan defaults to showOnLandingPage = false`);

  // B. Verify newly created hidden plan does NOT appear on public landing page!
  const publicAfterNewPlan = await landingCmsService.getPublishedLandingContent();
  const foundInPublic = publicAfterNewPlan.pricing.some((p) => p.id === newCreatedPlan.id);
  assert.strictEqual(foundInPublic, false, 'Hidden plan must NOT appear in public landing page pricing!');
  console.log(`  ✓ Public landing filter verified: hidden plan excluded from public landing page.`);

  // C. Update only price on a visible plan without showOnLandingPage in payload -> remains true!
  const standardPlan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Standard Institute' } });
  assert(standardPlan, 'Standard Institute plan must exist.');
  const origVisibility = standardPlan.showOnLandingPage;
  assert.strictEqual(origVisibility, true);

  // Simulate update with only price (simulating updatePlan where showOnLandingPage is omitted)
  const updatedPricePlan = await prisma.subscriptionPlan.update({
    where: { id: standardPlan.id },
    data: { price: standardPlan.price }, // price updated, showOnLandingPage untouched
  });
  assert.strictEqual(
    updatedPricePlan.showOnLandingPage,
    true,
    'Editing only price on visible plan MUST NOT toggle showOnLandingPage to false!'
  );
  console.log(`  ✓ Update validation verified: editing price on visible plan preserves showOnLandingPage = true`);

  // D. Update only description on hidden plan without showOnLandingPage in payload -> remains false!
  const updatedHiddenPlan = await prisma.subscriptionPlan.update({
    where: { id: newCreatedPlan.id },
    data: { description: 'Updated test description' },
  });
  assert.strictEqual(
    updatedHiddenPlan.showOnLandingPage,
    false,
    'Editing only description on hidden plan MUST NOT toggle showOnLandingPage to true!'
  );
  console.log(`  ✓ Update validation verified: editing description on hidden plan preserves showOnLandingPage = false`);

  // E. Explicitly toggle visibility to true -> now appears publicly!
  await prisma.subscriptionPlan.update({
    where: { id: newCreatedPlan.id },
    data: { showOnLandingPage: true },
  });
  const publicAfterToggle = await landingCmsService.getPublishedLandingContent();
  const foundAfterToggle = publicAfterToggle.pricing.some((p) => p.id === newCreatedPlan.id);
  assert.strictEqual(foundAfterToggle, true, 'Plan must now appear publicly once showOnLandingPage = true!');
  console.log(`  ✓ Public landing pricing reflects plan once showOnLandingPage is toggled to true.`);

  // Clean up test plan
  await prisma.subscriptionPlan.delete({ where: { id: newCreatedPlan.id } });
  console.log(`  ✓ Cleaned up test subscription plan.`);

  // =========================================================================
  // 5. SVG SECURITY & MAGIC-BYTE VALIDATION
  // =========================================================================
  console.log('\n▶ [Test Group 4] SVG Security & Magic-Byte Hardening...');
  const tempDir = path.join(__dirname, 'temp_test_media');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  try {
    // 1. Direct SVG file
    const svgPath = path.join(tempDir, 'sample.svg');
    fs.writeFileSync(svgPath, '<svg xmlns="http://www.w3.org/2000/svg"><circle r="50"/></svg>');
    assert.strictEqual(validateLandingMediaMagicBytes(svgPath), false, 'Direct SVG file must be rejected by magic bytes inspection.');
    console.log('  ✓ SVG file correctly rejected.');

    // 2. Disguised SVG file (named .png, content is SVG)
    const spoofedPng = path.join(tempDir, 'malicious.png');
    fs.writeFileSync(spoofedPng, '<svg onload="alert(1)"><circle r="10"/></svg>');
    assert.strictEqual(validateLandingMediaMagicBytes(spoofedPng), false, 'SVG content renamed as .png must be rejected.');
    console.log('  ✓ Disguised SVG in .png correctly rejected.');

    // 3. Disguised XML file (named .jpg, content is XML)
    const spoofedJpg = path.join(tempDir, 'malicious.jpg');
    fs.writeFileSync(spoofedJpg, '<?xml version="1.0"?><data>test</data>');
    assert.strictEqual(validateLandingMediaMagicBytes(spoofedJpg), false, 'XML content renamed as .jpg must be rejected.');
    console.log('  ✓ Disguised XML in .jpg correctly rejected.');

    // 4. Valid PNG
    const validPng = path.join(tempDir, 'valid.png');
    // PNG magic bytes: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
    fs.writeFileSync(validPng, Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]));
    assert.strictEqual(validateLandingMediaMagicBytes(validPng), true, 'Authentic PNG must be accepted.');
    console.log('  ✓ Authentic PNG correctly accepted.');

    // 5. Valid JPEG
    const validJpg = path.join(tempDir, 'valid.jpg');
    // JPEG magic bytes: 0xFF 0xD8 0xFF 0xE0 ...
    fs.writeFileSync(validJpg, Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]));
    assert.strictEqual(validateLandingMediaMagicBytes(validJpg), true, 'Authentic JPEG must be accepted.');
    console.log('  ✓ Authentic JPEG correctly accepted.');

    // 6. Valid WebP
    const validWebp = path.join(tempDir, 'valid.webp');
    // RIFF....WEBP
    const webpBuf = Buffer.alloc(16);
    webpBuf.write('RIFF', 0);
    webpBuf.write('WEBP', 8);
    fs.writeFileSync(validWebp, webpBuf);
    assert.strictEqual(validateLandingMediaMagicBytes(validWebp), true, 'Authentic WebP must be accepted.');
    console.log('  ✓ Authentic WebP correctly accepted.');

    // 7. Valid MP4
    const validMp4 = path.join(tempDir, 'valid.mp4');
    // 00 00 00 20 ftyp mp42
    const mp4Buf = Buffer.alloc(16);
    mp4Buf.write('ftyp', 4);
    fs.writeFileSync(validMp4, mp4Buf);
    assert.strictEqual(validateLandingMediaMagicBytes(validMp4), true, 'Authentic MP4 must be accepted.');
    console.log('  ✓ Authentic MP4 correctly accepted.');

    // 8. Valid WebM
    const validWebm = path.join(tempDir, 'valid.webm');
    // 1A 45 DF A3
    fs.writeFileSync(validWebm, Buffer.from([0x1A, 0x45, 0xDF, 0xA3, 0x01, 0x02, 0x03, 0x04]));
    assert.strictEqual(validateLandingMediaMagicBytes(validWebm), true, 'Authentic WebM must be accepted.');
    console.log('  ✓ Authentic WebM correctly accepted.');
  } finally {
    // Clean up temp dir
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (e) { /* ignore */ }
  }
  console.log('✅ All binary magic-byte inspection tests passed cleanly.');

  // =========================================================================
  // 6. SAFE MEDIA DELETE PROTECTION (409 CONFLICT)
  // =========================================================================
  console.log('\n▶ [Test Group 5] Safe Media Delete Protection (409 Conflict)...');

  // Case A: Create an unused media item and delete it -> must succeed!
  const uniqueKeyA = `test-media-unused-${Date.now()}.png`;
  const mediaA = await prisma.landingMedia.create({
    data: {
      originalName: 'unused_asset.png',
      storageKey: `landing-cms/media/${uniqueKeyA}`,
      url: `/api/landing-cms/media/${uniqueKeyA}`,
      mimeType: 'image/png',
      sizeBytes: 1024,
      mediaType: 'IMAGE',
      isPublic: true,
      uploadedById: superAdmin.id,
    },
  });

  const deleteResultA = await landingCmsService.deleteLandingMediaAsset(mediaA.id, superAdmin);
  assert.strictEqual(deleteResultA.success, true, 'Unused media must delete successfully.');
  console.log('  ✓ Case A: Unused media asset successfully deleted.');

  // Case B: Create media asset and assign it to a Hero Slide in Draft -> delete must be BLOCKED with 409!
  const uniqueKeyB = `test-media-hero-${Date.now()}.png`;
  const mediaB = await prisma.landingMedia.create({
    data: {
      originalName: 'hero_banner.png',
      storageKey: `landing-cms/media/${uniqueKeyB}`,
      url: `/api/landing-cms/media/${uniqueKeyB}`,
      mimeType: 'image/png',
      sizeBytes: 2048,
      mediaType: 'IMAGE',
      isPublic: true,
      uploadedById: superAdmin.id,
    },
  });

  // Get current draft
  const draftContent = await prisma.landingPageContent.findFirst({
    where: { status: 'DRAFT' },
  });
  assert(draftContent, 'Draft content record must exist.');

  // Create a hero slide referencing mediaB in draft
  const heroSlideRef = await prisma.landingHeroSlide.create({
    data: {
      contentId: draftContent.id,
      headline: 'Safety Patch Verification Slide',
      mediaUrl: mediaB.url,
      displayOrder: 99,
      isActive: true,
    },
  });

  // Attempt to delete mediaB -> must fail with status 409 and list the reference!
  let errorCaught = false;
  try {
    await landingCmsService.deleteLandingMediaAsset(mediaB.id, superAdmin);
  } catch (err) {
    errorCaught = true;
    assert.strictEqual(err.status, 409, 'Error status must be 409 Conflict.');
    assert.strictEqual(err.inUse, true, 'Error must indicate inUse: true.');
    assert(Array.isArray(err.references), 'Error must provide references array.');
    assert(err.references.length >= 1, 'References array must contain at least 1 item.');
    assert(
      err.references.some((r) => r.includes('Safety Patch Verification Slide')),
      'References must mention the Hero Slide headline.'
    );
    console.log(`  ✓ Case B: Media deletion blocked with 409 Conflict: "${err.references[0]}"`);
  }
  assert.strictEqual(errorCaught, true, 'deleteLandingMediaAsset must throw 409 Conflict when media is in use.');

  // Case C: Also reference mediaB in SEO OG Image -> delete must report BOTH references!
  await prisma.landingPageContent.update({
    where: { id: draftContent.id },
    data: { ogImage: mediaB.url },
  });

  let multiRefErrorCaught = false;
  try {
    await landingCmsService.deleteLandingMediaAsset(mediaB.id, superAdmin);
  } catch (err) {
    multiRefErrorCaught = true;
    assert.strictEqual(err.status, 409);
    assert.strictEqual(err.references.length, 2, 'Must detect both Hero Slide and SEO references.');
    console.log(`  ✓ Case C: Multi-reference conflict detected (${err.references.length} usages):`);
    for (const r of err.references) {
      console.log(`    • ${r}`);
    }
  }
  assert.strictEqual(multiRefErrorCaught, true);

  // Case D: Remove only Hero Slide reference -> SEO reference must still block deletion!
  await prisma.landingHeroSlide.delete({ where: { id: heroSlideRef.id } });

  let seoOnlyConflictCaught = false;
  try {
    await landingCmsService.deleteLandingMediaAsset(mediaB.id, superAdmin);
  } catch (err) {
    seoOnlyConflictCaught = true;
    assert.strictEqual(err.status, 409);
    assert.strictEqual(err.references.length, 1);
    assert(err.references[0].includes('SEO'), 'Reference must be the SEO OG Image.');
    console.log(`  ✓ Case D: Partial reference removal still blocked by remaining reference: "${err.references[0]}"`);
  }
  assert.strictEqual(seoOnlyConflictCaught, true);

  // Case E: Remove SEO reference -> media has ZERO references -> deletion now succeeds!
  await prisma.landingPageContent.update({
    where: { id: draftContent.id },
    data: { ogImage: null },
  });

  const finalDeleteResult = await landingCmsService.deleteLandingMediaAsset(mediaB.id, superAdmin);
  assert.strictEqual(finalDeleteResult.success, true, 'Media should delete cleanly once all references are unassigned.');
  console.log('  ✓ Case E: Media deleted cleanly after unassigning all references.');

  // Verify deletion from database
  const deletedCheck = await prisma.landingMedia.findUnique({ where: { id: mediaB.id } });
  assert.strictEqual(deletedCheck, null, 'Media record must no longer exist in database.');
  console.log('  ✓ Verified media record removed from database.');

  // =========================================================================
  // 7. DRAFT SAVE & PUBLISH REGRESSION
  // =========================================================================
  console.log('\n▶ [Test Group 6] CMS Draft Save & Publish Workflow Regression...');
  const updatedHeadline = `EduNexa Production Ready ${Date.now()}`;
  const saveResult = await landingCmsService.saveDraftLandingContent({
    brandTagline: 'Next-Gen Education OS',
    ctaHeadline: 'Ready to modernize your institute?',
    heroSlides: [
      {
        headline: updatedHeadline,
        highlightText: 'Modern LMS',
        subtitle: 'Production safe verification',
        badge: 'Verified',
        cta1Text: 'Get Started',
        cta1Url: '/register',
        cta2Text: 'Login',
        cta2Url: '/login',
        mediaType: 'image',
        mediaUrl: '',
        displayOrder: 0,
        isActive: true,
      },
    ],
    features: [
      {
        title: 'Unified School Management',
        description: 'Multi-branch attendance, exams, fees and LMS',
        iconKey: 'Layers',
        category: 'Core',
        displayOrder: 0,
        isActive: true,
      },
    ],
    sectionsConfig: landingCmsService.getDefaultSectionsConfig(),
  }, superAdmin);
  assert(saveResult.success, 'Save draft must succeed.');

  const publishResult = await landingCmsService.publishLandingContent(superAdmin);
  assert(publishResult.success, 'Publish must succeed.');
  console.log(`✅ Save draft & publish passed regression (Version: ${publishResult.version}).`);

  // Verify audit log
  const auditEntries = await prisma.platformCmsAuditLog.findMany({
    where: { action: { in: ['LANDING_MEDIA_DELETED', 'LANDING_CMS_PUBLISHED'] } },
    take: 2,
    orderBy: { createdAt: 'desc' },
  });
  assert(auditEntries.length >= 2, 'Audit log entries must be present.');
  console.log('✅ Audit log recording confirmed.');

  console.log('\n════════════════════════════════════════════════════════════════');
  console.log('  🎉 ALL PRODUCTION SAFETY PATCH TESTS PASSED WITH ZERO ERRORS!');
  console.log('════════════════════════════════════════════════════════════════\n');
}

runLandingCmsTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });
