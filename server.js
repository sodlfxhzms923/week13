const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TaskPlanner = require('./src/tasks');
const { getExperiment } = require('./src/experiment');

const PORT = Number(process.env.PORT || 3000);
const users = new Map();
const feedback = [];

function getPlanner(userId) {
    if (!users.has(userId)) {
        users.set(userId, new TaskPlanner());
    }

    return users.get(userId);
}

function json(res, data, status = 200) {
    res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
    });

    res.end(JSON.stringify(data));
}

async function readBody(req) {
    let body = '';

    for await (const chunk of req) {
        body += chunk;

        if (Buffer.byteLength(body) > 4096) {
            throw new Error('Payload too large');
        }
    }

    return JSON.parse(body);
}

function getState(userId, planner) {
    return {
        userId,
        tasks: planner.getTasks(),
        statistics: planner.getStatistics(),
        experiment: getExperiment(userId)
    };
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname === '/api/health') {
        return json(res, {
            status: 'healthy',
            service: 'week13-task-planner'
        });
    }

    if (url.pathname === '/' && req.method === 'GET') {
        res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8'
        });

        return res.end(fs.readFileSync(
            path.join(__dirname, 'public', 'index.html')
        ));
    }

    const userId =
        url.searchParams.get('userId') || 'U01';

    if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) {
        return json(res, {
            error: 'Invalid user ID'
        }, 400);
    }

    if (url.pathname === '/api/experiment' &&
        req.method === 'GET') {
        return json(res, getExperiment(userId));
    }

    if (url.pathname === '/api/tasks') {
        const planner = getPlanner(userId);

        if (req.method === 'GET') {
            return json(res, getState(userId, planner));
        }

        if (req.method === 'POST') {
            try {
                const data = await readBody(req);

                switch (data.action) {
                    case 'add':
                        planner.addTask(
                            data.title,
                            data.priority
                        );
                        break;

                    case 'toggle':
                        planner.toggleTask(data.id);
                        break;

                    case 'priority':
                        planner.updatePriority(
                            data.id,
                            data.priority
                        );
                        break;

                    case 'remove':
                        planner.removeTask(data.id);
                        break;

                    default:
                        throw new Error('Invalid action');
                }

                return json(
                    res, getState(userId, planner)
                );

            } catch (error) {
                return json(res, {
                    error: error.message
                }, 400);
            }
        }
    }

    if (url.pathname === '/api/feedback' &&
        req.method === 'POST') {

        const experiment = getExperiment(userId);

        if (!experiment.flags.FEEDBACK_ENABLED) {
            return json(res, {
                error: 'Feedback is disabled'
            }, 403);
        }

        try {
            const data = await readBody(req);

            if (!Number.isInteger(data.rating) ||
                data.rating < 1 ||
                data.rating > 5) {
                throw new Error('Invalid rating');
            }

            if (typeof data.reuse !== 'boolean') {
                throw new Error('Invalid reuse value');
            }

            if (typeof data.comment !== 'string' ||
                !data.comment.trim() ||
                data.comment.length > 1000) {
                throw new Error('Invalid comment');
            }

            const record = {
                userId,
                experimentId: experiment.experimentId,
                variant: experiment.variant,
                experimentActive:
                    experiment.experimentActive,
                rating: data.rating,
                reuse: data.reuse,
                comment: data.comment.trim(),
                timestamp: new Date().toISOString()
            };

            feedback.push(record);

            return json(res, {
                success: true,
                feedback: record
            }, 201);

        } catch (error) {
            return json(res, {
                error: error.message
            }, 400);
        }
    }

    res.writeHead(404);
    res.end('Not Found');
});

if (require.main === module) {
    server.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on port ${PORT}`);
    });
}

module.exports = server;
