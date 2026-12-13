const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
    getFlags,
    assignVariant,
    getExperiment
} = require('../src/experiment');

test('Feature flags are enabled by default', () => {
    assert.deepEqual(getFlags({}), {
        AB_TEST_ENABLED: true,
        DASHBOARD_ENABLED: true,
        FEEDBACK_ENABLED: true
    });
});

test('Ten personas are evenly assigned', () => {
    const count = { A: 0, B: 0 };

    for (let i = 1; i <= 10; i++) {
        const userId =
            `U${String(i).padStart(2, '0')}`;

        count[assignVariant(userId)]++;
    }

    assert.deepEqual(count, { A: 5, B: 5 });

    console.log('Persona distribution:', count);
});

test('User assignment remains consistent', () => {
    for (let i = 1; i <= 10; i++) {
        const userId =
            `U${String(i).padStart(2, '0')}`;

        const variant = assignVariant(userId);

        for (let j = 0; j < 100; j++) {
            assert.equal(
                assignVariant(userId), variant
            );
        }
    }
});

test('Disabling AB test forces Variant A', () => {
    for (let i = 1; i <= 10; i++) {
        const userId =
            `U${String(i).padStart(2, '0')}`;

        const result = getExperiment(userId, {
            AB_TEST_ENABLED: 'false'
        });

        assert.equal(result.variant, 'A');
        assert.equal(result.experimentActive, false);
    }
});

test('Disabling dashboard forces Variant A', () => {
    const result = getExperiment('U01', {
        DASHBOARD_ENABLED: 'false'
    });

    assert.equal(result.variant, 'A');
    assert.equal(result.experimentActive, false);
});

test('Feedback can be disabled independently', () => {
    const result = getExperiment('U01', {
        FEEDBACK_ENABLED: 'false'
    });

    assert.equal(
        result.flags.FEEDBACK_ENABLED,
        false
    );

    assert.equal(result.experimentActive, true);
});
