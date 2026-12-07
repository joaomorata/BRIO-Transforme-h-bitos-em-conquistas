
import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import Sidebar from "./Sidebar";
import SyncIndicator from "./SyncIndicator";
import PostFocusModal from "./PostFocusModal";
import FloatingFocusWidget from "./FloatingFocusWidget";

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const location = useLocation();

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: 0,
      behavior: "auto",
    });

    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-dvh bg-background overflow-hidden">

      <Sidebar
        mobileOpen={mobileOpen}
        onMobileToggle={setMobileOpen}
      />

      <main className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">

        {/* CABEÇALHO MOBILE */}
        <header className="lg:hidden h-16 shrink-0 flex items-center justify-between gap-2 pl-16 pr-4 border-b border-border bg-background">

          <span className="text-sm font-heading font-bold tracking-widest text-foreground">
            BRIO
          </span>

          <SyncIndicator />

        </header>

        {/* CONTEÚDO COM ROLAGEM INDEPENDENTE */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-y-contain"
        >
          <div className="max-w-6xl mx-auto min-w-0 px-3 sm:px-6 py-4 lg:py-6 pb-8">

            {/* SINCRONIZAÇÃO DESKTOP */}
            <div className="hidden lg:flex justify-end mb-4">
              <SyncIndicator />
            </div>

            <Outlet />

          </div>
        </div>

      </main>

      <PostFocusModal />

      <FloatingFocusWidget />

    </div>
  );
}
