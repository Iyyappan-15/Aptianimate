// src/App.jsx
import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useAuth } from './contexts/AuthContext';
import { AnimatePresence, motion } from 'framer-motion';
import { Analytics } from '@vercel/analytics/react';
import logoImg from './assets/logo.png';
import AuthPrompt from './components/AuthPrompt';
import IslandLinks from './components/IslandLinks';
import CampusPlacementView from './components/CampusPlacementView';
import MockTestsView from './components/MockTestsView';
import DailyChallenge from './components/DailyChallenge';
import HomePage from './pages/HomePage';
import SplashScreen from './components/SplashScreen';
import DoodleOverlay from './components/DoodleOverlay';
import UsernameModal from './components/UsernameModal';

import {codingEnabled} from './services/hexawareCoding';

// Lazy-loaded pages
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const PracticePage = lazy(() => import('./pages/PracticePage'));
const NotebookPage = lazy(() => import('./pages/NotebookPage'));
const SavedPage = lazy(() => import('./pages/SavedPage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const TopicPage = lazy(() => import('./pages/TopicPage'));
const AskPage = lazy(() => import('./pages/AskPage'));
const GovtPYQPage = lazy(() => import('./pages/GovtPYQPage'));
const GovtRoadmapPage = lazy(() => import('./pages/GovtRoadmapPage'));
const GovtDailyPracticePage = lazy(() => import('./pages/GovtDailyPracticePage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const MockTestPage = lazy(() => import('./pages/MockTestPage'));
const MockTestResultsPage = lazy(() => import('./pages/MockTestResultsPage'));
const BattlePage = lazy(() => import('./pages/BattlePage'));
const FriendBattlePage = lazy(() => import('./pages/FriendBattlePage'));
const GovtPYQPracticePage = lazy(() => import('./pages/GovtPYQPracticePage'));
const TechnicalInterviewTopicPage = lazy(() => import('./pages/TechnicalInterviewTopicPage'));
const ResumePreparationPage = lazy(() => import('./pages/ResumePreparationPage'));
const TcsNinjaMockLanding = lazy(() => import('./pages/TcsNinjaMockLanding'));
const TcsNinjaAptitudeTest = lazy(() => import('./pages/TcsNinjaAptitudeTest'));
const TcsNinjaAptitudeResults = lazy(() => import('./pages/TcsNinjaAptitudeResults'));

const InfosysCoding = lazy(() => import('./pages/InfosysCoding'));
const HexawareMockLanding = lazy(() => import('./pages/HexawareMockLanding'));
const HexawareCoding = lazy(() => import('./pages/HexawareCoding'));
const HexawareAptitudeTest = lazy(() => import('./pages/HexawareAptitudeTest'));
const HexawareAptitudeResults = lazy(() => import('./pages/HexawareAptitudeResults'));
const StreakLeaderboardPage = lazy(() => import('./pages/StreakLeaderboardPage'));
const ResumeInterviewPage = lazy(() => import('./pages/InterviewMeeting'));

import { signInWithGoogle } from './services/authService';
import { getSystemSettings } from './repositories/adminRepository';
import { useStreak } from './hooks/useAnalytics';
import { getTodayProgress } from './utils/localStorage';
import { getFlameTier, checkNewBadges } from './utils/badgeEngine';
import { getTodayActivity } from './repositories/analyticsRepository';
import StreakDangerBanner from './components/StreakDangerBanner';
import MilestoneModal from './components/MilestoneModal';

// Admin Components (Lazy loaded)
import AdminRoute from './components/admin/AdminRoute';
import AdminLayout from './components/admin/AdminLayout';
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminBugReports = lazy(() => import('./pages/admin/AdminBugReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminProfile = lazy(() => import('./pages/admin/AdminProfile'));

function getActiveRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (hash) return hash === 'home' ? '' : hash;
  const path = window.location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  return !path || path === 'home' ? '' : path;
}


function App() {
  const [route, setRoute] = useState(getActiveRoute);
  const [showSplash, setShowSplash] = useState(() => {
    return !sessionStorage.getItem('splash_seen');
  });
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'light';
  });

  const { user, profile, signOut, loading: authLoading } = useAuth();
  const [systemSettings, setSystemSettings] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loginMessage, setLoginMessage] = useState(null);

  // ── Streak & Milestone Tracking ──
  const { currentStreak: memberStreak } = useStreak();
  const guestProgress = getTodayProgress();
  const streak = user?.id ? memberStreak : (guestProgress.streak?.count || 0);
  const flame = getFlameTier(streak);

  const [todaySolved, setTodaySolved] = useState(0);
  const [unlockedMilestone, setUnlockedMilestone] = useState(null);

  useEffect(() => {
    const updateToday = () => {
      if (user?.id) {
        getTodayActivity(user.id).then(act => setTodaySolved(act.problems_solved || 0)).catch(() => {});
      } else {
        setTodaySolved(getTodayProgress().count || 0);
      }
    };
    updateToday();
    window.addEventListener('streak-updated', updateToday);
    return () => window.removeEventListener('streak-updated', updateToday);
  }, [user?.id, route]);

  useEffect(() => {
    if (streak > 0) {
      const existingBadges = Array.isArray(profile?.badges) ? profile.badges : [];
      const newBadges = checkNewBadges(streak, existingBadges);
      if (newBadges.length > 0) {
        // Only show the milestone popup once per badge (tracked in localStorage with 24h cooldown)
        const shownKey = `milestone_shown_${newBadges[0].name}`;
        const lastShown = parseInt(localStorage.getItem(shownKey) || '0', 10);
        const hoursSince = (Date.now() - lastShown) / 3600000;
        if (hoursSince > 24) {
          setUnlockedMilestone(newBadges[0]);
          localStorage.setItem(shownKey, String(Date.now()));
        }

      }
    }
  }, [streak, user?.id, profile?.badges]);

  useEffect(() => {
    let mounted = true;
    getSystemSettings().then(data => {
      if (mounted && data) {
        setSystemSettings(data);
      }
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleLocationChange = () => {
      setIsMobileMenuOpen(false);
      setRoute(getActiveRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const navigate = useCallback((path) => {
    setIsMobileMenuOpen(false);
    if (path === -1) {
      window.history.back();
    } else {
      const raw = String(path).replace(/^\/+/, '');
      const [pathname, search] = raw.split('?');
      const cleanPath = pathname.replace(/\/+$/, '');
      const clean = (cleanPath === 'home' ? '' : cleanPath) + (search !== undefined ? '?' + search : '');
      window.history.pushState(null, '', '/' + clean);
      setRoute(clean);
      window.scrollTo(0, 0);
    }
  }, []);

  const [examMode,setExamMode]=useState(false);
  useEffect(()=>{
    const change=e=>{setExamMode(e.detail);setIsMobileMenuOpen(false);};
    window.addEventListener('exam-mode',change);
    return ()=>window.removeEventListener('exam-mode',change);
  },[]);
  // Ctrl+K global shortcut → navigate to Ask AI page
  useEffect(() => {
    const handler = (e) => {
      if (!examMode && (e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        navigate('ask');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate,examMode]);

  const handleSplashComplete = useCallback(() => {
    sessionStorage.setItem('splash_seen', 'true');
    setShowSplash(false);
  }, []);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  useEffect(() => {
    const warn = () => alert('Browser storage is full or unavailable. Your latest mistake could not be saved.');
    window.addEventListener('notebook-full', warn);
    return () => window.removeEventListener('notebook-full', warn);
  }, []);

  // Simple Hash Router
  const companyAssessment = /^(tcs-ninja-mock|tcs-nqt|hexaware-mock|infosys-(mock|coding|advanced|foundations))(\/|$)/.test(route);
  const assessmentOwner = (companyAssessment || /^(mock-test|battle|profile|admin)/.test(route)) ? user?.id || 'guest' : undefined;
  let pageComponent;
  let isRouteAdmin = route === 'admin' || route.startsWith('admin/');

  if (['topics','mock-tests','daily-challenge'].includes(route)) {
    pageComponent = <div className="is-destination">
      {route === 'topics' ? <CampusPlacementView navigate={navigate}/> :
        route === 'mock-tests' ? <MockTestsView navigate={navigate}/> : <DailyChallenge/>}
    </div>;
  } else if (route === '') {
    pageComponent = <HomePage navigate={navigate} />;
  } else if (route.startsWith('category/')) {
    const id = route.split('/')[1];
    pageComponent = <CategoryPage categoryId={id} navigate={navigate} />;
  } else if (route.startsWith('practice/')) {
    const id = route.split('/')[1];
    pageComponent = <PracticePage questionId={id} navigate={navigate} />;
  } else if (route.startsWith('topic/') || route.startsWith('topics/')) {
    const clean = route.replace(/^topics\//, 'topic/');
    const parts = clean.split('/');
    const slug = parts[1];
    const name = parts.slice(2).join('/');
    pageComponent = <TopicPage topicSlug={slug} topicName={decodeURIComponent(name || '')} navigate={navigate} />;
  } else if (route === 'interview-topic/resume-preparation') {
    pageComponent = <ResumePreparationPage key={user?.id} owner={user?.id} navigate={navigate} />;
  } else if (route.startsWith('interview-topic/')) {
    const parts = route.split('/');
    const slug = parts[1];
    pageComponent = <TechnicalInterviewTopicPage topicSlug={slug} navigate={navigate} />;
  } else if (route === 'mistakes') {
    pageComponent = authLoading ? null : <NotebookPage key={user?.id || 'guest'} owner={user?.id} navigate={navigate} />;
  } else if (route === 'saved') {
    pageComponent = <SavedPage navigate={navigate} />;
  } else if (route === 'progress') {
    pageComponent = <ProgressPage navigate={navigate} />;
  } else if (codingEnabled && route==='tcs-nqt/coding') {
    pageComponent=<HexawareCoding key="tcs-nqt" navigate={navigate} track="tcs-nqt"/>;
  } else if (codingEnabled && route==='tcs-nqt/results') {
    pageComponent=<HexawareAptitudeResults key="tcs-nqt" navigate={navigate} track="tcs-nqt"/>;
  } else if (route === 'tcs-ninja-mock/results') {
    pageComponent = <TcsNinjaAptitudeResults key={user?.id} navigate={navigate} />;
  } else if (route === 'tcs-ninja-mock/aptitude') {
    pageComponent = <TcsNinjaAptitudeTest key={user?.id} navigate={navigate} />;
  } else if (route === 'tcs-ninja-mock') {
    pageComponent = <TcsNinjaMockLanding navigate={navigate} />;
  } else if (['infosys-coding','infosys-mock','infosys-mock/aptitude'].includes(route)) {
    pageComponent=<InfosysCoding navigate={navigate} assessment={route.endsWith('/aptitude')}/>;
  } else if ((codingEnabled || route==='infosys-mock/results') && /^infosys-(mock|foundations|advanced)\/(coding|results)$/.test(route)) {
    const [track,screen]=route.split('/');
    pageComponent=screen==='coding'?<HexawareCoding key={track} navigate={navigate} track={track}/>:<HexawareAptitudeResults key={track} navigate={navigate} track={track}/>;
  } else if (codingEnabled && route === 'hexaware-mock/coding') {
    pageComponent = <HexawareCoding navigate={navigate} />;
  } else if (route === 'hexaware-mock/results') {
    pageComponent = <HexawareAptitudeResults key={user?.id} navigate={navigate} />;
  } else if (route === 'hexaware-mock/aptitude') {
    pageComponent = <HexawareAptitudeTest key={user?.id} navigate={navigate} />;
  } else if (route === 'hexaware-mock') {
    pageComponent = <HexawareMockLanding navigate={navigate} />;
  } else if (route === 'mock-test') {
    pageComponent = <MockTestPage navigate={navigate} />;
  } else if (route === 'resume-interview') {
    pageComponent = <ResumeInterviewPage key={user?.id} owner={user?.id} navigate={navigate} />;
  } else if (route.startsWith('mock-test/results/')) {
    const id = route.split('/')[2].split('?')[0]; // Strip query params just in case
    pageComponent = <MockTestResultsPage testId={id} navigate={navigate} />;
  } else if (route === 'battle') {
    pageComponent = <BattlePage navigate={navigate} />;
  } else if (route.startsWith('battle/friend')) {
    pageComponent = <FriendBattlePage navigate={navigate} />;
  } else if (route.startsWith('ask')) {
    // Support optional ?q= pre-fill from both clean URL search and legacy hash
    const searchQ = new URLSearchParams(window.location.search).get('q');
    let initialQuery = searchQ || '';
    if (!initialQuery) {
      const rawHash = window.location.hash.replace('#/', '');
      const qIndex = rawHash.indexOf('?q=');
      if (qIndex !== -1) {
        initialQuery = decodeURIComponent(rawHash.slice(qIndex + 3).replace(/\+/g, ' '));
      }
    }
    pageComponent = <AskPage navigate={navigate} initialQuery={initialQuery} />;
  } else if (route === 'govt-pyq') {
    pageComponent = <GovtPYQPage navigate={navigate} />;
  } else if (route.startsWith('govt-pyq-practice/')) {
    const parts = route.split('/');
    // Route: govt-pyq-practice/<examId>/<setId>
    const examId = parts[1];
    const setId  = parts[2];
    pageComponent = <GovtPYQPracticePage examId={examId} setId={setId} navigate={navigate} />;
  } else if (route === 'govt-roadmaps') {
    pageComponent = <GovtRoadmapPage navigate={navigate} />;
  } else if (route === 'govt-daily') {
    pageComponent = <GovtDailyPracticePage navigate={navigate} />;
  } else if (route === 'leaderboard') {
    pageComponent = <StreakLeaderboardPage navigate={navigate} />;
  } else if (route === 'profile') {
    pageComponent = <ProfilePage navigate={navigate} />;
  } else if (route === 'admin') {
    pageComponent = <AdminDashboard />;
  } else if (route === 'admin/users') {
    pageComponent = <AdminUsers />;
  } else if (route === 'admin/bug-reports') {
    pageComponent = <AdminBugReports />;
  } else if (route === 'admin/settings') {
    pageComponent = <AdminSettings />;
  } else if (route === 'admin/profile') {
    pageComponent = <AdminProfile />;
  } else {
    pageComponent = <HomePage navigate={navigate} />;
  }

  if(['resume-interview','interview-topic/resume-preparation'].includes(route) && !user){
    pageComponent=authLoading?null:<AuthPrompt title="Sign in for private interview preparation" message="Your resume and interview belong to your account. Use Google Sign In to continue." />;
  }
  if(profile?.suspended && profile.id===user?.id){
    return <main role="alert" style={{padding:40}}>Account suspended. Contact support. <button onClick={signOut}>Sign out</button></main>;
  }
  const role = profile?.role || 'user';
  const isAdmin = role === 'admin' || role === 'super_admin';

  if (systemSettings?.maintenance_mode && !isRouteAdmin && !isAdmin && !authLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg)', color: 'var(--text)', textAlign: 'center', padding: '20px' }}>
        <h1 style={{ fontSize: '3rem', margin: '0 0 16px 0' }}>🛠️</h1>
        <h2 style={{ margin: '0 0 16px 0', fontSize: '1.8rem', fontWeight: 900 }}>Under Maintenance</h2>
        <p style={{ color: 'var(--muted)', maxWidth: '400px' }}>
          We are currently performing scheduled maintenance on AptiAnimate. We'll be back shortly!
        </p>
        <p style={{ marginTop: '24px', fontSize: '0.9rem', color: 'var(--muted)' }}>
          Need help? Contact <a href={`mailto:${systemSettings?.contact_email}`} style={{ color: 'var(--violet)' }}>{systemSettings?.contact_email}</a>
        </p>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence mode="wait">
        {showSplash ? (
          <SplashScreen key="splash" onComplete={handleSplashComplete} />
        ) : (
          <motion.div 
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8 }}
            className="app-shell"
          >
            {!isRouteAdmin && !examMode && (
              <>
                <StreakDangerBanner
                  streak={streak}
                  todaySolved={todaySolved}
                  streakFreezes={profile?.streak_freeze_count || guestProgress.streakFreezes || 0}
                  onPracticeClick={() => navigate('govt-daily')}
                />
                <nav aria-label="Main" className="navbar app-island">
                  {systemSettings?.announcement_text && (
                    <div style={{ background: 'var(--violet)', color: '#fff', textAlign: 'center', padding: '8px 16px', fontSize: '0.9rem', fontWeight: 'bold' }}>
                      {systemSettings.announcement_text}
                    </div>
                  )}
                  <div className="navbar-inner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="nav-brand" onClick={() => navigate('')}>
                        <img src={logoImg} alt="AptiAnimate Logo" className="nav-logo" />
                        AptiAnimate
                      </div>
                      <button
                        className="nav-streak-pill"
                        onClick={() => { navigate('leaderboard'); setIsMobileMenuOpen(false); }}
                        title={`🔥 ${streak} Day Streak (${flame.label}) · Open Leaderboard`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: `${flame.color}18`,
                          border: `1.5px solid ${flame.color}50`,
                          borderRadius: '100px',
                          padding: '4px 10px',
                          cursor: 'pointer',
                          color: flame.color,
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          boxShadow: flame.glow,
                          transition: 'all 0.2s ease',
                        }}
                      >
                        <span style={{ fontSize: '0.95rem' }}>🔥</span>
                        <span>{streak}</span>
                      </button>
                    </div>

                    <div className="nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button className="mobile-menu-toggle" aria-label="Toggle navigation" aria-controls="main-links" aria-expanded={isMobileMenuOpen} onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
                      {isMobileMenuOpen ? '✖' : '☰'}
                    </button>
                      <div id="main-links" className={`nav-links ${isMobileMenuOpen ? 'open' : ''}`}>
                        <IslandLinks key={JSON.stringify([route,user?.id,isMobileMenuOpen])}
                          route={route} navigate={navigate} user={user} streak={streak}
                          codingEnabled={codingEnabled} mobile={isMobileMenuOpen} setMobile={setIsMobileMenuOpen} />

                      {/* 🔐 Google Login / User Profile */}
                      {(!user || user.is_anonymous) ? (
                        <button
                          className="btn-google"
                          disabled={!!loginMessage}
                          onClick={async () => { 
                            setIsMobileMenuOpen(false); 
                            try {
                              await signInWithGoogle(setLoginMessage);
                            } catch (e) {
                              setLoginMessage(null);
                              alert("Login Failed: " + e.message);
                            }
                          }}
                        >
                          {!loginMessage && (
                            <svg width="14" height="14" viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
                              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                              <path fill="#4285F4" d="M46.5 24c0-1.61-.15-3.16-.42-4.69H24v9.09h12.75c-.53 2.87-2.14 5.3-4.57 6.96l7.14 5.53C43.51 36.31 46.5 30.8 46.5 24z"/>
                              <path fill="#FBBC05" d="M10.54 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.98-6.19z"/>
                              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.14-5.53c-1.97 1.33-4.5 2.13-8.75 2.13-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                            </svg>
                          )}
                          <span className="btn-text">
                            {loginMessage ? loginMessage : 'Google Sign In'}
                          </span>
                        </button>
                      ) : (
                        <div className="nav-profile-wrapper">
                          {/* Clickable profile: avatar + username → goes to /profile */}
                          <a
                            href="#/profile"
                            className="btn-profile"
                            onClick={() => setIsMobileMenuOpen(false)}
                          >
                            <img
                              src={profile?.avatar_url || user?.user_metadata?.avatar_url || 'https://www.gravatar.com/avatar/0?d=mp'}
                              alt="avatar"
                              style={{
                                display: 'inline-block',
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                border: '2px solid var(--violet)',
                                objectFit: 'cover',
                                flexShrink: 0,
                                pointerEvents: 'none',
                              }}
                            />
                            {profile?.username && (
                              <span className="profile-username">
                                @{profile.username}
                              </span>
                            )}
                        </a>
                        </div>
                      )}
                    </div>

                    <button 
                      onClick={toggleTheme} 
                      className="btn-theme-toggle" aria-label="Switch theme"
                    >
                      {theme === 'light' ? '🌙' : '☀️'}
                    </button>


                  </div>
                </div>
              </nav>
              </>
            )}
            
            {isRouteAdmin ? (
              <AdminRoute navigate={navigate}>
                <AdminLayout currentRoute={route} navigate={navigate} theme={theme} toggleTheme={toggleTheme}>
                  {pageComponent}
                </AdminLayout>
              </AdminRoute>
            ) : (
              <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Suspense key={assessmentOwner} fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text)' }}>Loading Page...</div>}>
                  {companyAssessment && authLoading ? 'Loading account…' : pageComponent}
                </Suspense>
              </main>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {/* Global Scratchpad — floats over every page */}
      {!isRouteAdmin && !examMode && <DoodleOverlay />}
      {!examMode && <UsernameModal />}
      <Analytics />

      {/* ── Streak Milestone Celebration Modal ── */}
      {!examMode && unlockedMilestone && (
        <MilestoneModal
          milestone={unlockedMilestone}
          streak={streak}
          username={profile?.username || 'Learner'}
          onClose={() => setUnlockedMilestone(null)}
        />
      )}
    </>
  );
}

export default App;
