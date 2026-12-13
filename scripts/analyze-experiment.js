const fs = require('node:fs');
const path = require('node:path');

const personas = require('../data/personas.json');
const feedback = require('../data/feedback.json');
const { assignVariant } = require('../src/experiment');

const root = path.join(__dirname, '..');

const mode = process.argv.includes('--mode=live')
    ? 'live'
    : 'simulation';

const dataDir = path.join(root, 'data', mode);
const reportDir = path.join(root, 'reports', mode);

function average(values) {
    if (values.length === 0) return null;

    return values.reduce((sum, value) => sum + value, 0)
        / values.length;
}

function percent(numerator, denominator) {
    return denominator === 0
        ? null
        : numerator / denominator * 100;
}

function format(value, suffix = '') {
    return value === null
        ? 'N/A'
        : value.toFixed(2) + suffix;
}

function readRecords() {
    if (!fs.existsSync(dataDir)) {
        return [];
    }

    const records = fs.readdirSync(dataDir)
        .filter(file => file.endsWith('.json'))
        .map(file => JSON.parse(
            fs.readFileSync(
                path.join(dataDir, file), 'utf8'
            )
        ))
        .sort((a, b) => a.day - b.day);

    const days = new Set();

    for (const record of records) {
        if (record.mode !== mode ||
            record.experimentId !== 'task-planner-ui-v1' ||
            !Number.isInteger(record.day) ||
            record.day < 1 ||
            record.day > 14 ||
            days.has(record.day)) {
            throw new Error('Invalid or duplicate experiment record');
        }

        days.add(record.day);

        if (!Array.isArray(record.results) ||
            record.results.length !== record.participantCount) {
            throw new Error('Invalid participant records');
        }

        const users = new Set();

        for (const result of record.results) {
            if (users.has(result.userId) ||
                !personas.some(p => p.id === result.userId) ||
                result.variant !== assignVariant(result.userId)) {
                throw new Error('Invalid user or variant assignment');
            }

            users.add(result.userId);
        }
    }

    return records;
}

function calculate(records, variant) {
    const sessions = records.flatMap(
        record => record.results
    ).filter(
        result => result.variant === variant
    );

    const scenarios = sessions.flatMap(
        session => session.core
    );

    const successful = scenarios.filter(
        scenario => scenario.success
    );

    const failed = scenarios.filter(
        scenario => !scenario.success
    );

    const extraScenarios = sessions.flatMap(
        session => session.extras
    );

    const created = sessions.reduce(
        (sum, session) => sum + session.createdTasks, 0
    );

    const completed = sessions.reduce(
        (sum, session) => sum + session.completedTasks, 0
    );

    const reviews = feedback.filter(
        item => item.variant === variant
    );

    const positions = sessions
        .map(session => session.priorityPosition)
        .filter(value => Number.isInteger(value) && value > 0);

    return {
        users: new Set(
            sessions.map(session => session.userId)
        ).size,

        sessions: sessions.length,
        attempts: scenarios.length,
        successes: successful.length,
        failures: failed.length,

        successRate: percent(
            successful.length, scenarios.length
        ),

        errorRate: percent(
            failed.length, scenarios.length
        ),

        averageDuration: average(
            scenarios.map(scenario => scenario.durationMs)
        ),

        extraAttempts: extraScenarios.length,

        extraSuccessRate: percent(
            extraScenarios.filter(s => s.success).length,
            extraScenarios.length
        ),

        createdTasks: created,
        completedTasks: completed,

        completionRate: percent(completed, created),

        averagePriorityPosition: average(positions),

        feedbackCount: reviews.length,

        feedbackSubmitted: sessions.filter(
            session => session.feedbackSubmitted
        ).length,

        satisfaction: average(
            reviews.map(review => review.rating)
        ),

        easeOfUse: average(
            reviews.map(review => review.easeOfUse)
        ),

        readability: average(
            reviews.map(review => review.readability)
        ),

        efficiency: average(
            reviews.map(review => review.efficiency)
        ),

        reuseRate: percent(
            reviews.filter(review => review.reuse).length,
            reviews.length
        )
    };
}

