const db = require('../config/db');

class TickerMessage {
    static async getActive() {
        const [rows] = await db.query(`
            SELECT id, message
            FROM ticker_messages
            WHERE active = 1
            ORDER BY sort_order ASC, id ASC
        `);
        return rows;
    }

    static async getAll() {
        const [rows] = await db.query(`
            SELECT id, message, active, sort_order AS sortOrder,
                created_at AS createdAt, updated_at AS updatedAt
            FROM ticker_messages
            ORDER BY sort_order ASC, id ASC
        `);
        return rows;
    }

    static async create({ message, active, sortOrder }) {
        const [result] = await db.query(
            'INSERT INTO ticker_messages (message, active, sort_order) VALUES (?, ?, ?)',
            [message, active, sortOrder]
        );
        const [rows] = await db.query(
            `SELECT id, message, active, sort_order AS sortOrder,
                created_at AS createdAt, updated_at AS updatedAt
            FROM ticker_messages WHERE id = ?`,
            [result.insertId]
        );
        return rows[0];
    }

    static async update(id, changes) {
        const columns = [];
        const values = [];

        if (Object.hasOwn(changes, 'message')) {
            columns.push('message = ?');
            values.push(changes.message);
        }
        if (Object.hasOwn(changes, 'active')) {
            columns.push('active = ?');
            values.push(changes.active);
        }
        if (Object.hasOwn(changes, 'sortOrder')) {
            columns.push('sort_order = ?');
            values.push(changes.sortOrder);
        }

        const [result] = await db.query(
            `UPDATE ticker_messages SET ${columns.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [...values, id]
        );

        if (!result.affectedRows) return null;

        const [rows] = await db.query(
            `SELECT id, message, active, sort_order AS sortOrder,
                created_at AS createdAt, updated_at AS updatedAt
            FROM ticker_messages WHERE id = ?`,
            [id]
        );
        return rows[0];
    }

    static async reorder(ids) {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            const [rows] = await connection.query(
                'SELECT id FROM ticker_messages ORDER BY sort_order ASC, id ASC FOR UPDATE'
            );
            const currentIds = rows.map((row) => String(row.id));

            if (currentIds.length !== ids.length || currentIds.some((id) => !ids.includes(id))) {
                await connection.rollback();
                return false;
            }

            for (const [sortOrder, id] of ids.entries()) {
                await connection.query(
                    'UPDATE ticker_messages SET sort_order = ? WHERE id = ?',
                    [sortOrder, id]
                );
            }

            await connection.commit();
            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    static async delete(id) {
        const [result] = await db.query('DELETE FROM ticker_messages WHERE id = ?', [id]);
        return result.affectedRows > 0;
    }
}

module.exports = TickerMessage;
