const path = require('path');
const PDFDocument = require('pdfkit');

const PAGE_MARGIN = 54;
const BODY_TOP = 78;
const FOOTER_LINKS = [
    {
        label: 'Join Channel',
        url: 'https://whatsapp.com/channel/0029VbCmhGyCBtx7CS9ntd3L'
    },
    {
        label: 'Visit Website',
        url: 'https://www.vuempire.online'
    },
    {
        label: 'Install Extension',
        url: 'https://chromewebstore.google.com/detail/lbggoklpkmhagnaidhppehgocmgieijk?utm_source=item-share-cb'
    }
];

function drawWatermark(doc, pageWidth, pageHeight, contentWidth) {
    doc.save();
    doc.rotate(-35, { origin: [pageWidth / 2, pageHeight / 2] });
    doc.fillOpacity(0.08)
        .font('Helvetica-Bold')
        .fontSize(58)
        .fillColor('#8394aa')
        .text('VU EMPIRE', PAGE_MARGIN, pageHeight / 2, {
            width: contentWidth,
            align: 'center',
            lineBreak: false
        });
    doc.restore();
}

class QuizPdfService {
    static generate(quiz, questions) {
        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN, bufferPages: true });
            const chunks = [];

            doc.on('data', chunk => chunks.push(chunk));
            doc.on('error', reject);
            doc.on('end', () => resolve(Buffer.concat(chunks)));

            const pageWidth = doc.page.width;
            const pageHeight = doc.page.height;
            const contentWidth = pageWidth - PAGE_MARGIN * 2;
            const bodyBottom = pageHeight - 100;
            const logoPath = path.join(__dirname, '../public/assets/brand/logo.png');
            const coverTitle = `VU Empire — ${quiz.courseCode || ''}`;
            const coverSubtitle = quiz.courseName || '';
            const coverQuizTitle = quiz.title || 'Quiz';
            const logoHeight = 142 * 288 / 315;
            const logoGap = 24;
            const titleGap = 10;

            doc.font('Helvetica-Bold').fontSize(28);
            const coverTitleHeight = doc.heightOfString(coverTitle, { width: contentWidth });
            doc.font('Helvetica').fontSize(18);
            const coverSubtitleHeight = doc.heightOfString(coverSubtitle, { width: contentWidth });
            doc.fontSize(13);
            const coverQuizTitleHeight = doc.heightOfString(coverQuizTitle, { width: contentWidth });
            const coverHeight = logoHeight + logoGap + coverTitleHeight + titleGap +
                coverSubtitleHeight + titleGap + coverQuizTitleHeight;
            const coverTop = (pageHeight - coverHeight) / 2;
            const coverTitleY = coverTop + logoHeight + logoGap;
            const coverSubtitleY = coverTitleY + coverTitleHeight + titleGap;
            const coverQuizTitleY = coverSubtitleY + coverSubtitleHeight + titleGap;

            doc.image(logoPath, (pageWidth - 142) / 2, coverTop, { fit: [142, 142] });
            doc.font('Helvetica-Bold')
                .fontSize(28)
                .fillColor('#172033')
                .text(coverTitle, PAGE_MARGIN, coverTitleY, {
                    width: contentWidth,
                    align: 'center'
                });
            doc.font('Helvetica')
                .fontSize(18)
                .fillColor('#6b7280')
                .text(coverSubtitle, PAGE_MARGIN, coverSubtitleY, {
                    width: contentWidth,
                    align: 'center'
                });
            doc.fontSize(13)
                .text(coverQuizTitle, PAGE_MARGIN, coverQuizTitleY, {
                    width: contentWidth,
                    align: 'center'
                });

            doc.on('pageAdded', () => {
                drawWatermark(doc, pageWidth, pageHeight, contentWidth);
                doc.moveTo(PAGE_MARGIN, 55)
                    .lineTo(pageWidth - PAGE_MARGIN, 55)
                    .strokeColor('#d9dee7')
                    .lineWidth(0.7)
                    .stroke();
                doc.y = BODY_TOP;
            });

            doc.addPage({ size: 'A4', margin: PAGE_MARGIN });

            const questionWidth = contentWidth - 24;
            const optionWidth = contentWidth - 42;
            const ensureSpace = height => {
                if (doc.y + height > bodyBottom) {
                    doc.addPage({ size: 'A4', margin: PAGE_MARGIN });
                }
            };

            if (!questions.length) {
                doc.font('Helvetica')
                    .fontSize(11)
                    .fillColor('#333333')
                    .text('No questions have been added to this quiz.', PAGE_MARGIN, doc.y, {
                        width: contentWidth
                    });
            }

            questions.forEach((question, index) => {
                const questionText = `${index + 1}. ${question.questionText || ''}`;
                const options = (question.options || [])
                    .filter(option => option && option.optionText != null)
                    .sort((a, b) => (a.optionIndex || 0) - (b.optionIndex || 0));

                doc.font('Helvetica-Bold')
                    .fontSize(11)
                    .fillColor('#222222');
                const questionHeight = doc.heightOfString(questionText, {
                    width: questionWidth,
                    lineGap: 2
                });
                const optionsHeight = options.reduce((total, option) => {
                    const text = `${option.letter ? `${option.letter}. ` : ''}${option.optionText}`;
                    return total + doc.heightOfString(text, {
                        width: optionWidth,
                        lineGap: 1
                    }) + 3;
                }, 0);

                ensureSpace(questionHeight + optionsHeight + 20);
                const questionY = doc.y;
                doc.font('Helvetica-Bold')
                    .fontSize(11)
                    .fillColor('#222222')
                    .text(questionText, PAGE_MARGIN, questionY, {
                        width: questionWidth,
                        lineGap: 2
                    });
                doc.y = Math.max(doc.y, questionY + questionHeight) + 5;

                options.forEach(option => {
                    const text = `${option.letter ? `${option.letter}. ` : ''}${option.optionText}`;
                    doc.font('Helvetica')
                        .fontSize(10.5)
                        .fillColor('#333333');
                    const optionHeight = doc.heightOfString(text, {
                        width: optionWidth,
                        lineGap: 1
                    });
                    ensureSpace(optionHeight + 4);
                    const optionY = doc.y;
                    doc.text(text, PAGE_MARGIN + 22, optionY, {
                        width: optionWidth,
                        lineGap: 1
                    });
                    doc.y = Math.max(doc.y, optionY + optionHeight) + 3;
                });

                doc.y += 10;
            });

            const pages = doc.bufferedPageRange();
            const questionPageCount = pages.count - 1;
            for (let pageIndex = 1; pageIndex < pages.count; pageIndex++) {
                doc.switchToPage(pageIndex);
                doc.font('Helvetica-Bold')
                    .fontSize(9)
                    .fillColor('#23466f')
                    .text(`VU EMPIRE  |  ${quiz.courseCode || ''}`, PAGE_MARGIN, 34, {
                        width: contentWidth / 2
                    })
                    .font('Helvetica')
                    .fontSize(9)
                    .fillColor('#555555')
                    .text(`${pageIndex} / ${questionPageCount}`, PAGE_MARGIN, 34, {
                        width: contentWidth,
                        align: 'right',
                        lineBreak: false
                    });
            }

            const lastPageIndex = pages.count - 1;
            doc.switchToPage(lastPageIndex);
            doc.moveTo(PAGE_MARGIN, pageHeight - 84)
                .lineTo(pageWidth - PAGE_MARGIN, pageHeight - 84)
                .strokeColor('#d9dee7')
                .lineWidth(0.7)
                .stroke();
            const linkWidth = contentWidth / FOOTER_LINKS.length;
            FOOTER_LINKS.forEach((link, index) => {
                doc.font('Helvetica-Bold')
                    .fontSize(8)
                    .fillColor('#23466f')
                    .text(link.label, PAGE_MARGIN + index * linkWidth, pageHeight - 72, {
                        width: linkWidth,
                        align: 'center',
                        link: link.url,
                        underline: true,
                        lineBreak: false
                    });
            });

            doc.end();
        });
    }
}

module.exports = QuizPdfService;
