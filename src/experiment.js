const crypto = require('node:crypto');

const EXPERIMENT_ID = 'task-planner-ui-v1';

function hash(userId) {
    return crypto
        .createHash('sha256')
        .update(`${EXPERIMENT_ID}:${userId}`)
        .digest('hex');
}

const cohort = Array.from(
    { length: 10 },
    (_, i) => `U${String(i + 1).padStart(2, '0')}`
).sort((a, b) => hash(a).localeCompare(hash(b)));

function isEnabled(value) {
    return String(value ?? 'true').toLowerCase() === 'true';
}

function getFlags(env = process.env) {
    return {
        AB_TEST_ENABLED: isEnabled(env.AB_TEST_ENABLED),
        DASHBOARD_ENABLED: isEnabled(env.DASHBOARD_ENABLED),
        FEEDBACK_ENABLED: isEnabled(env.FEEDBACK_ENABLED)
    };
}

function assignVariant(userId) {
    const index = cohort.indexOf(userId);

    if (index !== -1) {
        return index < 5 ? 'A' : 'B';
    }

    const bucket = parseInt(hash(userId).slice(0, 8), 16) % 100;

    return bucket < 50 ? 'A' : 'B';
}

function getExperiment(userId, env = process.env) {
    const flags = getFlags(env);
    const assignedVariant = assignVariant(userId);

    const experimentActive =
        flags.AB_TEST_ENABLED &&
        flags.DASHBOARD_ENABLED;

    return {
        experimentId: EXPERIMENT_ID,
        assignedVariant,
        variant: experimentActive
            ? assignedVariant
            : 'A',
        experimentActive,
        flags
    };
}

module.exports = {
    getFlags,
    assignVariant,
    getExperiment
};
