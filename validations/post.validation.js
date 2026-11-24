const Joi = require('joi');

const contentTypes = ['post', 'poll', 'event', 'document'];

module.exports = {
    create: {
        body: Joi.object({
            title: Joi.string().trim().max(255).required(),
            content: Joi.string().required(),
            thumbnail: Joi.any().allow(null).optional(),
            contentType: Joi.string().valid(...contentTypes).default('post')
        })
    },
    update: {
        body: Joi.object({
            title: Joi.string().trim().max(255).optional(),
            content: Joi.string().optional(),
            thumbnail: Joi.any().allow(null).optional()
        }).min(1)
    },
    review: {
        body: Joi.object({
            status: Joi.string().valid('publish', 'reject').required(),
            rejectReason: Joi.string().max(1000).allow('').optional()
        })
    }
};
