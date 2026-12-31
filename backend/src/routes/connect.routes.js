import { Router } from 'express';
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
  toggleFollowTeacher,
  listPosts,
  createPost,
  deletePost,
  togglePostLike,
  listBookings,
  createBooking,
  updateBooking,
  listMessageThreads,
  getMessagesWithUser,
  sendConnectMessage,
} from '../controllers/connect.controller.js';

const router = Router();

// Auth & Profile
router.post('/auth/register-student', registerStudent);
router.post('/auth/apply-teacher', applyTeacher);
router.post('/auth/login', loginConnect);
router.get('/auth/me', connectAuthRequired, getConnectMe);
router.put('/profile', connectAuthRequired, updateConnectProfile);

// Admin Approval Endpoints (Protected by x-connect-admin-key)
router.get('/admin/pending-teachers', requireConnectAdminKey, listPendingTeachers);
router.patch('/admin/teachers/:id/status', requireConnectAdminKey, updateTeacherStatus);

// Public Teachers Directory & Follow
router.get('/teachers', connectAuthOptional, listApprovedTeachers);
router.post('/teachers/:id/follow', connectAuthRequired, toggleFollowTeacher);

// Posts & Likes
router.get('/posts', connectAuthOptional, listPosts);
router.post('/posts', connectAuthRequired, createPost);
router.delete('/posts/:id', connectAuthRequired, deletePost);
router.post('/posts/:id/like', connectAuthRequired, togglePostLike);

// Bookings
router.get('/bookings', connectAuthRequired, listBookings);
router.post('/bookings', connectAuthRequired, createBooking);
router.patch('/bookings/:id', connectAuthRequired, updateBooking);

// Direct Messages
router.get('/messages/threads', connectAuthRequired, listMessageThreads);
router.get('/messages/:userId', connectAuthRequired, getMessagesWithUser);
router.post('/messages', connectAuthRequired, sendConnectMessage);

export default router;
