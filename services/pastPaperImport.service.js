const db = require('../config/db');
const PastPaper = require('../models/PastPaper');
const AppError = require('../utils/AppError');

const ALLOWED_TYPES = new Set(['midterm', 'finalterm']);
const ALLOWED_SEMESTERS = new Set(['spring', 'fall']);
const ALLOWED_STATUSES = new Set(['draft', 'pending', 'publish']);

function getPaperRows(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.pastPapers)) return payload.pastPapers;

    const defaultCourseCode = payload && (payload.courseCode || payload.course_code);
    if (payload && typeof defaultCourseCode === 'string' && Array.isArray(payload.papers)) {
        return payload.papers.map(paper => ({ ...paper, courseCode: paper.courseCode || paper.course_code || defaultCourseCode }));
    }

    throw AppError.badRequest('JSON must be an array, contain a "pastPapers" array, or contain a courseCode/course_code and "papers" array.');
}

function normalizePaper(paper, index, defaultCourseCode, defaults, authorId) {
    const row = index + 1;
    const errors = [];
    const courseCode = paper.courseCode || paper.course_code || defaultCourseCode;
    const courseId = paper.courseId;
    const rawYear = paper.year == null || String(paper.year).trim() === '' ? defaults.year : paper.year;
    const year = Number(rawYear);
    const type = typeof paper.type === 'string' ? paper.type.toLowerCase() : '';
    const rawSemester = paper.semester == null || String(paper.semester).trim() === '' ? defaults.semester : paper.semester;
    const semester = typeof rawSemester === 'string' ? rawSemester.toLowerCase() : '';
    const status = typeof paper.status === 'string' ? paper.status.toLowerCase() : 'draft';
    const filePath = paper.filePath ?? paper.link;
    const originalFilename = paper.originalFilename ?? paper.file_name;

    if (!courseCode && (!Number.isInteger(Number(courseId)) || Number(courseId) < 1)) {
        errors.push('courseCode or a valid courseId is required');
    }
    if (!Number.isInteger(year) || year < 1901 || year > 2155) {
        errors.push('year must be an integer from 1901 to 2155');
    }
    if (!ALLOWED_TYPES.has(type)) errors.push('type must be "midterm" or "finalterm"');
    if (!ALLOWED_SEMESTERS.has(semester)) errors.push('semester must be "spring" or "fall"');
    if (!ALLOWED_STATUSES.has(status)) errors.push('status must be "draft", "pending", or "publish"');
    if (filePath != null && (typeof filePath !== 'string' || filePath.length > 500)) {
        errors.push('filePath must be a string no longer than 500 characters');
    }
    if (originalFilename != null && (typeof originalFilename !== 'string' || originalFilename.length > 255)) {
        errors.push('originalFilename must be a string no longer than 255 characters');
    }

    const fileSize = paper.fileSize == null || paper.fileSize === '' ? null : Number(paper.fileSize);
    if (fileSize !== null && (!Number.isSafeInteger(fileSize) || fileSize < 0)) {
        errors.push('fileSize must be a non-negative integer');
    }

    const storageProvider = paper.storageProvider || 'gdrive';
    if (!['local', 's3', 'gdrive', 'cloudinary'].includes(storageProvider)) {
        errors.push('storageProvider must be "local", "s3", "gdrive", or "cloudinary"');
    }
    let storageKey = paper.storageKey || null;
    if (!storageKey && filePath && storageProvider === 'gdrive') {
        try {
            const url = new URL(filePath);
            if (!['drive.google.com', 'docs.google.com'].includes(url.hostname.toLowerCase())) {
                errors.push('filePath must be a Google Drive URL when storageProvider is "gdrive"');
            } else {
                const pathFileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1];
                storageKey = url.searchParams.get('id') || pathFileId || null;
                if (!storageKey) errors.push('Google Drive link must include a file ID');
            }
        } catch {
            errors.push('filePath must be a valid Google Drive URL when storageProvider is "gdrive"');
        }
    } else if (!storageKey && filePath) {
        storageKey = filePath;
    }
    if (storageKey != null && (typeof storageKey !== 'string' || storageKey.length > 500)) {
        errors.push('storageKey must be a string no longer than 500 characters');
    }

    return {
        row,
        errors,
        courseCode: typeof courseCode === 'string' ? courseCode.trim().toUpperCase() : null,
        courseId: courseId == null || courseId === '' ? null : Number(courseId),
        data: {
            year,
            type,
            semester,
            storageProvider,
            storageKey,
            originalFilename: originalFilename || null,
            fileSize,
            status,
            authorId
        }
    };
}