function compare(a, b) {
    if (a === null || b === null) {
        return null;
    }

    return b - a;
}

function makeTable(a, b) {
    return [
        '| 지표 | Variant A | Variant B | B - A |',
        '|---|---:|---:|---:|',
        `| 참여 사용자 | ${a.users} | ${b.users} | ${b.users - a.users} |`,
        `| 사용자 세션 | ${a.sessions} | ${b.sessions} | ${b.sessions - a.sessions} |`,
        `| 공통 작업 시도 | ${a.attempts} | ${b.attempts} | ${b.attempts - a.attempts} |`,
        `| 공통 작업 성공 | ${a.successes} | ${b.successes} | ${b.successes - a.successes} |`,
        `| 작업 성공률 | ${format(a.successRate, '%')} | ${format(b.successRate, '%')} | ${format(compare(a.successRate, b.successRate), '%p')} |`,
        `| 오류 발생률 | ${format(a.errorRate, '%')} | ${format(b.errorRate, '%')} | ${format(compare(a.errorRate, b.errorRate), '%p')} |`,
        `| 평균 작업 시간 | ${format(a.averageDuration, 'ms')} | ${format(b.averageDuration, 'ms')} | ${format(compare(a.averageDuration, b.averageDuration), 'ms')} |`,
        `| 일정 생성 수 | ${a.createdTasks} | ${b.createdTasks} | ${b.createdTasks - a.createdTasks} |`,
        `| 일정 완료 수 | ${a.completedTasks} | ${b.completedTasks} | ${b.completedTasks - a.completedTasks} |`,
        `| 일정 완료율 | ${format(a.completionRate, '%')} | ${format(b.completionRate, '%')} | ${format(compare(a.completionRate, b.completionRate), '%p')} |`,
        `| 중요 일정 표시 순서 | ${format(a.averagePriorityPosition)} | ${format(b.averagePriorityPosition)} | ${format(compare(a.averagePriorityPosition, b.averagePriorityPosition))} |`,
        `| 추가 행동 성공률 | ${format(a.extraSuccessRate, '%')} | ${format(b.extraSuccessRate, '%')} | ${format(compare(a.extraSuccessRate, b.extraSuccessRate), '%p')} |`,
        `| LLM 피드백 수 | ${a.feedbackCount} | ${b.feedbackCount} | ${b.feedbackCount - a.feedbackCount} |`,
        `| 피드백 API 제출 성공 | ${a.feedbackSubmitted} | ${b.feedbackSubmitted} | ${b.feedbackSubmitted - a.feedbackSubmitted} |`,
        `| 평균 만족도 | ${format(a.satisfaction)} | ${format(b.satisfaction)} | ${format(compare(a.satisfaction, b.satisfaction))} |`,
        `| 사용 편의성 | ${format(a.easeOfUse)} | ${format(b.easeOfUse)} | ${format(compare(a.easeOfUse, b.easeOfUse))} |`,
        `| 가독성 | ${format(a.readability)} | ${format(b.readability)} | ${format(compare(a.readability, b.readability))} |`,
        `| 효율성 | ${format(a.efficiency)} | ${format(b.efficiency)} | ${format(compare(a.efficiency, b.efficiency))} |`,
        `| 재사용 의향 | ${format(a.reuseRate, '%')} | ${format(b.reuseRate, '%')} | ${format(compare(a.reuseRate, b.reuseRate), '%p')} |`
    ].join('\n');
}

function expectedParticipants(day) {
    return personas.filter(persona => {
        if (persona.frequency === 'daily') {
            return true;
        }

        if (persona.frequency === 'regular') {
            return [1, 3, 5, 7, 8, 10, 12, 14]
                .includes(day);
        }

        return [1, 7, 8, 14].includes(day);
    }).map(persona => persona.id).sort();
}

