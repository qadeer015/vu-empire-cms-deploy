// controllers/pastPaper.controller.js
const PastPaperService = require('../services/pastPaper.service');
const AppError = require('../utils/AppError');

function getDownloadExtension(file, responseMimeType) {
    if (file.fileExtension) {
        const extension = String(file.fileExtension).replace(/^\./, '').toLowerCase();
        if (/^[a-z0-9]{1,20}$/.test(extension)) return extension;
    }

    const mimeType = String(file.mimeType || responseMimeType || '').split(';')[0].trim().toLowerCase();
    const mimeExtensions = {
        'application/pdf': 'pdf',
        'application/msword': 'doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx'
    };

    return mimeExtensions[mimeType] || 'pdf';
}

function getDownloadFilename(file, paperId, responseMimeType) {
    let filename = String(file.originalFilename || `past-paper-${paperId}`).trim();
    const currentExtension = filename.split(/[\\/]/).pop().match(/\.[^.]+$/)?.[0];

    if (!currentExtension) {
        filename += `.${getDownloadExtension(file, responseMimeType)}`;
    }

    return filename.replace(/[\\/\r\n"]/g, '_');
}

class PastPaperController {
    static async getAll(req, res, next) {
        try {
            const { page, limit, courseId, includeAll, grouped, search, year, semester, type } = req.query;
            const result = await PastPaperService.getAll({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
                courseId: courseId || null,
                includeAll: includeAll === 'true',
                grouped: grouped === 'true',
                filters: {
                    search: search || null,
                    year: year ? parseInt(year) : null,
                    semester: semester || null,
                    type: type || null
                }
            });
            res.status(200).json({ success: true, data: result });
        } catch (err) {
            next(err);
        }
    }

    static async getMarketplace(req, res, next) {
        try {
            const { page, limit, grouped, search, year, semester, type } = req.query;
            const result = await PastPaperService.getMarketplace({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
                grouped: grouped === 'true',
                filters: {
                    search: search || null,
                    year: year ? parseInt(year) : null,
                    semester: semester || null,
                    type: type || null
                }
            });
            res.status(200).json({ success: true, data: result });
        } catch (err) {
            next(err);
        }
    }

    static async getOne(req, res, next) {
        try {
            const paper = await PastPaperService.getById(req.params.id);
            res.status(200).json({ success: true, data: { paper } });
        } catch (err) {
            next(err);
        }
    }

    static async download(req, res, next) {
        try {
            const paper = await PastPaperService.getById(req.params.id);

            if (!paper) {
                return next(AppError.notFound('Past paper not found'));
            }

            const file = paper.file;
            if (!file || !file.storageKey) {
                return next(AppError.badRequest('No file available for this past paper'));
            }

            let fileUrl;
            if (file.storageProvider === 'gdrive') {
                fileUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.storageKey)}`;
            } else if (file.storageProvider === 'cloudinary') {
                const cloudinary = require('../config/cloudinary');
                fileUrl = cloudinary.url(file.storageKey, {
                    secure: true,
                    format: file.fileExtension || undefined
                });
            } else if (/^https?:\/\//i.test(file.storageKey)) {
                fileUrl = file.storageKey;
            } else {
                return next(AppError.badRequest(`Downloads for ${file.storageProvider} files are not configured`));
            }

            // Proxy the file through the server to ensure download headers are respected
            try {
                const response = await fetch(fileUrl);
                
                if (!response.ok) {
                    throw new Error('Failed to fetch file from storage');
                }

                const responseMimeType = response.headers.get('content-type') || null;
                if (responseMimeType && responseMimeType.toLowerCase().startsWith('text/html')) {
                    throw new Error('Storage returned an HTML page instead of the file');
                }

                const buffer = Buffer.from(await response.arrayBuffer());

                const filename = getDownloadFilename(file, paper.id, responseMimeType);
                res.setHeader('Content-Type', file.mimeType || responseMimeType || 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                res.setHeader('Content-Length', buffer.length);
                
                res.send(buffer);
            } catch (fetchErr) {
                console.error('Download proxy error:', fetchErr);
                res.redirect(fileUrl);
            }
        } catch (err) {
            next(err);
        }
    }

    static async create(req, res, next) {
        try {
            const allowedStatus = ['pending', 'draft', 'publish'];
            const incomingStatus = (req.body.status || 'pending').toLowerCase();

            if (!allowedStatus.includes(incomingStatus)) {
                return next(AppError.badRequest('Invalid status. Only pending, draft, and publish are allowed.'));
            }

            const data = {
                ...req.body,
                fileId: req.body.fileId || null,
                status: incomingStatus,
                authorId: req.user.id
            };

            const paper = await PastPaperService.create(data);

            res.status(201).json({ success: true, data: { paper } });
        } catch (err) {
            next(err);
        }
    }

    static async update(req, res, next) {
        try {
            const existing = await PastPaperService.getById(req.params.id);

            if (!existing) {
                return next(AppError.notFound('Past paper not found'));
            }

            const allowedStatus = ['pending', 'draft', 'publish'];
            if (req.body.status && !allowedStatus.includes(req.body.status.toLowerCase())) {
                return next(AppError.badRequest('Invalid status. Only pending, draft, and publish are allowed.'));
            }

            const paper = await PastPaperService.update(req.params.id, req.body);
            res.status(200).json({ success: true, data: { paper } });
        } catch (err) {
            next(err);
        }
    }

    static async delete(req, res, next) {
        try {
            const existing = await PastPaperService.getById(req.params.id);

            if (!existing) {
                return next(AppError.notFound('Past paper not found'));
            }

            await PastPaperService.delete(req.params.id);
            res.status(200).json({ success: true, message: 'Past paper deleted' });
        } catch (err) {
            next(err);
        }
    }

    static async publish(req, res, next) {
        try {
            const existing = await PastPaperService.getById(req.params.id);

            if (!existing) {
                return next(AppError.notFound('Past paper not found'));
            }

            const paper = await PastPaperService.publish(req.params.id);
            res.status(200).json({ success: true, data: { paper } });
        } catch (err) {
            next(err);
        }
    }

    static async reject(req, res, next) {
        try {
            const existing = await PastPaperService.getById(req.params.id);

            if (!existing) {
                return next(AppError.notFound('Past paper not found'));
            }

            const paper = await PastPaperService.reject(req.params.id);
            res.status(200).json({ success: true, data: { paper } });
        } catch (err) {
            next(err);
        }
    }

    static async search(req, res, next) {
        try {
            const results = await PastPaperService.search(req.query.q, req.query.limit);
            res.status(200).json({ success: true, data: { results } });
        } catch (err) {
            next(err);
        }
    }

    /**
     * Upload a past paper PDF and create a DB record.
     */
    static async upload(req, res, next) {
        try {
            if (!req.file) {
                return next(AppError.badRequest('No PDF file uploaded'));
            }

            const { courseId, year, type, semester, status } = req.body;

            // Validate status
            const allowedStatus = ['pending', 'draft', 'publish'];
            const incomingStatus = (status || 'pending').toLowerCase();

            if (!allowedStatus.includes(incomingStatus)) {
                return next(AppError.badRequest('Invalid status. Only pending, draft, and publish are allowed.'));
            }

            const { fileId } = await require('../services/fileUploadService')
                .uploadFileAndSave(req.file, req.user.id, 'cloudinary');

            // Create DB record
            const paper = await PastPaperService.create({
                courseId,
                year: parseInt(year),
                type: type || null,
                semester: semester || null,
                fileId,
                status: incomingStatus,
                authorId: req.user.id
            });

            res.status(201).json({
                success: true,
                data: { paper }
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = PastPaperController;