class PastPaperImportService {
    static async import(buffer, authorId, defaults = {}) {
        let payload;
        try {
            payload = JSON.parse(buffer.toString('utf-8'));
        } catch (err) {
            throw AppError.badRequest(`Invalid JSON file: ${err.message}`);
        }

        const defaultCourseCode = payload && !Array.isArray(payload)
            ? payload.courseCode || payload.course_code
            : null;
        const rows = getPaperRows(payload);
        if (!rows.length) throw AppError.badRequest('The JSON file does not contain any past papers.');
        if (rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
            throw AppError.badRequest('Every item in the past papers array must be an object.');
        }

        const normalized = rows.map((paper, index) =>
            normalizePaper(paper, index, defaultCourseCode, defaults, authorId)
        );
        const courseCodes = new Set(
            normalized.filter(row => !row.errors.length && row.courseCode).map(row => row.courseCode)
        );
        for (const courseCode of [...courseCodes]) {
            if (courseCode.endsWith('P')) courseCodes.add(courseCode.slice(0, -1));
        }
        const courseIds = [...new Set(normalized.filter(row => !row.errors.length && row.courseId).map(row => row.courseId))];

        let courses = [];
        if (courseCodes.size || courseIds.length) {
            const conditions = [];
            const params = [];
            if (courseCodes.size) {
                conditions.push('UPPER(courseCode) IN (?)');
                params.push([...courseCodes]);
            }
            if (courseIds.length) {
                conditions.push('courseId IN (?)');
                params.push(courseIds);
            }
            const [foundCourses] = await db.query(
                `SELECT courseId, courseCode FROM courses WHERE ${conditions.join(' OR ')}`,
                params
            );
            courses = foundCourses;
        }

        const coursesByCode = new Map(courses.map(course => [course.courseCode.toUpperCase(), course]));
        const coursesById = new Map(courses.map(course => [String(course.courseId), course]));
        const validationErrors = [];
        const papers = [];
        const skippedRows = [];

        for (const row of normalized) {
            if (row.errors.length) {
                validationErrors.push(`Row ${row.row}: ${row.errors.join(', ')}`);
                continue;
            }

            const fallbackCourseCode = row.courseCode && row.courseCode.endsWith('P')
                ? row.courseCode.slice(0, -1)
                : null;
            const course = (row.courseCode && coursesByCode.get(row.courseCode)) ||
                (fallbackCourseCode && coursesByCode.get(fallbackCourseCode)) ||
                (row.courseId && coursesById.get(String(row.courseId)));
            if (!course) {
                skippedRows.push({
                    row: row.row,
                    courseCode: row.courseCode || String(row.courseId)
                });
                continue;
            }

            papers.push({ ...row.data, courseId: course.courseId });
        }

        if (validationErrors.length) {
            const shownErrors = validationErrors.slice(0, 20);
            const remainingCount = validationErrors.length - shownErrors.length;
            if (remainingCount) shownErrors.push(`...and ${remainingCount} more row error(s)`);
            throw AppError.badRequest(`Import was not started:\n${shownErrors.join('\n')}`);
        }

        const importedCount = papers.length ? await PastPaper.bulkCreate(papers) : 0;
        return {
            importedCount,
            skippedCount: skippedRows.length,
            skippedCourseCodes: [...new Set(skippedRows.map(row => row.courseCode))]
        };
    }
}

module.exports = PastPaperImportService;
