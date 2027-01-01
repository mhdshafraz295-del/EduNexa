import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireSuperAdmin } from '../middleware/role.middleware.js';
import {
  connectAuthOptional,
  connectAuthRequired,
  requireConnectAdminKey,
} from '../middleware/connectAuth.middleware.js';
import {
  registerStudent,
  applyTeacher,
  loginConnect,
  getConnectMe,
  updateConnectProfile,
  listPendingTeachers,
  updateTeacherStatus,
  listApprovedTeachers,
  getApprovedTeacherById,
  toggleFollowTeacher,
  listPosts,
  createPost,
  deletePost,
  togglePostLike,
  togglePostReaction,
  listTeacherReviews,
  createTeacherReview,
  listMySchedule,
  createMyScheduleSlot,
  deleteMyScheduleSlot,
  listPostComments,
  createPostComment,
  deletePostComment,
  listBookings,
  createBooking,
  uploadBookingReceipt,
  approveBooking,
  rejectBooking,
  updateBooking,
  listMessageThreads,
  getMessagesWithUser,
  sendConnectMessage,
  getSuperAdminConnectStats,
  listSuperAdminConnectTeachers,
  updateSuperAdminTeacherFeatured,
  listSuperAdminConnectStudents,
  submitFeaturedRequest,
  getMyFeaturedRequests,
  listSuperAdminFeaturedRequests,
  reviewSuperAdminFeaturedRequest,
  listStudyCircles,
  createStudyCircle,
  toggleJoinStudyCircle,
  listStudyCircleMessages,
  sendStudyCircleMessage,
  listStudyCirclePolls,
  createStudyCirclePoll,
  voteStudyCirclePoll,
  getConnectPublicStats,
  listConnectNotifications,
  markAllConnectNotificationsRead,
  listConnectBookmarks,
  toggleConnectBookmark,
  listConnectResources,
  createConnectResource,
  deleteConnectResource,
  listMyPosters,
  addMyPoster,
  replaceMyPoster,
  deleteMyPoster,
  toggleConnectThreadAiState,
  getConnectPushVapidKey,
  subscribeConnectPush,
  unsubscribeConnectPush,
} from '../controllers/connect.controller.js';
import {
  listPublicConnectBanners,
  listSuperAdminBanners,
  createSuperAdminBanners,
  updateSuperAdminBanner,
  deleteSuperAdminBanner,
} from '../controllers/connectBanner.controller.js';

const router = Router();

// Public Landing Page Stats (30s in-memory cache, connect_* tables only)
router.get('/public-stats', getConnectPublicStats);
router.get('/banners', listPublicConnectBanners);

// Auth & Profile
router.post('/auth/register-student', registerStudent);
router.post('/auth/apply-teacher', applyTeacher);
router.post('/auth/login', loginConnect);
router.get('/auth/me', connectAuthRequired, getConnectMe);
router.put('/profile', connectAuthRequired, updateConnectProfile);

// Admin Approval Endpoints (Protected by x-connect-admin-key)
router.get('/admin/pending-teachers', requireConnectAdminKey, listPendingTeachers);
router.patch('/admin/teachers/:id/status', requireConnectAdminKey, updateTeacherStatus);

// Public Teachers Directory, Reviews & Follow
router.get('/teachers', connectAuthOptional, listApprovedTeachers);
router.get('/teachers/:id', connectAuthOptional, getApprovedTeacherById);
router.get('/teachers/:id/reviews', connectAuthOptional, listTeacherReviews);
router.post('/teachers/:id/reviews', connectAuthRequired, createTeacherReview);
router.post('/teachers/:id/follow', connectAuthRequired, toggleFollowTeacher);

// Approved Teacher Weekly Schedule
router.get('/my-schedule', connectAuthRequired, listMySchedule);
router.post('/my-schedule', connectAuthRequired, createMyScheduleSlot);
router.delete('/my-schedule/:slotId', connectAuthRequired, deleteMyScheduleSlot);

// Approved Teacher Class Posters (Max 3, 7-day auto-expiry)
router.get('/my-posters', connectAuthRequired, listMyPosters);
router.post('/my-posters', connectAuthRequired, addMyPoster);
router.put('/my-posters/:posterId', connectAuthRequired, replaceMyPoster);
router.delete('/my-posters/:posterId', connectAuthRequired, deleteMyPoster);

