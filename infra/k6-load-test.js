import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 250 },
    { duration: '2m', target: 1000 },
    { duration: '2m', target: 1000 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<400'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const syllabus = http.get(`${BASE_URL}/api/syllabus`);
  check(syllabus, { 'syllabus 200': (r) => r.status === 200 });

  const questions = http.get(`${BASE_URL}/api/questions`);
  check(questions, { 'questions 200': (r) => r.status === 200 });

  sleep(1);
}
