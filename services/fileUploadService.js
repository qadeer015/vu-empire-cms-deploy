const path = require('node:path');
const cloudinary = require('../config/cloudinary');
const db = require('../config/db');

/**
 * Upload file to Cloudinary and save metadata to files table
 * @param {Object} file - Multer file object
 * @param {String} authorId - User ID who uploaded the file
 * @param {String} storageProvider - Storage provider (default: gdrive)
 * @returns {Object} - File info with ID and URL
 */
const uploadFileAndSave = async (file, authorId, storageProvider = 'gdrive') => {
    try {
        // Upload to Cloudinary
        const uploadResult = await new Promise((resolve, reject) => {
            cloudinary.uploader.upload_stream(
                { 
                    folder: 'vu-empire-cms',
                    resource_type: 'auto',
                    format: file.format || undefined
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            ).end(file.buffer);
        });

        if (!uploadResult) {
            throw new Error('Cloudinary upload failed - no result returned');
        }

        // Save metadata to files table
        const [result] = await db.query(
            `INSERT INTO files 
            (originalFilename, storageProvider, storageKey, mimeType, fileExtension, fileSize, checksum, authorId)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                file.originalname,
                storageProvider || 'gdrive',
                uploadResult.public_id,
                file.mimetype || (uploadResult.format ? `application/${uploadResult.format}` : null),
                (file.format || file.extension || path.extname(file.originalname || '').slice(1) || 'pdf').slice(0, 20),
                file.size,
                file.checksum || null,
                authorId || null
            ]
        );

        return {
            fileId: result.insertId,
            publicId: uploadResult.public_id,
            secureUrl: uploadResult.secure_url,
            width: uploadResult.width,
            height: uploadResult.height,
            format: uploadResult.format,
            bytes: uploadResult.bytes || file.size
        };

    } catch (error) {
        console.error('File upload and save error:', error);
        throw error;
    }
};

module.exports = { uploadFileAndSave };
