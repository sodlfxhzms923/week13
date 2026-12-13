const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { chromium, expect } = require('@playwright/test');

const server = require('../server');
const { getExperiment } = require('../src/experiment');

const personas = require('../data/personas.json');
const feedback = require('../data/feedback.json');

const root = path.join(__dirname, '..');

function getArg(name, fallback) {
    const arg = process.argv.find(
        value => value.startsWith(`--${name}=`)
    );

    return arg
        ? arg.slice(name.length + 3)
        : fallback;
}

const mode = getArg('mode', 'simulation');
const day = Number(getArg('day', '1'));

function participates(persona) {
    if (persona.frequency === 'daily') {
        return true;
    }

    if (persona.frequency === 'regular') {
        return [1, 3, 5, 7, 8, 10, 12, 14]
            .includes(day);
    }

    return [1, 7, 8, 14].includes(day);
}

async function runPersona(browser, baseURL, persona) {
    const context = await browser.newContext();
    const page = await context.newPage();

    page.setDefaultTimeout(5000);

    const experiment = getExperiment(persona.id);

    const core = [];
    const extras = [];

    let created = 0;
    let priorityPosition = null;
    let feedbackSubmitted = false;

    function row(title) {
        return page.locator('.task').filter({
            has: page.getByText(title, { exact: true })
        });
    }

    async function connect() {
        await page.goto(baseURL);

        await expect(page.locator('#variant'))
            .toHaveText(/Variant [AB]/);

        await page.locator('#userId').fill(persona.id);
        await page.locator('#loadButton').click();

        await page.waitForFunction(
            id => currentUser === id && !busy,
            persona.id
        );

        await expect(page.locator('#variant'))
            .toHaveText(`Variant ${experiment.variant}`);

        if (experiment.variant === 'B') {
            await expect(page.locator('#dashboard'))
                .toBeVisible();
        } else {
            await expect(page.locator('#dashboard'))
                .toBeHidden();
        }
    }

    async function submit(action, endpoint = '/api/tasks') {
        const [response] = await Promise.all([
            page.waitForResponse(res =>
                res.request().method() === 'POST' &&
                new URL(res.url()).pathname === endpoint
            ),
            action()
        ]);

        await page.waitForFunction(() => !busy);

        return response;
    }

    async function add(title, priority = 'normal') {
        await page.locator('#title').fill(title);
        await page.locator('#priority').selectOption(priority);

        const response = await submit(
            () => page.locator('#addButton').click()
        );

        if (response.ok()) {
            created++;
        }

        expect(response.ok()).toBe(true);

        await expect(row(title)).toHaveCount(1);
        await expect(row(title).locator('select'))
            .toHaveValue(priority);
    }

    async function setPriority(title, priority) {
        const response = await submit(() =>
            row(title).locator('select').selectOption(priority)
        );

        expect(response.ok()).toBe(true);

        await expect(row(title).locator('select'))
            .toHaveValue(priority);
    }

    async function toggle(title, completed) {
        const response = await submit(() =>
            row(title).getByRole('button', {
                name: completed ? '완료' : '완료 취소',
                exact: true
            }).click()
        );

        expect(response.ok()).toBe(true);

        await expect(row(title).getByRole('button', {
            name: completed ? '완료 취소' : '완료',
            exact: true
        })).toBeVisible();
    }

    async function remove(title) {
        const response = await submit(() =>
            row(title).getByRole('button', {
                name: '삭제',
                exact: true
            }).click()
        );

        expect(response.ok()).toBe(true);

        await expect(row(title)).toHaveCount(0);
    }

    async function invalidInput() {
        await page.locator('#title').fill('');

        const response = await submit(
            () => page.locator('#addButton').click()
        );

        expect(response.status()).toBe(400);

        await expect(page.locator('#message'))
            .toHaveText('Invalid task title');
    }

    async function measure(target, scenario, action) {
        const started = performance.now();

        let success = true;
        let error = null;

        try {
            await action();
        } catch (err) {
            success = false;
            error = err.message.slice(0, 1000);
        }

        const record = {
            scenario,
            success,
            durationMs: Math.round(
                performance.now() - started
            ),
            error
        };

        target.push(record);

        console.log(
            persona.id,
            experiment.variant,
            scenario,
            success ? 'PASS' : 'FAIL',
            `${record.durationMs}ms`
        );

        return success;
    }

    try {
        await connect();

        const normalTask = `${persona.id} 일반 일정`;
        const importantTask = `${persona.id} 중요 일정`;

        // 동일한 공통 시나리오로 A/B 비교

        await measure(core, 'S01-add', async () => {
            await add(normalTask);
            await add(importantTask);
        });

        await measure(core, 'S02-priority', async () => {
            await setPriority(importantTask, 'high');
        });

        await measure(core, 'S03-inspect', async () => {
            await expect(row(normalTask)).toBeVisible();
            await expect(row(importantTask)).toBeVisible();

            await expect(
                row(importantTask).locator('select')
            ).toHaveValue('high');

            const titles = await page
                .locator('.task > p')
                .allTextContents();

            priorityPosition =
                titles.indexOf(importantTask) + 1;
        });

        await measure(core, 'S04-complete', async () => {
            await toggle(importantTask, true);
        });

        await measure(core, 'S05-remove', async () => {
            await remove(normalTask);
        });

        // 페르소나별 서로 다른 추가 행동

        const extraTasks = [];

        for (let i = 3; i <= persona.dailyTaskTarget; i++) {
            const title = `${persona.id} 추가 일정 ${i}`;

            const priority = i % 3 === 0
                ? 'high'
                : i % 3 === 1
                    ? 'normal'
                    : 'low';

            const success = await measure(
                extras,
                `extra-add-${i}`,
                () => add(title, priority)
            );

            if (success) {
                extraTasks.push(title);
            }
        }

        await measure(extras, 'persona-specific-behavior',
            async () => {
                switch (persona.id) {
                    case 'U01':
                        for (const title of extraTasks) {
                            await setPriority(title, 'high');
                        }
                        break;

                    case 'U02':
                        for (const title of extraTasks) {
                            await toggle(title, true);
                        }
                        break;

                    case 'U03':
                        await invalidInput();
                        await toggle(importantTask, false);
                        await toggle(importantTask, true);
                        break;

                    case 'U04':
                        await expect(
                            row(importantTask)
                        ).toBeVisible();
                        break;

                    case 'U05':
                        await expect(
                            page.locator('#dashboard')
                        ).toBeVisible();

                        await expect(
                            page.locator('#progress')
                        ).toBeVisible();
                        break;

                    case 'U06':
                        await setPriority(importantTask, 'low');
                        await setPriority(importantTask, 'high');
                        await toggle(importantTask, false);
                        await toggle(importantTask, true);
                        break;

                    case 'U07':
                        await expect(
                            page.locator('.task')
                        ).toHaveCount(1);
                        break;

                    case 'U08':
                        await invalidInput();
                        await toggle(importantTask, false);
                        await toggle(importantTask, true);
                        break;

                    case 'U09':
                        for (const title of extraTasks) {
                            await toggle(title, true);
                        }

                        await expect(
                            page.locator('#completionRate')
                        ).toBeVisible();
                        break;

                    case 'U10':
                        await connect();

                        await expect(
                            row(importantTask)
                        ).toBeVisible();
                        break;
                }
            }
        );

        // 첫날 기존 LLM 피드백의 실제 제출 기능 검증

        if (day === 1) {
            const review = feedback.find(
                item => item.userId === persona.id
            );

            feedbackSubmitted = await measure(
                extras,
                'S06-feedback',
                async () => {
                    if (!review ||
                        review.variant !== experiment.variant) {
                        throw new Error(
                            'Feedback variant mismatch'
                        );
                    }

                    await page.locator('#rating')
                        .selectOption(String(review.rating));

                    await page.locator('#reuse')
                        .selectOption(String(review.reuse));

                    await page.locator('#comment')
                        .fill(review.comment);

                    const response = await submit(
                        () => page.locator('#feedbackButton')
                            .click(),
                        '/api/feedback'
                    );

                    expect(response.status()).toBe(201);

                    await expect(
                        page.locator('#feedbackMessage')
                    ).toHaveText('피드백 제출 완료');
                }
            );
        }

        const response = await page.request.get(
            `${baseURL}/api/tasks?userId=${persona.id}`
        );

        expect(response.ok()).toBe(true);

        const state = await response.json();

        return {
            userId: persona.id,
            persona: persona.name,
            variant: experiment.variant,
            source: 'automated-persona-browser-test',
            core,
            extras,
            createdTasks: created,
            completedTasks: state.statistics.completed,
            remainingTasks: state.statistics.total,
            priorityPosition,
            feedbackSubmitted
        };

    } finally {
        await context.close();
    }
}

