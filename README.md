# Week 13 - Task Planner AB Experiment

## 1. 프로젝트 개요

사용자 시나리오를 기반으로 할 일 관리 서비스를
구현하고, LLM 기반 모의 사용자 10명의 피드백과
Feature Flag 기반 A/B 테스트를 통해 개선 방향을 분석한다.

## 2. 주요 기능

- 할 일 등록, 삭제 및 완료 처리
- 우선순위 설정
- 사용자별 일정 관리
- Feature Flag 기반 인터페이스 제어
- 사용자별 A/B 그룹 고정 배정
- 사용자 피드백 수집

## 3. A/B 테스트

Variant A는 기존 목록형 인터페이스이며,
Variant B는 진행률 시각화 및 우선순위별 정렬을
제공하는 대시보드형 인터페이스이다.

10명의 LLM 페르소나를 5명씩 배정하여
서로 다른 행동 패턴으로 실험을 수행한다.

## 4. LLM 사용자 평가

서로 다른 이용 목적과 행동 특성을 가진
10명의 모의 사용자 평가를 수집하였다.

| 평가 지표 | Variant A | Variant B |
|---|---:|---:|
| 사용자 수 | 5 | 5 |
| 평균 만족도 | 3.4 | 3.6 |
| 사용 편의성 | 4.2 | 3.8 |
| 가독성 | 3.8 | 4.6 |
| 효율성 | 3.2 | 3.6 |
| 재사용 의향 | 60% | 80% |

위 수치는 LLM 기반 모의 사용자 평가 결과이며
실제 인간 사용자의 평가 결과가 아니다.

## 5. 실험 운영

14일치 가속 시뮬레이션을 통해 사용자 행동을
브라우저 자동화 방식으로 실행한다.

실험 데이터와 실제 날짜별 운영 데이터는
별도의 디렉터리에서 관리한다.

주요 측정 지표는 작업 성공률, 오류율,
작업 소요 시간, 일정 완료율 등이다.

실제 14일 운영과 가속 시뮬레이션은 구분한다.

## 6. 실험 관리 및 자동화

GitHub Issues를 이용하여 실험 백로그를 관리하고,
GitHub Projects를 통해 작업 진행 상황을 관리한다.

GitHub Actions를 이용하여 사용자 행동 실행,
지표 수집 및 주간 보고서 생성을 자동화한다.

## 7. 실험 문서 및 데이터

- [사용자 시나리오](docs/user-scenarios.md)
- [실험 계획서](docs/experiment-plan.md)
- [LLM 평가 프롬프트](docs/llm-evaluation-prompt.md)
- [사용자 페르소나](data/personas.json)
- [사용자 피드백](data/feedback.json)
- [피드백 수집 기록](docs/feedback-collection.md)
- [가속 실험 데이터](data/simulation/)
- [1주차 보고서](reports/simulation/week-1.md)
- [2주차 보고서](reports/simulation/week-2.md)
- [최종 분석 및 의사결정](reports/simulation/final.md)

## 8. GitHub 실험 관리

- [Issues](../../issues)
- [Actions](../../actions)

## 9. 실행 방법

Node.js 22 이상 환경에서 다음 명령어를 실행한다.

    npm install
    npm start

단위 테스트:

    npm test

브라우저 설치:

    npx playwright install chromium

가속 실험 실행:

    npm run experiment -- --mode=simulation --day=1

실험 데이터 분석:

    node scripts/analyze-experiment.js --mode=simulation

## 10. 실험의 한계

본 실험은 LLM 기반 모의 사용자 평가와
자동화된 브라우저 행동 실험을 기반으로 한다.

최종 의사결정은 사전에 정의한 평가 기준과
수집된 실험 데이터를 기반으로 수행한다.
