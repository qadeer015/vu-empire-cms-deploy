//routes/upload.route.js
const express = require('express');
const router = express.Router();
const uploadController = require('../../controllers/upload.controller');
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
router.use(authenticate, authorize('admin'));

router.post('/thumbnail', uploadController.uploadThumbnail);
router.post('/image', uploadController.uploadContentImage);
router.post('/avatar', uploadController.uploadAvatar);
router.post('/payment-proof', uploadController.uploadPaymentProof);
router.post('/document', uploadController.uploadDocument);

module.exports = router;
