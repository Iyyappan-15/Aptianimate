import '../pages/AssessmentEntry.css';
import { motion } from 'framer-motion';

function CompanyLogo({name}) {
  return <img src={'/company-logos/'+name+'.svg'} alt="" width="144" height="56"
    style={{display:'block',objectFit:'contain',margin:'0 auto 16px',padding:'8px 12px',borderRadius:6,background:'#fff'}}/>;
}

export default function MockTestsView({ navigate }) {
  return (
    <div style={{ animation: 'fadeIn 0.5s ease', margin: '40px 0', textAlign: 'center' }}>
      <div className="section-header">
        <div className="section-title">Assessment Mock Tests</div>
      </div>
      <p style={{ color: 'var(--muted)', marginBottom: '32px', maxWidth: '600px', margin: '0 auto 32px' }}>
        Practice with full-length timed mock tests. Get detailed analytics, topic-wise breakdown, and evaluate your readiness for top product and service-based companies.
      </p>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        maxWidth: '1180px',
        margin: '0 auto',
        padding: '0 12px'
      }}>
        <motion.div 
          whileHover={{ translateY: -4 }}
          onClick={() => navigate('mock-test')}
          className="category-card"
          style={{ '--accent-color': '#8b5cf6', padding: '32px 20px', textAlign: 'center', border: '2px solid #8b5cf6', cursor: 'pointer' }}
        >
          <div style={{ fontSize: '3rem', marginBottom: '16px' }}>⏱️</div>
          <h3 style={{ margin: '0 0 12px 0', color: 'var(--text)' }}>Standard Full Mock</h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            60 Questions • 60 Minutes
            <br />
            Quant, Logical, Verbal, Tech
          </p>
        </motion.div>

        <motion.div 
          whileHover={{ translateY: -4 }}
          onClick={() => navigate('tcs-ninja-mock')}
          className="category-card"
          style={{ '--accent-color': '#10b981', padding: '32px 20px', textAlign: 'center', border: '1px solid var(--border)', cursor: 'pointer' }}
        >
          <CompanyLogo name="tcs"/>
          <h3 style={{ margin: '0 0 12px 0', color: 'var(--text)' }}>TCS Mock Test</h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            Company Specific<br />
            Part 1 & 2
          </p>
        </motion.div>

        <motion.div 
          whileHover={{ translateY: -4 }}
          onClick={() => navigate('hexaware-mock')}
          className="category-card"
          style={{ '--accent-color': '#f59e0b', padding: '32px 20px', textAlign: 'center', border: '1px solid var(--border)', cursor: 'pointer' }}
        >
          <CompanyLogo name="hexaware"/>
          <h3 style={{ margin: '0 0 12px 0', color: 'var(--text)' }}>Hexaware Mock Test</h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            Company Specific<br />
            Part 1 & 2
          </p>
        </motion.div>

        {<button className="category-card" style={{padding:24,color:'var(--text)',textAlign:'center'}} onClick={()=>navigate('infosys-mock')}>
          <CompanyLogo name="infosys"/><h3>Infosys Mock Test</h3><p>Aptitude and coding practice</p>
        </button>}
        <button className="resume-entry" onClick={() => navigate('resume-interview')}>
          <img src="/animations/interview-robot-preview.png" alt="" width="76" height="76" />
          <span>
            <strong>AI Resume Interview</strong>
            <small>Practice questions about your resume and target role. Answer by voice or text.</small>
          </span>
          <span className="resume-entry-action">Set up interview →</span>
        </button>
      </div>
    </div>
  );
}
