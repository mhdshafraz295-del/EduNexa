import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireFeature } from '../middleware/subscription.middleware.js';
import {
  uploadGroupMedia,
  uploadStoryMedia,
  uploadTenantAvatar,
} from '../middleware/communityUpload.middleware.js';
import {
  listGroups,
  createGroup,
  updateGroup,
  updateGroupSettings,
  deleteGroup,
  syncGroupMembers,
  uploadGroupAvatar,
  removeGroupAvatar,
  markGroupRead,
  getGroupMessages,
  postGroupMessage,
  editGroupMessage,
  deleteGroupMessage,
  listGroupMembers,
  pingGroupTyping,
  createGroupPoll,
  voteGroupPoll,
  togglePinGroupMessage,
  toggleMessageReaction,
  listStories,
  createStory,
  viewStory,
  listStoryViews,
  replyToStory,
  deleteStory,
  listPendingApprovals,
  reviewGroupMessage,
  reviewStory,
  getDailyChallenge,
  createDailyChallengeQuestion,
  bulkCreateDailyChallengeQuestions,
  removeDailyChallengeQuestion,
  submitDailyChallengeAttempt,
  uploadMyAvatar,
  streamCommunityMedia,
} from '../controllers/community.controller.js';

// 1. /api/groups
export const groupRouter = Router();
groupRouter.use(authenticate, tenantMiddleware, requireFeature('COMMUNITY'));
groupRouter.get('/', listGroups);
groupRouter.post('/', createGroup);
groupRouter.patch('/:id', updateGroup);
groupRouter.patch('/:id/settings', updateGroupSettings);
groupRouter.delete('/:id', deleteGroup);
groupRouter.post('/:id/sync-members', syncGroupMembers);
groupRouter.post('/:id/read', markGroupRead);
groupRouter.post('/:id/avatar', uploadTenantAvatar.single('avatar'), uploadGroupAvatar);
groupRouter.delete('/:id/avatar', removeGroupAvatar);
groupRouter.get('/:id/members', listGroupMembers);
groupRouter.post('/:id/typing', pingGroupTyping);
groupRouter.post('/:id/polls', createGroupPoll);
groupRouter.post('/:id/polls/:pollId/vote', voteGroupPoll);
groupRouter.get('/:id/messages', getGroupMessages);
groupRouter.post('/:id/messages', uploadGroupMedia.single('media'), postGroupMessage);
groupRouter.patch('/:id/messages/:msgId', editGroupMessage);
groupRouter.delete('/:id/messages/:msgId', deleteGroupMessage);
groupRouter.post('/:id/messages/:msgId/react', toggleMessageReaction);
groupRouter.patch('/:id/pin', togglePinGroupMessage);

// 2. /api/stories
export const storyRouter = Router();
storyRouter.use(authenticate, tenantMiddleware, requireFeature('COMMUNITY'));
storyRouter.get('/', listStories);
storyRouter.post('/', uploadStoryMedia.single('media'), createStory);
storyRouter.post('/:id/view', viewStory);
storyRouter.get('/:id/views', listStoryViews);
storyRouter.post('/:id/reply', replyToStory);
storyRouter.delete('/:id', deleteStory);

// 3. /api/community (Approvals + Tenant-Scoped Protected Media)
export const communityRouter = Router();
communityRouter.use(authenticate, tenantMiddleware);
communityRouter.get('/approvals', listPendingApprovals);
communityRouter.patch('/approvals/messages/:id', reviewGroupMessage);
communityRouter.patch('/approvals/stories/:id', reviewStory);
communityRouter.get('/daily-challenge', requireFeature('DAILY_QUIZ'), getDailyChallenge);
communityRouter.post('/daily-challenge', requireFeature('DAILY_QUIZ'), createDailyChallengeQuestion);
communityRouter.post('/daily-challenge/bulk', requireFeature('DAILY_QUIZ'), bulkCreateDailyChallengeQuestions);
communityRouter.delete('/daily-challenge/:id', requireFeature('DAILY_QUIZ'), removeDailyChallengeQuestion);
communityRouter.post('/daily-challenge/:id/attempt', requireFeature('DAILY_QUIZ'), submitDailyChallengeAttempt);
communityRouter.get('/media/:category/:instituteId/:filename', streamCommunityMedia);

// 4. /api/users (Permanent Circular User DP)
export const userAvatarRouter = Router();
userAvatarRouter.use(authenticate, tenantMiddleware);
userAvatarRouter.post('/me/avatar', uploadTenantAvatar.single('avatar'), uploadMyAvatar);
