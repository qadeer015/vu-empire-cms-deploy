const express = require('express');
const router = express.Router();
const TickerMessageController = require('../../controllers/tickerMessage.controller');
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const tickerMessageValidation = require('../../validations/tickerMessage.validation');

router.get('/', TickerMessageController.getActive);

router.get('/manage',
    authenticate,
    authorize('admin'),
    TickerMessageController.getAll
);

router.post('/',
    authenticate,
    authorize('admin'),
    validate(tickerMessageValidation.create),
    TickerMessageController.create
);

router.patch('/:id',
    authenticate,
    authorize('admin'),
    validate(tickerMessageValidation.update),
    TickerMessageController.update
);

router.delete('/:id',
    authenticate,
    authorize('admin'),
    validate(tickerMessageValidation.delete),
    TickerMessageController.delete
);

module.exports = router;
