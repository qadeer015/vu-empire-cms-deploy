// app.routes.js
const express = require('express');
const router = express.Router();
const AppController = require('../../controllers/app.controller');
const AnalyticsController = require('../../controllers/analytics.controller');
const ExtInstallationController = require('../../controllers/extInstallationController');
const ReleaseController = require('../../controllers/release.controller');
const TickerMessageController = require('../../controllers/tickerMessage.controller');
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
const multer = require('multer');

// Multer memory storage for JSON file uploads
const jsonUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/json' || file.originalname.endsWith('.json')) {
            cb(null, true);
        } else {
            cb(new Error('Only JSON files are allowed'), false);
        }
    }
});

// ── Authentication-protected admin CMS routes ──────────────────────
// All routes require an authenticated admin user.

// Dashboard
router.get('/', authenticate, authorize('admin'), AppController.dashboard);

// ── Users CRUD ───────────────────────────────────────────────────
router.get('/users', authenticate, authorize('admin'), AppController.adminUsers);
router.post('/users/:id/status', authenticate, authorize('admin'), AppController.adminUserUpdateStatus);
router.post('/users/:id/role', authenticate, authorize('admin'), AppController.adminUserUpdateRole);
router.get('/users/:studentId', authenticate, authorize('admin'), AppController.adminUserShow);


// ── Courses CRUD ───────────────────────────────────────────────────
router.get('/courses', authenticate, authorize('admin'), AppController.adminCourses);
router.get('/courses/new', authenticate, authorize('admin'), AppController.adminCourseNew);
router.post('/courses', authenticate, authorize('admin'), AppController.adminCourseCreate);
router.get('/courses/:id', authenticate, authorize('admin'), AppController.adminCourseShow);
router.get('/courses/:id/edit', authenticate, authorize('admin'), AppController.adminCourseEdit);
router.post('/courses/:id', authenticate, authorize('admin'), AppController.adminCourseUpdate);
router.post('/courses/:id/delete', authenticate, authorize('admin'), AppController.adminCourseDelete);

// ── Quizzes CRUD ───────────────────────────────────────────────────
router.get('/quizzes', authenticate, authorize('admin'), AppController.adminQuizzes);
router.get('/quizzes/new', authenticate, authorize('admin'), AppController.adminQuizNew);
router.post('/quizzes', authenticate, authorize('admin'), AppController.adminQuizCreate);
router.get('/quizzes/:id/download', authenticate, authorize('admin'), AppController.adminQuizDownloadPdf);
router.get('/quizzes/:id', authenticate, authorize('admin'), AppController.adminQuizShow);
router.get('/quizzes/:id/edit', authenticate, authorize('admin'), AppController.adminQuizEdit);
router.post('/quizzes/:id', authenticate, authorize('admin'), AppController.adminQuizUpdate);
router.post('/quizzes/:id/delete', authenticate, authorize('admin'), AppController.adminQuizDelete);

// ── Quiz Questions CRUD ────────────────────────────────────────────
router.get('/quizzes/:quizId/questions', authenticate, authorize('admin'), AppController.adminQuizQuestions);
router.get('/quizzes/:quizId/questions/new', authenticate, authorize('admin'), AppController.adminQuestionNew);
router.post('/quizzes/:quizId/questions', authenticate, authorize('admin'), AppController.adminQuestionCreate);
router.post('/quizzes/:quizId/questions/bulk', authenticate, authorize('admin'), jsonUpload.single('questionsFile'), AppController.adminQuestionBulkCreate);
router.post('/quizzes/:quizId/questions/api', authenticate, authorize('admin'), AppController.adminQuestionCreateApi);
router.post('/quizzes/:quizId/questions/preview', authenticate, authorize('admin'), jsonUpload.single('questionsFile'), AppController.adminQuestionBulkPreview);
router.post('/quizzes/:quizId/questions/import/preview', authenticate, authorize('admin'), AppController.adminQuestionImportPreview);
router.post('/quizzes/:quizId/questions/import', authenticate, authorize('admin'), AppController.adminQuestionImportCreate);
router.get('/questions/:questionId/edit', authenticate, authorize('admin'), AppController.adminQuestionEdit);
router.post('/questions/:questionId', authenticate, authorize('admin'), AppController.adminQuestionUpdate);
router.post('/questions/:questionId/delete', authenticate, authorize('admin'), AppController.adminQuestionDelete);

// ── Assignments CRUD ───────────────────────────────────────────────
router.get('/assignments', authenticate, authorize('admin'), AppController.adminAssignments);
router.get('/assignments/new', authenticate, authorize('admin'), AppController.adminAssignmentNew);
router.post('/assignments', authenticate, authorize('admin'), AppController.adminAssignmentCreate);
router.get('/assignments/:id', authenticate, authorize('admin'), AppController.adminAssignmentShow);
router.get('/assignments/:id/edit', authenticate, authorize('admin'), AppController.adminAssignmentEdit);
router.post('/assignments/:id', authenticate, authorize('admin'), AppController.adminAssignmentUpdate);
router.post('/assignments/:id/delete', authenticate, authorize('admin'), AppController.adminAssignmentDelete);