async function main() {
    if (!['simulation', 'live'].includes(mode)) {
        throw new Error('Invalid experiment mode');
    }

    if (!Number.isInteger(day) || day < 1 || day > 14) {
        throw new Error('Day must be between 1 and 14');
    }

    const selected = personas.filter(participates);

    for (const persona of selected) {
        const experiment = getExperiment(persona.id);

        if (!experiment.experimentActive ||
            !experiment.flags.FEEDBACK_ENABLED) {
            throw new Error('Required feature flags disabled');
        }
    }

    const date = new Date(Date.now() + 9 * 3600000)
        .toISOString().slice(0, 10);

    const directory = path.join(root, 'data', mode);

    const filename = mode === 'simulation'
        ? `day-${String(day).padStart(2, '0')}.json`
        : `${date}.json`;

    const output = path.join(directory, filename);

    if (mode === 'live' && fs.existsSync(output)) {
        console.log('Live experiment already recorded:', date);
        return;
    }

    await new Promise(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const baseURL =
        `http://127.0.0.1:${server.address().port}`;

    let browser;

    try {
        browser = await chromium.launch({
            headless: true
        });

        const results = [];

        for (const persona of selected) {
            results.push(
                await runPersona(browser, baseURL, persona)
            );
        }

        const data = {
            experimentId: 'task-planner-ui-v1',
            mode,
            day,
            executionDateKST: date,
            executedAt: new Date().toISOString(),
            participantCount: results.length,
            flags: getExperiment('U01').flags,
            results
        };

        fs.mkdirSync(directory, { recursive: true });

        fs.writeFileSync(
            output,
            JSON.stringify(data, null, 2) + '\n',
            { flag: mode === 'live' ? 'wx' : 'w' }
        );

        console.log('Experiment data saved:', output);

    } finally {
        if (browser) {
            await browser.close();
        }

        await new Promise(resolve => server.close(resolve));
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