// Posts, Likes, Reactions & Comments
router.get('/posts', connectAuthOptional, listPosts);
router.post('/posts', connectAuthRequired, createPost);
router.delete('/posts/:id', connectAuthRequired, deletePost);
router.post('/posts/:id/like', connectAuthRequired, togglePostLike);
router.post('/posts/:id/react', connectAuthRequired, togglePostReaction);
router.get('/posts/:id/comments', connectAuthOptional, listPostComments);
router.post('/posts/:id/comments', connectAuthRequired, createPostComment);
router.delete('/comments/:commentId', connectAuthRequired, deletePostComment);

// Study Circles, Circle Group Chat & Polls
router.get('/circles', connectAuthOptional, listStudyCircles);
router.post('/circles', connectAuthRequired, createStudyCircle);
router.post('/circles/:id/toggle-join', connectAuthRequired, toggleJoinStudyCircle);
router.get('/circles/:id/messages', connectAuthRequired, listStudyCircleMessages);
router.post('/circles/:id/messages', connectAuthRequired, sendStudyCircleMessage);
router.get('/circles/:id/polls', connectAuthRequired, listStudyCirclePolls);
router.post('/circles/:id/polls', connectAuthRequired, createStudyCirclePoll);
router.post('/circles/:id/polls/:pollId/vote', connectAuthRequired, voteStudyCirclePoll);

// Notifications, Bookmarks & Free Past Papers / Notes Vault
router.get('/push/vapid-public-key', getConnectPushVapidKey);
router.post('/push/subscribe', connectAuthRequired, subscribeConnectPush);
router.post('/push/unsubscribe', connectAuthRequired, unsubscribeConnectPush);
router.get('/notifications', connectAuthRequired, listConnectNotifications);
router.put('/notifications/read-all', connectAuthRequired, markAllConnectNotificationsRead);
router.get('/bookmarks', connectAuthRequired, listConnectBookmarks);
router.post('/bookmarks/toggle', connectAuthRequired, toggleConnectBookmark);
router.get('/resources', connectAuthOptional, listConnectResources);
router.post('/resources', connectAuthRequired, createConnectResource);
router.delete('/resources/:id', connectAuthRequired, deleteConnectResource);

// Bookings & Payment Receipt Approval
router.get('/bookings', connectAuthRequired, listBookings);
router.post('/bookings', connectAuthRequired, createBooking);
router.put('/bookings/:id/upload-receipt', connectAuthRequired, uploadBookingReceipt);
router.put('/bookings/:id/approve', connectAuthRequired, approveBooking);
router.put('/bookings/:id/reject', connectAuthRequired, rejectBooking);
router.patch('/bookings/:id', connectAuthRequired, updateBooking);

// Direct Messages
router.get('/messages/threads', connectAuthRequired, listMessageThreads);
router.get('/messages/:userId', connectAuthRequired, getMessagesWithUser);
router.put('/messages/:studentId/ai-state', connectAuthRequired, toggleConnectThreadAiState);
router.post('/messages', connectAuthRequired, sendConnectMessage);

// Teacher Featured Boost Requests (Bank Transfer Slip Flow)
router.post('/featured-requests', connectAuthRequired, submitFeaturedRequest);
router.get('/featured-requests/me', connectAuthRequired, getMyFeaturedRequests);

// Super Admin Governance (Protected by existing SaaS SUPER_ADMIN JWT middleware)
router.get('/super-admin/stats', authenticate, requireSuperAdmin, getSuperAdminConnectStats);
router.get('/super-admin/teachers', authenticate, requireSuperAdmin, listSuperAdminConnectTeachers);
router.patch('/super-admin/teachers/:id/status', authenticate, requireSuperAdmin, updateTeacherStatus);
router.patch('/super-admin/teachers/:id/featured', authenticate, requireSuperAdmin, updateSuperAdminTeacherFeatured);
router.get('/super-admin/students', authenticate, requireSuperAdmin, listSuperAdminConnectStudents);
router.get('/super-admin/featured-requests', authenticate, requireSuperAdmin, listSuperAdminFeaturedRequests);
router.patch('/super-admin/featured-requests/:id/review', authenticate, requireSuperAdmin, reviewSuperAdminFeaturedRequest);

// Super Admin Multi-Image Banners / Announcements (CONNECT | SAAS | BOTH)
router.get('/super-admin/banners', authenticate, requireSuperAdmin, listSuperAdminBanners);
router.post('/super-admin/banners', authenticate, requireSuperAdmin, createSuperAdminBanners);
router.patch('/super-admin/banners/:id', authenticate, requireSuperAdmin, updateSuperAdminBanner);
router.delete('/super-admin/banners/:id', authenticate, requireSuperAdmin, deleteSuperAdminBanner);

export default router;
