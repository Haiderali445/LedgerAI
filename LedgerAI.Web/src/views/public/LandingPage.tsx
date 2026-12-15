import React from 'react';
import { Navbar } from '../../components/landing/Navbar';
import { HeroSection } from '../../components/landing/HeroSection';
import { ArrowedWorkflowSection } from '../../components/landing/ArrowedWorkflowSection';
import { BenefitsSection } from '../../components/landing/BenefitsSection';
import { ProductPreviewSection } from '../../components/landing/ProductPreviewSection';
import { WarehouseDesktopSection } from '../../components/landing/WarehouseDesktopSection';
import { ClosingCtaFooter } from '../../components/landing/ClosingCtaFooter';

export const LandingPage: React.FC = () => {
  return (
    <div className="bg-white text-slate-900 min-h-screen selection:bg-emerald-200 selection:text-slate-900">
      {/* 1. Top Navbar */}
      <Navbar />

      <main>
        {/* 2. Wholesale operations, from intake to settlement */}
        <HeroSection />

        {/* 3. Standalone workstation, mobile ingress, and guardrail preview */}
        <ProductPreviewSection />

        {/* 4. Ingress hub, bilingual order drafts, and approval timeline */}
        <ArrowedWorkflowSection />

        {/* 5. Warehouse desktop and mobile delivery preview */}
        <WarehouseDesktopSection />

        {/* 6. Grounded overview, capabilities, and portal access */}
        <BenefitsSection />
      </main>

      {/* 7. Closing CTA & Business Footer */}
      <ClosingCtaFooter />
    </div>
  );
};

export default LandingPage;
