import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Zap, Shield, LogOut, ShoppingCart, Home, LogIn, ListOrdered, Package, Info, Sun, Moon, FolderKanban, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import SmartSearch from './SmartSearch';
import AuthModal from './AuthModal';
import './Navbar.css';

function Navbar() {
  const { user, logout } = useAuth();
  const { cartCount, setIsCartOpen } = useCart();
  const { t, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = location.pathname.startsWith('/admin');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');

  useEffect(() => {
    const handleScroll = () => {
      const productsSection = document.getElementById('products-section');
      if (productsSection) {
        const rect = productsSection.getBoundingClientRect();
        if (rect.top <= 200 && rect.bottom > 200) {
          setActiveSection('products');
        } else {
          setActiveSection('home');
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (location.pathname !== '/') {
      setActiveSection('');
    } else {
      setActiveSection('home');
    }
  }, [location.pathname]);




  return (
    <>
      <div className="navbar-wrapper">
        <motion.nav
          className="navbar"
          initial={{ y: -16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <Link to="/" className="navbar-brand">
            <span className="nav-brand-logo">
              <span className="nav-vol">VOL</span><span className="nav-tech">TECH</span>
              <Zap size={18} className="nav-bolt" />
            </span>
          </Link>

          {!isAdmin && (
            <div className="navbar-links">
              <a
                href="#hero"
                className={`nav-link ${activeSection === 'home' && location.pathname === '/' ? 'active' : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (location.pathname !== '/') {
                    navigate('/');
                    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 100);
                  } else {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
              >
                <Home size={15} />
                <span>{t.nav_home}</span>
              </a>
              <Link to="/projects" className={`nav-link ${location.pathname === '/projects' ? 'active' : ''}`}>
                <FolderKanban size={15} />
                <span>{t.nav_projects || 'Projects'}</span>
              </Link>
              <Link to="/about" className={`nav-link ${location.pathname === '/about' ? 'active' : ''}`}>
                <Info size={15} />
                <span>{t.nav_about}</span>
              </Link>
            </div>
          )}

          {!isAdmin && location.pathname !== '/my-orders' && <SmartSearch />}

          <div className="navbar-actions">
            <motion.button 
              className="nav-btn-pill theme-toggle-btn" 
              onClick={toggleTheme} 
              aria-label="Toggle dark/light mode"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              style={{ padding: '8px 10px' }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ opacity: 0, rotate: -30, scale: 0.7 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 30, scale: 0.7 }}
                  transition={{ duration: 0.16 }}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </motion.span>
              </AnimatePresence>
            </motion.button>
            <motion.button
              className="nav-btn-pill lang-toggle-btn"
              onClick={toggleLanguage}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              style={{ fontWeight: 700, fontSize: '0.85rem' }}
            >
              {t.lang_toggle}
            </motion.button>

            {!isAdmin && (
              <motion.button
                className="cart-btn-pill"
                onClick={() => setIsCartOpen(true)}
                aria-label="Open shopping cart"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
              >
                <ShoppingCart size={18} />
                <AnimatePresence>
                  {cartCount > 0 && (
                    <motion.span
                      className="cart-badge-pill"
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      key={cartCount}
                    >
                      {cartCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )}

            {!user && !isAdmin && (
              <button className="nav-btn-pill" onClick={() => setIsAuthModalOpen(true)}>
                <LogIn size={16} />
                <span className="nav-btn-text">{t.nav_login}</span>
              </button>
            )}

            {user && user.role === 'user' && !isAdmin && (
              <>
                <Link to="/my-orders" className="nav-btn-pill" title={user.email || user.name}>
                  <User size={16} />
                  <span className="nav-btn-text">{(user.name || user.email || t.nav_orders).split(' ')[0]}</span>
                </Link>
                <Link to="/my-orders" className="nav-btn-pill">
                  <ListOrdered size={16} />
                  <span className="nav-btn-text">{t.nav_orders}</span>
                </Link>
                <button className="nav-btn-pill" onClick={() => {
                  logout();
                  navigate('/');
                }}>
                  <LogOut size={16} />
                  <span className="nav-btn-text">{t.nav_exit}</span>
                </button>
              </>
            )}

            {user && user.role === 'admin' && (
              <>
                {/* Admin console link removed to keep it hidden. Admin should navigate directly to /admin/login */}
                <button className="nav-btn-pill" onClick={logout}>
                  <LogOut size={16} />
                  <span className="nav-btn-text">{t.nav_exit}</span>
                </button>
              </>
            )}

            {!user && isAdmin && (
              <Link to="/" className="nav-btn-pill">
                <Home size={16} />
                <span className="nav-btn-text">{t.nav_store}</span>
              </Link>
            )}
          </div>
        </motion.nav>
      </div>

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
}

export default Navbar;