function verifyPeriod(records, first, last) {
    const issues = [];

    const expectedScenarios = [
        'S01-add',
        'S02-priority',
        'S03-inspect',
        'S04-complete',
        'S05-remove'
    ].sort().join(',');

    for (let day = first; day <= last; day++) {
        const record = records.find(r => r.day === day);

        if (!record) {
            issues.push(`Day ${day}: 데이터 없음`);
            continue;
        }

        const actual = record.results
            .map(result => result.userId)
            .sort().join(',');

        const expected = expectedParticipants(day)
            .join(',');

        if (actual !== expected) {
            issues.push(`Day ${day}: 참여 사용자 불일치`);
        }

        if (!record.flags ||
            !record.flags.AB_TEST_ENABLED ||
            !record.flags.DASHBOARD_ENABLED ||
            !record.flags.FEEDBACK_ENABLED) {
            issues.push(`Day ${day}: Feature Flag 비활성화`);
        }

        for (const result of record.results) {
            const core = result.core || [];

            const scenarios = core
                .map(item => item.scenario)
                .sort().join(',');

            if (scenarios !== expectedScenarios ||
                core.some(item =>
                    typeof item.success !== 'boolean' ||
                    !Number.isFinite(item.durationMs) ||
                    item.durationMs < 0
                )) {
                issues.push(
                    `Day ${day}: ${result.userId} 공통 시나리오 오류`
                );
            }

            if (day === 1 && !result.feedbackSubmitted) {
                issues.push(
                    `Day 1: ${result.userId} 피드백 제출 실패`
                );
            }
        }
    }

    if (mode === 'live') {
        for (let day = first + 1; day <= last; day++) {
            const previous = records.find(r => r.day === day - 1);
            const current = records.find(r => r.day === day);

            if (previous && current) {
                const difference =
                    Date.parse(current.executionDateKST) -
                    Date.parse(previous.executionDateKST);

                if (difference !== 86400000) {
                    issues.push(
                        `Day ${day}: 실제 운영 날짜 불연속`
                    );
                }
            }
        }
    }

    return issues;
}

function decide(a, b, issues) {
    const feedbackUsers = new Set(
        feedback.map(review => review.userId)
    );

    const validFeedback =
        feedback.length === 10 &&
        feedbackUsers.size === 10 &&
        feedback.every(review =>
            personas.some(p => p.id === review.userId) &&
            review.variant === assignVariant(review.userId) &&
            Number.isInteger(review.rating) &&
            review.rating >= 1 &&
            review.rating <= 5
        );

    if (issues.length > 0 ||
        !validFeedback ||
        a.users !== 5 ||
        b.users !== 5 ||
        a.successRate === null ||
        b.successRate === null ||
        a.satisfaction === null ||
        b.satisfaction === null) {
        return {
            result: 'PENDING',
            reason: '실험 기간 또는 필수 데이터가 부족하다.'
        };
    }

    const successDifference = b.successRate - a.successRate;

    const checks = {
        successRateImproved: successDifference >= 5,
        satisfactionMaintained:
            b.satisfaction >= a.satisfaction,
        errorRateNotIncreased:
            b.errorRate <= a.errorRate
    };

    const passed = Object.values(checks).every(Boolean);

    return {
        result: passed ? 'PERSEVERE' : 'PIVOT',
        reason: passed
            ? '사전에 설정한 성공 기준을 모두 충족하였다.'
            : '사전에 설정한 성공 기준을 모두 충족하지 못하였다.',
        checks
    };
}

