const db = require('../config/db');
const cache = require('../services/cacheService');
const TTL = require('../config/cacheTTL');

const FILE_DETAILS_SELECT = `
    f.id AS fileDetailId,
    f.originalFilename AS fileOriginalFilename,
    f.storageProvider AS fileStorageProvider,
    f.storageKey AS fileStorageKey,
    f.mimeType AS fileMimeType,
    f.fileExtension AS fileFileExtension,
    f.fileSize AS fileFileSize,
    f.createdAt AS fileCreatedAt,
    f.updatedAt AS fileUpdatedAt`;

class PastPaper {
    static fileDetailsSelect() {
        return FILE_DETAILS_SELECT;
    }

    static withFileDetails(rows) {
        const attach = row => {
            if (!row) return row;

            const {
                fileDetailId,
                fileOriginalFilename,
                fileStorageProvider,
                fileStorageKey,
                fileMimeType,
                fileFileExtension,
                fileFileSize,
                fileCreatedAt,
                fileUpdatedAt,
                ...paper
            } = row;

            return {
                ...paper,
                file: fileDetailId ? {
                    id: fileDetailId,
                    originalFilename: fileOriginalFilename,
                    storageProvider: fileStorageProvider,
                    storageKey: fileStorageKey,
                    mimeType: fileMimeType,
                    fileExtension: fileFileExtension,
                    fileSize: fileFileSize,
                    createdAt: fileCreatedAt,
                    updatedAt: fileUpdatedAt
                } : null
            };
        };

        return Array.isArray(rows) ? rows.map(attach) : attach(rows);
    }

    static async _invalidateCaches(courseId) {
        if (courseId) {
            await cache.del(`pastPaper:course:${courseId}`);
            await cache.del(`pastPaper:course:v2:${courseId}`);
        }
        await cache.delByPattern('pastPapers:*');
        await cache.delByPattern('dashboard:*');
    }

