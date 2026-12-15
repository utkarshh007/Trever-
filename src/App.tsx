import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import ProductTimelineSection from './components/ProductTimelineSection';
import ServicesSection from './components/ServicesSection';
import WorkSection from './components/WorkSection';
import AboutSection from './components/AboutSection';
import ProcessSection from './components/ProcessSection';
import EstimatorContactSection from './components/EstimatorContactSection';
import Footer from './components/Footer';
import LegalPage from './components/LegalPage';

const ScrollTimelineBackground = lazy(() => import('./components/ScrollTimelineBackground'));

declare global {
  interface Window {
    ScrollCraft?: {
      mount: (root?: HTMLElement) => {
        layout: () => void;
        read: () => void;
        destroy: () => void;
      };
      reduce: boolean;
      instances: Array<{
        layout: () => void;
        read: () => void;
        destroy: () => void;
      }>;
    };
  }
}

function normalizeRoutePath(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/privacy-policy' || cleaned === '/terms-of-service' || cleaned === '/cookie-policy') {
    return cleaned;
  }
  return '/';
}

export default function App() {
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizeRoutePath(window.location.pathname) : '/'
  );

  const navigateTo = useCallback((target: string) => {
    if (typeof window === 'undefined') return;
    const [pathPart, hashPart] = target.split('#');
    const nextPath = normalizeRoutePath(pathPart || '/');

    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', hashPart ? `${nextPath}#${hashPart}` : nextPath);
      setRoutePath(nextPath);
    }

    if (hashPart) {
      window.requestAnimationFrame(() => {
        if (hashPart === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        document.getElementById(hashPart)?.scrollIntoView({ behavior: 'smooth' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(normalizeRoutePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (routePath === '/privacy-policy') {
      document.title = 'Privacy Policy | Trever';
    } else if (routePath === '/terms-of-service') {
      document.title = 'Terms of Service | Trever';
    } else if (routePath === '/cookie-policy') {
      document.title = 'Cookie Policy | Trever';
    } else {
      document.title = 'Trever | Custom Software Development & Engineering';
    }
  }, [routePath]);

  useEffect(() => {
    if (routePath !== '/' || !window.ScrollCraft) return;
    // Clean up any existing instances before mounting
    while (window.ScrollCraft.instances.length > 0) {
      const prev = window.ScrollCraft.instances[0];
      prev.destroy();
    }
    const instance = window.ScrollCraft.mount(document.body);
    const timer = window.setTimeout(() => {
      instance.layout();
      instance.read();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      instance.destroy();
    };
  }, [routePath]);

  const isLegalPage =
    routePath === '/privacy-policy' ||
    routePath === '/terms-of-service' ||
    routePath === '/cookie-policy';

  return (
    <div className="relative min-h-screen bg-[#070b0e] text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Scroll Craft top progress indicator & film grain */}
      <span data-sc-progress aria-hidden="true" />
      <div className="sc-grain" aria-hidden="true" />

      {/* Full-Website Scroll-Driven 3D + GSAP Product Timeline Background */}
      {!isLegalPage && (
        <Suspense fallback={null}>
          <ScrollTimelineBackground />
        </Suspense>
      )}

      <Header onNavigate={navigateTo} />
      <main id="main-content" className="relative z-10 flex-grow">
        {routePath === '/privacy-policy' ? (
          <LegalPage type="privacy" onNavigate={navigateTo} />
        ) : routePath === '/terms-of-service' ? (
          <LegalPage type="terms" onNavigate={navigateTo} />
        ) : routePath === '/cookie-policy' ? (
          <LegalPage type="cookie" onNavigate={navigateTo} />
        ) : (
          <>
            <Hero />
            <ProductTimelineSection />
            <ServicesSection />
            <WorkSection />
            <ProcessSection />
            <AboutSection />
            <EstimatorContactSection />
          </>
        )}
      </main>
      <Footer onNavigate={navigateTo} />
    </div>
  );
}

