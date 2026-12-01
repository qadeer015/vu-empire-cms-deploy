function inputError(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function getQuestionRecords(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') {
        throw inputError('JSON must be an array or an object containing a question list.');
    }

    for (const key of ['questions', 'data', 'records']) {
        if (Array.isArray(payload[key])) return payload[key];
    }

    if (payload.questionText || payload.question) return [payload];
    throw inputError('JSON must be an array or contain a "questions" array.');
}

function getUserIdentifier(record) {
    const user = record.user && typeof record.user === 'object' ? record.user : {};
    const identifier = record.studentId
        || record.userIdentifier
        || record.vuEmail
        || record.email
        || user.studentId
        || user.vuEmail
        || user.email;

    return typeof identifier === 'string' || typeof identifier === 'number'
        ? String(identifier).trim()
        : '';
}

function normalizeQuestion(record, originalIndex) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
        return {
            originalIndex,
            questionText: '',
            explanation: '',
            options: [],
            userIdentifier: '',
            userName: '',
            status: 'invalid',
            reason: 'Question record must be an object.'
        };
    }

    const questionText = String(record.questionText || record.question || '').trim();
    const solution = record.solution && typeof record.solution === 'object'
        ? record.solution
        : {};
    const correctAnswers = new Set(
        (Array.isArray(solution.correctAnswers)
            ? solution.correctAnswers
            : Array.isArray(record.correctAnswers)
                ? record.correctAnswers
                : []
        ).map(answer => String(answer).trim().toUpperCase())
    );
    const sourceOptions = Array.isArray(record.options) ? record.options : [];
    const usedLetters = new Set();
    const options = sourceOptions.map((option, index) => {
        const isString = typeof option === 'string';
        const optionData = option && typeof option === 'object' && !Array.isArray(option)
            ? option
            : {};
        let letter = isString
            ? String.fromCharCode(65 + index)
            : String(optionData.letter || optionData.label || String.fromCharCode(65 + index)).trim().toUpperCase();
        if (usedLetters.has(letter)) {
            letter = String.fromCharCode(65 + index);
            while (usedLetters.has(letter)) {
                letter = String.fromCharCode(letter.charCodeAt(0) + 1);
            }
        }
        const text = isString
            ? option
            : String(optionData.text || optionData.optionText || optionData.value || '');
        const isCorrectValue = !isString ? optionData.isCorrect : undefined;
        const isCorrect = isCorrectValue !== undefined
            ? isCorrectValue === true || isCorrectValue === 1 || isCorrectValue === '1' || isCorrectValue === 'true'
            : correctAnswers.has(letter);

        usedLetters.add(letter);
        return { letter, text: text.trim(), isCorrect };
    });

    const user = record.user && typeof record.user === 'object' ? record.user : {};
    const explanation = record.explanation || solution.explanation || '';
    const normalized = {
        originalIndex,
        questionText,
        explanation: String(explanation),
        options,
        userIdentifier: getUserIdentifier(record),
        userName: String(record.studentName || user.studentName || user.name || '').trim(),
        status: 'ready',
        reason: 'Ready to create.'
    };

    if (!questionText) {
        normalized.status = 'invalid';
        normalized.reason = 'Question text is required.';
    } else if (questionText.length > 1000) {
        normalized.status = 'invalid';
        normalized.reason = 'Question text cannot exceed 1000 characters.';
    } else if (options.length < 2 || options.length > 26 || options.some(option => !option.text)) {
        normalized.status = 'invalid';
        normalized.reason = 'At least two non-empty options are required (maximum 26).';
    } else if (options.some(option => option.letter.length > 5)) {
        normalized.status = 'invalid';
        normalized.reason = 'Option labels cannot exceed 5 characters.';
    } else if (normalized.userIdentifier.length > 150) {
        normalized.status = 'invalid';
        normalized.reason = 'User identifier cannot exceed 150 characters.';
    }

    return normalized;
}

function normalizeQuestionPayload(payload) {
    const records = getQuestionRecords(payload);
    if (!records.length) throw inputError('No questions were found in the JSON.');
    if (records.length > 500) throw inputError('A maximum of 500 questions can be imported at once.');
    return records.map((record, index) => normalizeQuestion(record, index + 1));
}

module.exports = { normalizeQuestionPayload };