    static async create(data) {
        const {
            courseId,
            year,
            type,
            semester,
            fileId = null,
            status = 'publish',
            authorId
        } = data;

        const [result] = await db.query(
            `INSERT INTO past_papers
            (
                courseId,
                year,
                type,
                semester,
                status,
                authorId,
                fileId
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                courseId,
                year,
                type,
                semester,
                status,
                authorId,
                fileId || null
            ]
        );

        await this._invalidateCaches(courseId);
        return this.findById(result.insertId);
    }

    static async bulkCreate(papers) {
        if (!papers.length) return 0;

        const connection = await db.getConnection();
        let insertedCount = 0;

        try {
            await connection.beginTransaction();

            for (let i = 0; i < papers.length; i += 500) {
                const batch = papers.slice(i, i + 500);
                const values = [];

                for (const paper of batch) {
                    let fileId = null;

                    if (paper.storageKey) {
                        const [fileResult] = await connection.query(
                            `INSERT INTO files
                            (originalFilename, storageProvider, storageKey, fileSize, authorId)
                            VALUES (?, ?, ?, ?, ?)`,
                            [
                                paper.originalFilename || `Past paper ${paper.courseId} ${paper.year}`,
                                paper.storageProvider,
                                paper.storageKey,
                                paper.fileSize,
                                paper.authorId
                            ]
                        );
                        fileId = fileResult.insertId;
                    }

                    values.push([
                        paper.courseId,
                        paper.year,
                        paper.type,
                        paper.semester,
                        paper.status,
                        paper.authorId,
                        fileId
                    ]);
                }

                const [result] = await connection.query(
                    `INSERT INTO past_papers
                    (
                        courseId,
                        year,
                        type,
                        semester,
                        status,
                        authorId,
                        fileId
                    )
                    VALUES ?`,
                    [values]
                );
                insertedCount += result.affectedRows;
            }

            await connection.commit();
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }

        const courseIds = new Set(papers.map(paper => paper.courseId));
        for (const courseId of courseIds) {
            if (courseId) await cache.del(`pastPaper:course:${courseId}`);
        }
        await cache.delByPattern('pastPapers:*');
        await cache.delByPattern('dashboard:*');

        return insertedCount;
    }

    static async findById(id) {
        const [rows] = await db.query(
            `SELECT
                pp.*,
                c.courseCode,
                c.courseName,
                ${FILE_DETAILS_SELECT}
            FROM past_papers pp
            LEFT JOIN courses c ON pp.courseId = c.courseId
            LEFT JOIN files f ON pp.fileId = f.id
            WHERE pp.id = ?`,
            [id]
        );

        return this.withFileDetails(rows[0] || null);
    }

    static async getByCourse(courseId) {
        const cacheKey = `pastPaper:course:v2:${courseId}`;

        return cache.remember(cacheKey, TTL.PASTPAPERS, async () => {
            const [rows] = await db.query(
                `SELECT
                    pp.*,
                    c.courseCode,
                    c.courseName,
                    ${FILE_DETAILS_SELECT}
                FROM past_papers pp
                LEFT JOIN courses c ON pp.courseId = c.courseId
                LEFT JOIN files f ON pp.fileId = f.id
                WHERE pp.courseId = ?
                ORDER BY pp.year DESC,
                         pp.createdAt DESC`,
                [courseId]
            );

            return this.withFileDetails(rows);
        });
    }

    static async getMarketplace(limit = 25, offset = 0) {
        const cacheKey = `pastPapers:marketplace:v2:${limit}:${offset}`;

        return cache.remember(cacheKey, TTL.PASTPAPERS, async () => {
            const [rows] = await db.query(
                `SELECT
                    pp.*,
                    c.courseCode,
                    c.courseName,
                    ${FILE_DETAILS_SELECT}
                FROM past_papers pp
                LEFT JOIN courses c ON pp.courseId = c.courseId
                LEFT JOIN files f ON pp.fileId = f.id
                WHERE pp.status='publish'
                ORDER BY pp.createdAt DESC
                LIMIT ?
                OFFSET ?`,
                [parseInt(limit), parseInt(offset)]
            );

            return this.withFileDetails(rows);
        });
    }

    static async getAll(limit = 25, offset = 0) {
        const [rows] = await db.query(
            `SELECT
                pp.*,
                c.courseCode,
                c.courseName,
                ${FILE_DETAILS_SELECT}
            FROM past_papers pp
            LEFT JOIN courses c ON pp.courseId = c.courseId
            LEFT JOIN files f ON pp.fileId = f.id
            ORDER BY pp.createdAt DESC
            LIMIT ?
            OFFSET ?`,
            [parseInt(limit), parseInt(offset)]
        );

        return this.withFileDetails(rows);
    }

    static async getAllWithFilters({ search, type, semester, status, limit = 20, offset = 0 } = {}) {
        const conditions = [];
        const params = [];

        if (search && search.trim()) {
            conditions.push('(c.courseCode LIKE ? OR c.courseName LIKE ? OR pp.year LIKE ?)');
            params.push(`${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
        }

        if (type && type !== 'all') {
            conditions.push('pp.type = ?');
            params.push(type);
        }

        if (semester && semester !== 'all') {
            conditions.push('pp.semester = ?');
            params.push(semester);
        }

        if (status && status !== 'all') {
            conditions.push('pp.status = ?');
            params.push(status);
        }

        const whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
        const cacheKey = `pastPapers:filtered:v2:${search}:${type}:${semester}:${status}:${limit}:${offset}`;

        return cache.remember(cacheKey, TTL.PASTPAPERS, async () => {
            const [rows] = await db.query(
                `SELECT
                    pp.*,
                    c.courseCode,
                    c.courseName,
                    ${FILE_DETAILS_SELECT}
                FROM past_papers pp
                LEFT JOIN courses c ON pp.courseId = c.courseId
                LEFT JOIN files f ON pp.fileId = f.id
                ${whereClause}
                ORDER BY pp.createdAt DESC
                LIMIT ?
                OFFSET ?`,
                [...params, parseInt(limit), parseInt(offset)]
            );

            return this.withFileDetails(rows);
        });
    }

    static async countAllWithFilters({ search, type, semester, status } = {}) {
        const conditions = [];
        const params = [];

        if (search && search.trim()) {
            conditions.push('(c.courseCode LIKE ? OR c.courseName LIKE ? OR pp.year LIKE ?)');
            params.push(`${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
        }

        if (type && type !== 'all') {
            conditions.push('pp.type = ?');
            params.push(type);
        }

        if (semester && semester !== 'all') {
            conditions.push('pp.semester = ?');
            params.push(semester);
        }

        if (status && status !== 'all') {
            conditions.push('pp.status = ?');
            params.push(status);
        }

        const whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
        const cacheKey = `pastPapers:count:${search}:${type}:${semester}:${status}`;

        return cache.remember(cacheKey, TTL.PASTPAPERS, async () => {
            const [[{ total }]] = await db.query(
                `SELECT COUNT(*) as total
                FROM past_papers pp
                LEFT JOIN courses c ON pp.courseId = c.courseId
                ${whereClause}`,
                params
            );
            return total;
        });
    }

    static async countAll() {
        const cacheKey = 'pastPapers:count';
        return cache.remember(cacheKey, TTL.PASTPAPERS, async () => {
            const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM past_papers');
            return total;
        });
    }

    static async update(id, updates) {
        const allowed = [
            'courseId',
            'year',
            'type',
            'semester',
            'fileId',
            'status',
            'authorId'
        ];

        const fields = [];
        const values = [];

        for (const key of allowed) {
            if (updates[key] !== undefined) {
                fields.push(`${key}=?`);
                values.push(key === 'fileId' && updates[key] === '' ? null : updates[key]);
            }
        }

        if (!fields.length)
            return this.findById(id);

        values.push(id);

        await db.query(
            `UPDATE past_papers
             SET ${fields.join(', ')}
             WHERE id=?`,
            values
        );

        const paper = await this.findById(id);

        await this._invalidateCaches(paper.courseId);

        return paper;
    }

    static async delete(id) {
        const paper = await this.findById(id);

        if (!paper)
            return false;

        await db.query(
            'DELETE FROM past_papers WHERE id=?',
            [id]
        );

        await this._invalidateCaches(paper.courseId);

        return true;
    }

    static async search(query, limit = 20) {
        const [rows] = await db.query(
            `SELECT
                pp.*,
                c.courseCode,
                c.courseName,
                ${FILE_DETAILS_SELECT}
            FROM past_papers pp
            LEFT JOIN courses c ON pp.courseId=c.courseId
            LEFT JOIN files f ON pp.fileId = f.id
            WHERE
                (
                    c.courseCode LIKE ?
                    OR c.courseName LIKE ?
                    OR pp.year LIKE ?
                )
            ORDER BY pp.createdAt DESC
            LIMIT ?`,
            [
                `%${query}%`,
                `%${query}%`,
                `%${query}%`,
                parseInt(limit)
            ]
        );

        return this.withFileDetails(rows);
    }
}

module.exports = PastPaper;