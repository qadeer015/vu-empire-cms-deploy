const TickerMessage = require('../models/TickerMessage');

function renderAdminForm(res, { mode, tickerMessage = {}, errors = [], status = 200 }) {
    return res.status(status).render('ticker-messages/form', {
        title: mode === 'new' ? 'New Ticker Message' : 'Edit Ticker Message',
        sidebar: true,
        isGenie: true,
        page: 'ticker-messages',
        currentPage: 'ticker-messages',
        mode,
        tickerMessage,
        errors,
        breadcrumbs: [
            { label: 'Home', href: '/' },
            { label: 'Ticker Messages', href: '/ticker-messages' },
            { label: mode === 'new' ? 'New Message' : 'Edit Message', href: '' }
        ]
    });
}

function normalizeAdminInput(body) {
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rawSortOrder = body.sortOrder === undefined ? '0' : String(body.sortOrder).trim();
    const sortOrder = Number(rawSortOrder);
    const errors = [];

    if (!message || message.length > 255) {
        errors.push('Enter a ticker message between 1 and 255 characters.');
    }
    if (!/^-?\d+$/.test(rawSortOrder) || !Number.isSafeInteger(sortOrder) || sortOrder < -2147483648 || sortOrder > 2147483647) {
        errors.push('Sort order must be a whole number.');
    }

    return {
        value: {
            message,
            active: body.active === '1' || body.active === 'on',
            sortOrder: Number.isSafeInteger(sortOrder) ? sortOrder : 0
        },
        errors
    };
}

class TickerMessageController {
    static async adminList(req, res) {
        try {
            const tickerMessages = await TickerMessage.getAll();
            return res.render('ticker-messages/index', {
                title: 'Ticker Messages',
                sidebar: true,
                isGenie: true,
                page: 'ticker-messages',
                currentPage: 'ticker-messages',
                tickerMessages,
                breadcrumbs: [
                    { label: 'Home', href: '/' },
                    { label: 'Ticker Messages', href: '/ticker-messages' }
                ]
            });
        } catch (error) {
            console.error('Failed to load ticker messages for management:', error);
            return res.status(500).render('error', {
                title: 'Server Error',
                message: 'Unable to load ticker messages.',
                error: null,
                redirect_url: '/',
                header: false,
                footer: false
            });
        }
    }

    static adminNew(req, res) {
        return renderAdminForm(res, { mode: 'new' });
    }

    static async adminEdit(req, res) {
        try {
            const tickerMessages = await TickerMessage.getAll();
            const tickerMessage = tickerMessages.find((item) => String(item.id) === req.params.id);
            if (!tickerMessage) return res.redirect('/ticker-messages');
            return renderAdminForm(res, { mode: 'edit', tickerMessage });
        } catch (error) {
            console.error('Failed to load ticker message editor:', error);
            return res.status(500).render('error', {
                title: 'Server Error',
                message: 'Unable to load the ticker message.',
                error: null,
                redirect_url: '/ticker-messages',
                header: false,
                footer: false
            });
        }
    }

    static async adminCreate(req, res) {
        const { value, errors } = normalizeAdminInput(req.body);
        if (errors.length) {
            return renderAdminForm(res, {
                mode: 'new',
                tickerMessage: { ...value, id: null },
                errors,
                status: 400
            });
        }

        try {
            await TickerMessage.create(value);
            return res.redirect('/ticker-messages');
        } catch (error) {
            console.error('Failed to create ticker message:', error);
            return res.status(500).render('error', {
                title: 'Server Error',
                message: 'Unable to create the ticker message.',
                error: null,
                redirect_url: '/ticker-messages',
                header: false,
                footer: false
            });
        }
    }

    static async adminUpdate(req, res) {
        const { value, errors } = normalizeAdminInput(req.body);
        const tickerMessage = { ...value, id: req.params.id };

        if (errors.length) {
            return renderAdminForm(res, { mode: 'edit', tickerMessage, errors, status: 400 });
        }

        try {
            await TickerMessage.update(req.params.id, value);
            return res.redirect('/ticker-messages');
        } catch (error) {
            console.error('Failed to update ticker message:', error);
            return res.status(500).render('error', {
                title: 'Server Error',
                message: 'Unable to update the ticker message.',
                error: null,
                redirect_url: '/ticker-messages',
                header: false,
                footer: false
            });
        }
    }

    static async adminDelete(req, res) {
        try {
            await TickerMessage.delete(req.params.id);
            return res.redirect('/ticker-messages');
        } catch (error) {
            console.error('Failed to delete ticker message:', error);
            return res.status(500).render('error', {
                title: 'Server Error',
                message: 'Unable to delete the ticker message.',
                error: null,
                redirect_url: '/ticker-messages',
                header: false,
                footer: false
            });
        }
    }

    static async adminReorder(req, res) {
        const ids = req.body.ids;
        if (
            !Array.isArray(ids) ||
            ids.length === 0 ||
            ids.some((id) => !/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id)) || Number(id) > 4294967295) ||
            new Set(ids.map(String)).size !== ids.length
        ) {
            return res.status(400).json({ success: false, message: 'Invalid ticker message order.' });
        }

        try {
            const reordered = await TickerMessage.reorder(ids.map(String));
            if (!reordered) {
                return res.status(409).json({
                    success: false,
                    message: 'Ticker messages changed. Refresh the page and try again.'
                });
            }
            return res.json({ success: true });
        } catch (error) {
            console.error('Failed to reorder ticker messages:', error);
            return res.status(500).json({ success: false, message: 'Unable to save ticker message order.' });
        }
    }

    static async getActive(req, res) {
        try {
            const data = await TickerMessage.getActive();
            return res.json({ success: true, data });
        } catch (err) {
            console.error('Failed to load ticker messages:', err);
            return res.status(500).json({ success: false, message: 'Failed to load ticker messages.' });
        }
    }

    static async getAll(req, res) {
        try {
            const data = await TickerMessage.getAll();
            return res.json({ success: true, data });
        } catch (err) {
            console.error('Failed to load ticker messages for management:', err);
            return res.status(500).json({ success: false, message: 'Failed to load ticker messages.' });
        }
    }

    static async create(req, res) {
        try {
            const data = await TickerMessage.create({
                message: req.body.message,
                active: req.body.active ?? true,
                sortOrder: req.body.sortOrder ?? 0
            });
            return res.status(201).json({ success: true, data });
        } catch (err) {
            console.error('Failed to create ticker message:', err);
            return res.status(500).json({ success: false, message: 'Failed to create ticker message.' });
        }
    }

    static async update(req, res) {
        try {
            const data = await TickerMessage.update(req.params.id, req.body);
            if (!data) {
                return res.status(404).json({ success: false, message: 'Ticker message not found.' });
            }
            return res.json({ success: true, data });
        } catch (err) {
            console.error('Failed to update ticker message:', err);
            return res.status(500).json({ success: false, message: 'Failed to update ticker message.' });
        }
    }

    static async delete(req, res) {
        try {
            const deleted = await TickerMessage.delete(req.params.id);
            if (!deleted) {
                return res.status(404).json({ success: false, message: 'Ticker message not found.' });
            }
            return res.json({ success: true, message: 'Ticker message deleted.' });
        } catch (err) {
            console.error('Failed to delete ticker message:', err);
            return res.status(500).json({ success: false, message: 'Failed to delete ticker message.' });
        }
    }
}

module.exports = TickerMessageController;
