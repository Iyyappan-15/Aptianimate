import { codingEnabled } from '../services/hexawareCoding';
import { setGoal } from '../utils/localStorage';
import { MOCK_TEST_CONFIG } from '../config/mockTestConfig';
import './HexawareCoding.css';
import './AssessmentEntry.css';

export default function TcsNinjaMockLanding({ navigate }) {
  const { aptitude, technical } = MOCK_TEST_CONFIG.TCS;
  return (
    <main className="hx-room tcs-entry">
      <button className="hx-link" onClick={() => { setGoal('Mock Tests'); navigate(''); }}>← Back to Mock Tests</button>
      <header className="hx-hero">
        <img className="tcs-brand" src="/company-logos/tcs.svg" alt="Tata Consultancy Services" />
        <h1>TCS mock test</h1>
        <p>Prepare for TCS with an independent, timed practice assessment. Choose your round below.</p>
      </header>
      <div className="hx-options">
        <section className="hx-panel">
          <small>Multiple choice</small>
          <h2>Aptitude &amp; technical</h2>
          <p>Practice quantitative, logical and verbal reasoning, followed by a technical section.</p>
          <strong>{aptitude.questions + technical.questions} questions · {(aptitude.duration + technical.duration) / 60} minutes</strong>
          <button className="hx-primary" onClick={() => navigate('tcs-ninja-mock/aptitude')}>Start aptitude test →</button>
        </section>
        {codingEnabled && <section className="hx-panel">
          <small>Programming</small>
          <h2>NQT coding practice</h2>
          <p>Solve a random selection from 20 topics in Python, Java or C++. Run examples before submitting your code.</p>
          <strong>3–4 problems · 45 minutes</strong>
          <button className="hx-primary" onClick={() => navigate('tcs-nqt/coding')}>Open coding practice →</button>
        </section>}
      </div>
    </main>
  );
}