function makeReport(title, records, first, last, final) {
    const selected = records.filter(
        record => record.day >= first && record.day <= last
    );

    const a = calculate(selected, 'A');
    const b = calculate(selected, 'B');

    const issues = verifyPeriod(selected, first, last);

    const decision = final
        ? decide(a, b, issues)
        : null;

    const lines = [
        `# ${title}`,
        '',
        `- 실험 ID: task-planner-ui-v1`,
        `- 데이터 유형: ${mode}`,
        `- 분석 기간: Day ${first} ~ Day ${last}`,
        `- 수집 일수: ${selected.length}/${last - first + 1}`,
        `- 생성 시각: ${new Date().toISOString()}`,
        '',
        '## 1. 핵심 지표 비교',
        '',
        makeTable(a, b),
        '',
        '## 2. 데이터 완전성',
        '',
        ...(issues.length
            ? issues.map(issue => `- ${issue}`)
            : ['- 예정된 사용자 세션과 공통 작업 기록이 존재함']),
        '',
        '## 3. 분석 기준 및 제한 사항',
        '',
        '- 작업 성공률과 오류율은 공통 시나리오만 사용한다.',
        '- 추가 행동 지표는 별도로 집계한다.',
        '- 작업 시간은 실패를 포함한 브라우저 자동화 시간이다.',
        '- 일정 완료율은 생성한 일정 대비 최종 완료된 일정의 비율이다.',
        '- 중요 일정 표시 순서는 낮을수록 상단에 위치한다.',
        '- 만족도 및 재사용 의향은 기존 LLM 평가 10건을 사용한다.',
        '- 동일한 피드백을 새로운 주간 응답으로 중복 계산하지 않는다.',
        '- 반복 사용자 세션은 독립적인 신규 사용자로 간주하지 않는다.',
        '- 시뮬레이션 결과는 실제 14일 운영 결과가 아니다.',
        '- 소규모 모의 사용자 실험이므로 인과관계는 입증하지 못한다.'
    ];

    if (decision) {
        lines.push(
            '',
            '## 4. 최종 의사결정',
            '',
            `- 판정: ${decision.result}`,
            `- 근거: ${decision.reason}`,
            ''
        );

        if (decision.checks) {
            const checks = decision.checks;

            lines.push(
                `- 성공률 5%p 이상 개선: ${checks.successRateImproved ? '충족' : '미충족'}`,
                `- 만족도 유지 또는 개선: ${checks.satisfactionMaintained ? '충족' : '미충족'}`,
                `- 오류율 증가 없음: ${checks.errorRateNotIncreased ? '충족' : '미충족'}`
            );
        }

        const week1 = records.filter(r => r.day <= 7);
        const week2 = records.filter(r => r.day >= 8);

        lines.push(
            '',
            '## 5. 주차별 지표 변화',
            '',
            '| 그룹 | 1주차 성공률 | 2주차 성공률 | 변화 |',
            '|---|---:|---:|---:|'
        );

        for (const variant of ['A', 'B']) {
            const firstWeek = calculate(week1, variant);
            const secondWeek = calculate(week2, variant);

            lines.push(
                `| ${variant} | ${format(firstWeek.successRate, '%')} | ${format(secondWeek.successRate, '%')} | ${format(compare(firstWeek.successRate, secondWeek.successRate), '%p')} |`
            );
        }
    }

    return lines.join('\n') + '\n';
}

function main() {
    const records = readRecords();

    fs.mkdirSync(reportDir, { recursive: true });

    const reports = [
        {
            file: 'week-1.md',
            title: '1주차 A/B 테스트 보고서',
            first: 1,
            last: 7,
            final: false
        },
        {
            file: 'week-2.md',
            title: '2주차 A/B 테스트 보고서',
            first: 8,
            last: 14,
            final: false
        },
        {
            file: 'final.md',
            title: '최종 A/B 테스트 분석 보고서',
            first: 1,
            last: 14,
            final: true
        }
    ];

    for (const report of reports) {
        const output = path.join(reportDir, report.file);

        fs.writeFileSync(
            output,
            makeReport(
                report.title,
                records,
                report.first,
                report.last,
                report.final
            )
        );

        console.log('Report generated:', output);
    }
}

main();
