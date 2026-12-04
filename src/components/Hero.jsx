import { Zap, Cpu, HardDrive, ShoppingBag, LogIn } from 'lucide-react';
import { useProducts } from '../context/ProductContext';
import { useAuth } from '../context/AuthContext';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import AuthModal from './AuthModal';
import './Hero.css';
import { useLanguage } from '../context/LanguageContext';

function Hero() {
  const { products } = useProducts();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [scrollY, setScrollY] = useState(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const canvasRef = useRef(null);
  const { t } = useLanguage();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setScrollY(0);
      return undefined;
    }
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prefersReducedMotion]);

  // Simplified matrix/cyber canvas effect (respects prefers-reduced-motion)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationId;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 45 }).map(() => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2 + 1,
      speed: Math.random() * 1.6 + 0.5,
    }));

    const drawFrame = () => {
      const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
      ctx.fillStyle = isDark ? 'rgba(3, 4, 7, 0.25)' : 'rgba(244, 246, 249, 0.35)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = isDark ? '#7EC843' : '#2E7D32';
      particles.forEach((p) => {
        if (!prefersReducedMotion) {
          p.y += p.speed;
          if (p.y > canvas.height) {
            p.y = 0;
            p.x = Math.random() * canvas.width;
          }
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });

      if (!prefersReducedMotion) {
        animationId = requestAnimationFrame(drawFrame);
      }
    };
    drawFrame();

    return () => {
      if (animationId) cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);




  return (
    <>
    <section className="hero" id="hero">
      <div className="hero-glow-core"></div>
      
      <canvas 
        ref={canvasRef} 
        className="hero-canvas"
        style={{ transform: `translateY(${scrollY * 0.3}px)` }}
      ></canvas>

      <div className="container hero-content" style={{ transform: `translateY(${scrollY * 0.15}px)` }}>
        <div className="hero-text-side">
          <motion.div 
            className="hero-badge-cyber"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <Zap size={16} /> {t.hero_badge}
          </motion.div>

          <motion.h1 
            className="hero-title-massive"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="text-stroke">{t.hero_nextgen}</span>
            <span className="hero-brand-logo">
              <span className="hero-vol">VOL</span><span className="hero-tech">TECH</span>
              <Zap className="hero-bolt" />
            </span>
            <span className="hero-store-subtitle">{t.hero_subtitle}</span>
          </motion.h1>

          <motion.p 
            className="hero-desc-cyber"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          >
            {t.hero_desc}
          </motion.p>

          <motion.div 
            className="hero-actions-asym"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <button className="btn-cyber" onClick={() => navigate('/shop')}>
              <ShoppingBag size={20} className="btn-cyber-icon" />
              {t.hero_browse}
            </button>
            
            {!user && (
              <button className="btn-cyber-outline" onClick={() => setIsAuthModalOpen(true)}>
                <LogIn size={20} className="btn-cyber-icon" />
                {t.hero_login}
              </button>
            )}
          </motion.div>
        </div>

        <div className="hero-graphic-side">
          <div className="cyber-circle c1"></div>
          <div className="cyber-circle c2"></div>
          <div className="cyber-circle c3">
            <img src="/neon-earth.png" alt="Neon Earth" className="electric-earth-img" />
          </div>
          
          <motion.div 
            className="floating-icon icon-1"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.8 }}
          >
            <Cpu size={40} color="var(--volt-yellow)" />
          </motion.div>

          <motion.div 
            className="floating-icon icon-2"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 1 }}
          >
            <HardDrive size={40} color="var(--volt-green)" />
          </motion.div>
        </div>
      </div>
      
      <div className="hero-fade-bottom"></div>
    </section>

    <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
}

export default Hero;

