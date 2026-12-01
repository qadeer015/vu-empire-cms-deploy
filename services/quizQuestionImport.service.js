const db = require('../config/db');
const Question = require('../models/Question');
const User = require('../models/User');
const { normalizeQuestionPayload } = require('../utils/quizQuestionImport');

class QuizQuestionImportService {
    static async prepare(payload, quiz) {
        const questions = normalizeQuestionPayload(payload);
        const [existingQuestions] = await db.query(
            'SELECT questionText FROM questions WHERE courseId = ?',
            [quiz.courseId]
        );
        const existingPrefixes100 = new Set(
            existingQuestions.map((question) => question.questionText.trim().toLowerCase().slice(0, 100))
        );
        const existingPrefixes500 = new Set(
            existingQuestions.map((question) => question.questionText.trim().toLowerCase().slice(0, 500))
        );

        const identifiers = questions
            .filter((question) => question.userIdentifier)
            .map((question) => question.userIdentifier);
        const users = await User.findByIdentifiers(identifiers);
        const usersByIdentifier = new Map();
        for (const user of users) {
            usersByIdentifier.set(user.studentId.toLowerCase(), user);
            if (user.vuEmail) usersByIdentifier.set(user.vuEmail.toLowerCase(), user);
        }

        const inputPrefixes100 = new Set();
        const inputPrefixes500 = new Set();

        return questions.map((question) => {
            if (question.status !== 'ready') return question;

            if (question.userIdentifier) {
                const user = usersByIdentifier.get(question.userIdentifier.toLowerCase());
                if (!user) {
                    return {
                        ...question,
                        status: 'invalid',
                        reason: `User "${question.userIdentifier}" was not found.`
                    };
                }
                question.userName = user.studentName;
                question.userIdentifier = user.studentId;
            }

            const prefix100 = question.questionText.toLowerCase().slice(0, 100);
            const prefix500 = question.questionText.toLowerCase().slice(0, 500);
            if (inputPrefixes100.has(prefix100) || inputPrefixes500.has(prefix500)) {
                return {
                    ...question,
                    status: 'duplicate_in_file',
                    reason: 'Duplicate question within pasted JSON.'
                };
            }
            if (existingPrefixes100.has(prefix100) || existingPrefixes500.has(prefix500)) {
                return {
                    ...question,
                    status: 'duplicate_in_db',
                    reason: 'Question already exists for this course.'
                };
            }

            inputPrefixes100.add(prefix100);
            inputPrefixes500.add(prefix500);
            return question;
        });
    }

    static async createMany(quiz, questions) {
        const results = [];
        let createdAny = false;
        for (const question of questions) {
            try {
                const result = await this.createOne(quiz, question, true);
                createdAny ||= result.status === 'created';
                results.push(result);
            } catch (error) {
                results.push({
                    status: 'failed',
                    reason: error.code === 'ER_DUP_ENTRY'
                        ? 'Duplicate question already exists.'
                        : error.message
                });
            }
        }
        if (createdAny) {
            await Question._invalidateQuestionCaches(null, quiz.courseId, quiz.quizId);
        }
        return results;
    }

    static async createOne(quiz, input, skipCacheInvalidation = false) {
        const question = normalizeQuestionPayload([input])[0];
        if (question.status !== 'ready') {
            return { status: 'failed', reason: question.reason };
        }

        let user = null;
        if (question.userIdentifier) {
            user = await User.findByIdentifier(question.userIdentifier);
            if (!user || user.status === 'deleted') {
                return {
                    status: 'failed',
                    reason: `User "${question.userIdentifier}" was not found.`
                };
            }
        }

        const connection = await db.getConnection();
        let questionId;
        try {
            await connection.beginTransaction();
            const [existing] = await connection.query(
                `SELECT questionId
                 FROM questions
                 WHERE courseId = ?
                   AND (
                       questionText = ?
                       OR LEFT(questionText, 100) = LEFT(?, 100)
                       OR LEFT(questionText, 500) = LEFT(?, 500)
                   )
                 LIMIT 1`,
                [quiz.courseId, question.questionText, question.questionText, question.questionText]
            );
            if (existing.length) {
                await connection.rollback();
                return { status: 'duplicate', reason: 'Question already exists for this course.' };
            }

            const [inserted] = await connection.query(
                `INSERT INTO questions (courseId, quizId, questionText, explanation, timestamp)
                 VALUES (?, ?, ?, ?, ?)`,
                [quiz.courseId, quiz.quizId, question.questionText, question.explanation, new Date()]
            );
            questionId = inserted.insertId;

            const optionRows = question.options.map((option, index) => [
                questionId,
                option.letter,
                option.text,
                index + 1,
                option.isCorrect ? 1 : 0
            ]);
            await connection.query(
                `INSERT INTO options (questionId, letter, optionText, optionIndex, isCorrect)
                 VALUES ?`,
                [optionRows]
            );

            if (user) {
                await connection.query(
                    `INSERT IGNORE INTO quiz_submissions
                     (studentId, quizId, questionId, selectedAnswer, isCorrect)
                     VALUES (?, ?, ?, NULL, NULL)`,
                    [user.studentId, quiz.quizId, questionId]
                );
            }
            await connection.commit();
        } catch (error) {
            await connection.rollback();
            if (error.code === 'ER_DUP_ENTRY') {
                return { status: 'duplicate', reason: 'Duplicate question already exists.' };
            }
            throw error;
        } finally {
            connection.release();
        }

        if (!skipCacheInvalidation) {
            await Question._invalidateQuestionCaches(null, quiz.courseId, quiz.quizId);
        }
        return { status: 'created', questionId };
    }
}

module.exports = QuizQuestionImportService;
