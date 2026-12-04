import { Zap, Camera, MessageCircle, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import './Footer.css';

const footerContainerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06, delayChildren: 0.05 },
  },
};

const footerItemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] },
  },
};

const socialVariants = {
  hidden: { opacity: 0, scale: 0.8 },
  visible: (i) => ({
    opacity: 1,
    scale: 1,
    transition: {
      delay: 0.1 + i * 0.05,
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
    },
  }),
};

function Footer() {
  const { t } = useLanguage();
  const socialLinks = [
    { href: 'mailto:voltechstore26@gmail.com', icon: <Mail size={20} />, label: 'Mail' },
    { href: 'https://wa.me/201503476600', icon: <MessageCircle size={20} />, label: 'WhatsApp' },
    { href: 'https://www.instagram.com/voltech.da/', icon: <Camera size={20} />, label: 'Instagram' },
  ];

  return (
    <footer className="footer">
      <motion.div
        className="container footer-content"
        variants={footerContainerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
      >
        <motion.div className="footer-brand" variants={footerItemVariants}>
          <div className="footer-logo">
            <motion.div
              className="footer-icon"
              whileHover={{ rotate: 15, scale: 1.15 }}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
            >
              <Zap size={20} />
            </motion.div>
            <span className="footer-name">VOLTECH</span>
          </div>
          <p className="footer-description">
            {t.footer_desc}
          </p>
          <div className="social-links">
            {socialLinks.map((social, i) => (
              <motion.a
                key={social.label}
                href={social.href}
                target="_blank"
                rel="noreferrer"
                aria-label={social.label}
                custom={i}
                variants={socialVariants}
                whileHover={{ scale: 1.25, y: -3 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              >
                {social.icon}
              </motion.a>
            ))}
          </div>
        </motion.div>

        <motion.div
          className="footer-links"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
          variants={footerItemVariants}
        >
          <div className="footer-column">
            <h4>{t.footer_quick_links}</h4>
            <ul>
              <li><Link to="/">{t.footer_home}</Link></li>
              <li><Link to="/shop">{t.nav_products || 'Shop'}</Link></li>
              <li><Link to="/projects">{t.nav_projects || 'Projects'}</Link></li>
              <li><Link to="/delivery-info">{t.chat_delivery || 'Delivery Info'}</Link></li>
              <li><Link to="/about">{t.footer_about}</Link></li>
            </ul>
          </div>
          <div className="footer-column">
            <h4>{t.footer_contact}</h4>
            <ul>
              <li><a href="https://wa.me/201503476600" target="_blank" rel="noreferrer">{t.footer_whatsapp}</a></li>
              <li><a href="https://www.instagram.com/voltech.da/" target="_blank" rel="noreferrer">{t.footer_instagram}</a></li>
              <li><a href="mailto:voltechstore26@gmail.com" target="_blank" rel="noreferrer">{t.footer_email}</a></li>
            </ul>
          </div>
        </motion.div>
      </motion.div>
      
      <motion.div
        className="footer-bottom"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, delay: 0.3 }}
      >
        <div className="container">
          <p>&copy; {new Date().getFullYear()} {t.footer_copyright}</p>
        </div>
      </motion.div>
    </footer>
  );
}

export default Footer;
