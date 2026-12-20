import { sessionHeaders } from './privateSession';
import { MOCK_TEST_CONFIG } from '../config/mockTestConfig';
import { technicalService } from './technicalService';

const api = (import.meta.env.VITE_API_URL || 'https://aptianimate-api.onrender.com').replace(/\/$/, '');

async function request(action, payload, userId, signal) {
  const timeout = AbortSignal.timeout(45000);
  const response = await fetch(api + '/api/company-mocks/' + action, {
    method: 'POST', headers: await sessionHeaders(userId), body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    const error = new Error('Could not process this paper.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export function retryCompanyQuestion(payload, userId) {
  return request('review', payload, userId);
}

export async function startCompanyMock(company, userId) {
  const { aptitude, technical, paper, stamp } = await request('start', { company }, userId);
  const config = MOCK_TEST_CONFIG[company];
  const questions = technicalService.assigned(technical);
  if (!paper || !stamp || aptitude.length !== config.aptitude.questions ||
      questions.length !== config.technical.questions || questions.some(q => !q)) {
    throw Error('Incomplete question set. Please reload the page.');
  }
  return {
    ticket: { company, paper, stamp },
    sections: [
      { id: 'aptitude', questions: aptitude, totalSeconds: config.aptitude.duration },
      { id: 'technical', questions, totalSeconds: config.technical.duration },
    ],
  };
}

export async function gradeCompanyMock({ state, ticket }, userId, signal) {
  const answers = Object.fromEntries(state.sections.map(section => [
    section.id, section.questions.map(q => section.answers[q.id] ?? null),
  ]));
  const result = await request('grade', { ...ticket, answers }, userId, signal);
  const sections = state.sections.map(section => {
    const gradedIds = result[section.id];
    if (!Array.isArray(gradedIds)) throw Error('Incomplete grade');
    return { ...section, gradedIds, reviews: result.reviews };
  });
  return { ...state, sections };
}