// ── GDB Solutions CRUD ─────────────────────────────────────────────
router.get('/gdb-solutions', authenticate, authorize('admin'), AppController.adminGdbSolutions);
router.get('/gdb-solutions/new', authenticate, authorize('admin'), AppController.adminGdbSolutionNew);
router.post('/gdb-solutions', authenticate, authorize('admin'), AppController.adminGdbSolutionCreate);
router.get('/gdb-solutions/:id', authenticate, authorize('admin'), AppController.adminGdbSolutionShow);
router.get('/gdb-solutions/:id/edit', authenticate, authorize('admin'), AppController.adminGdbSolutionEdit);
router.post('/gdb-solutions/:id', authenticate, authorize('admin'), AppController.adminGdbSolutionUpdate);
router.post('/gdb-solutions/:id/delete', authenticate, authorize('admin'), AppController.adminGdbSolutionDelete);

// ── Past Papers CRUD ───────────────────────────────────────────────
router.get('/pastpapers', authenticate, authorize('admin'), AppController.adminPastPapers);
router.get('/pastpapers/new', authenticate, authorize('admin'), AppController.adminPastPaperNew);
router.post('/pastpapers/import', authenticate, authorize('admin'), jsonUpload.single('pastPapersFile'), AppController.adminPastPaperImport);
router.post('/pastpapers', authenticate, authorize('admin'), AppController.adminPastPaperCreate);
router.get('/pastpapers/:id', authenticate, authorize('admin'), AppController.adminPastPaperShow);
router.get('/pastpapers/:id/edit', authenticate, authorize('admin'), AppController.adminPastPaperEdit);
router.post('/pastpapers/:id', authenticate, authorize('admin'), AppController.adminPastPaperUpdate);
router.post('/pastpapers/:id/delete', authenticate, authorize('admin'), AppController.adminPastPaperDelete);

// ── Posts (user-submitted content moderation & analytics) ──────────
router.get('/posts', authenticate, authorize('admin'), AppController.adminPosts);
router.get('/posts/new', authenticate, authorize('admin'), AppController.adminPostNew);
router.get('/posts/:id', authenticate, authorize('admin'), AppController.adminPostShow);
router.get('/posts/:id/edit', authenticate, authorize('admin'), AppController.adminPostEdit);
router.post('/posts/:id/review', authenticate, authorize('admin'), AppController.adminPostReview);
router.post('/posts/:id/delete', authenticate, authorize('admin'), AppController.adminPostDelete);

// ── Feedback (Firestore: featureRequests + newsletterSubscribers) ──
router.get('/feedback', authenticate, authorize('admin'), AppController.adminFeedback);

// ── Extension Installations (list + analytics) ─────────────────────
router.get('/ext-installations', authenticate, authorize('admin'), ExtInstallationController.page);

// ── Analytics (Google Analytics 4 dashboard) ───────────────────────
router.get('/analytics', authenticate, authorize('admin'), AnalyticsController.analyticsPage);

// ── Release changelog CRUD ────────────────────────────────────────
router.get('/releases', authenticate, authorize('admin'), ReleaseController.adminList);
router.get('/releases/new', authenticate, authorize('admin'), ReleaseController.adminNew);
router.post('/releases', authenticate, authorize('admin'), ReleaseController.adminCreate);
router.get('/releases/:id/edit', authenticate, authorize('admin'), ReleaseController.adminEdit);
router.post('/releases/:id', authenticate, authorize('admin'), ReleaseController.adminUpdate);
router.post('/releases/:id/delete', authenticate, authorize('admin'), ReleaseController.adminDelete);

// ── Ticker Messages CRUD ────────────────────────────────────────────
router.get('/ticker-messages', authenticate, authorize('admin'), TickerMessageController.adminList);
router.get('/ticker-messages/new', authenticate, authorize('admin'), TickerMessageController.adminNew);
router.post('/ticker-messages', authenticate, authorize('admin'), TickerMessageController.adminCreate);
router.post('/ticker-messages/reorder', authenticate, authorize('admin'), TickerMessageController.adminReorder);
router.get('/ticker-messages/:id/edit', authenticate, authorize('admin'), TickerMessageController.adminEdit);
router.post('/ticker-messages/:id', authenticate, authorize('admin'), TickerMessageController.adminUpdate);
router.post('/ticker-messages/:id/delete', authenticate, authorize('admin'), TickerMessageController.adminDelete);

module.exports = router;