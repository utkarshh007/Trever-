import React from 'react';
import { ArrowLeft, Cookie, FileText, ShieldCheck } from 'lucide-react';

export type LegalPageType = 'privacy' | 'terms' | 'cookie';

interface LegalPageProps {
  type: LegalPageType;
  onNavigate: (path: string) => void;
}

interface LegalSection {
  heading: string;
  body: string;
  includeContactEmail?: boolean;
}

const LEGAL_PAGES: Record<
  LegalPageType,
  {
    kicker: string;
    title: string;
    Icon: typeof ShieldCheck;
    sections: LegalSection[];
  }
> = {
  privacy: {
    kicker: 'Legal · Data & Privacy',
    title: 'Privacy Policy',
    Icon: ShieldCheck,
    sections: [
      {
        heading: '1. Information We Collect',
        body: 'When you submit a project inquiry or demo request through our website, we collect the details you provide: your full name, work email address, optional company name, optional telephone number, selected engineering services, and project brief.',
      },
      {
        heading: '2. How We Use Inquiry Data',
        body: 'We use your contact and project details solely to review your technical requirements, prepare architectural recommendations, and communicate with you about your demo or software engineering engagement.',
      },
      {
        heading: '3. Data Handling & Security',
        body: 'All inquiry submissions are validated and sanitized before transmission. We do not sell, rent, or trade your personal or business contact details to third parties. Inquiry notifications are routed strictly to our internal engineering inbox and authorized workspace logs.',
      },
      {
        heading: '4. Contact & Deletion Requests',
        body: 'To request access, correction, or deletion of any inquiry information you have shared with Trever, email us at ',
        includeContactEmail: true,
      },
    ],
  },
  terms: {
    kicker: 'Legal · Service Terms',
    title: 'Terms of Service',
    Icon: FileText,
    sections: [
      {
        heading: '1. Acceptance of Terms',
        body: 'By accessing this website or submitting a project inquiry to Trever, you agree to these Terms of Service and all applicable laws governing your use of our public web pages and inquiry forms.',
      },
      {
        heading: '2. Estimates & Architectural Previews',
        body: 'Any project timelines, scope blueprints, or delivery estimates presented on this site are informational starting points. Final project scope, deliverables, pricing, and timelines are governed exclusively by a signed Statement of Work or Master Services Agreement.',
      },
      {
        heading: '3. Acceptable Use',
        body: 'You agree not to submit automated spam, malformed payloads, security exploits, or unlawful content through the inquiry endpoints, and not to disrupt or attempt unauthorized access to underlying infrastructure.',
      },
      {
        heading: '4. Contact',
        body: 'Questions regarding these Terms of Service may be directed to ',
        includeContactEmail: true,
      },
    ],
  },
  cookie: {
    kicker: 'Legal · Cookie Notice',
    title: 'Cookie Policy',
    Icon: Cookie,
    sections: [
      {
        heading: '1. Essential Storage Only',
        body: 'Trever does not deploy third-party advertising trackers, behavioral profiling pixels, or cross-site marketing cookies on this website.',
      },
      {
        heading: '2. Security & Delivery Technologies',
        body: 'Our hosting and content delivery edge may set strictly necessary technical cookies or challenge tokens temporarily to mitigate automated abuse, enforce transport security, and keep the site available.',
      },
      {
        heading: '3. Managing Browser Cookies',
        body: 'You can inspect, restrict, or clear cookies at any time through your browser settings. Because no optional tracking cookies are used on Trever, disabling non-essential cookies will not impair normal browsing or project inquiries.',
      },
      {
        heading: '4. Questions & Privacy Contact',
        body: 'For any questions regarding this Cookie Policy, reach out to our team at ',
        includeContactEmail: true,
      },
    ],
  },
};

export default function LegalPage({ type, onNavigate }: LegalPageProps) {
  const page = LEGAL_PAGES[type];
  const { Icon } = page;

  return (
    <section className="relative z-10 py-16 sm:py-24 bg-[#070b0e]">
      <div className="max-w-7xl w-full mx-auto px-6 sm:px-8">
        <div className="max-w-3xl flex flex-col gap-8 text-left">
          <div>
            <a
              href="/"
              onClick={e => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-2 text-sm font-mono text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Trever Home</span>
            </a>
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-6">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-400 uppercase tracking-wider">
              <Icon className="w-4 h-4" />
              <span>{page.kicker}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              {page.title}
            </h1>
            <p className="text-sm font-mono text-slate-400">
              Effective Date: December 15, 2026 · Trever (Gurugram)
            </p>
          </div>

          <div className="space-y-6 text-sm sm:text-base text-slate-300 leading-[1.8]">
            {page.sections.map(section => (
              <div key={section.heading} className="space-y-2">
                <h2 className="text-lg font-bold text-white">{section.heading}</h2>
                <p>
                  {section.body}
                  {section.includeContactEmail && (
                    <>
                      <a
                        href="mailto:hello@trever.dev"
                        className="text-emerald-400 font-mono hover:underline"
                      >
                        hello@trever.dev
                      </a>
                      .
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
