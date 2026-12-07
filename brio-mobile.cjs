/* BRIO — ajustes mobile. Execute na raiz do projeto.
 * node brio-mobile.cjs         => somente verifica
 * node brio-mobile.cjs --apply => aplica e salva cópias de segurança
 * Não instala dependências, não acessa a rede e não executa Git.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = process.cwd();
const apply = process.argv.includes('--apply');
if (!fs.existsSync(path.join(root,'package.json')) || !fs.existsSync(path.join(root,'src/components/layout/AppLayout.tsx'))) {
  console.error('Execute na raiz do projeto BRIO (onde estão package.json e src).');
  process.exit(1);
}
const normalized = s => s.replace(/\r\n/g,'\n');
const count = (s, v) => s.split(v).length - 1;
function change(s, before, after, n=1) {
  const candidates = Array.isArray(before) ? before : [before];
  if (count(s,after) === n) return s;
  const matches = candidates.filter(v=>count(s,v)===n);
  if (matches.length !== 1) throw new Error('Trecho incompatível: '+candidates[0].slice(0,110));
  return s.split(matches[0]).join(after);
}
const q = s => '"'+s+'"';
const cls = (s,b,a,n=1) => change(s,Array.isArray(b)?b.map(q):q(b),q(a),n);
const plan = new Map();
const status = [];
function prepare(file, transform) {
  const full = path.join(root,file);
  const raw = fs.readFileSync(full,'utf8');
  const original = normalized(raw);
  const next = transform(original);
  return {file,full,raw,next:raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next,changed:next!==original};
}
function add(file, transform) {
  try {
    const p = prepare(file,transform);
    if(p.changed) plan.set(file,p);
    status.push([file,p.changed?'PREPARADO':'JÁ AJUSTADO']);
  } catch(e) {status.push([file,'REVISÃO MANUAL: '+e.message]);}
}
function steps(s, ops) {for(const [b,a,n] of ops) s=cls(s,b,a,n??1);return s;}

const oldLayout = `import { useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import SyncIndicator from "./SyncIndicator";
import PostFocusModal from "./PostFocusModal";
import FloatingFocusWidget from "./FloatingFocusWidget";

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-dvh bg-background overflow-hidden">
      <Sidebar mobileOpen={mobileOpen} onMobileToggle={setMobileOpen} />
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <div className="flex justify-end mb-4">
            <SyncIndicator />
          </div>
          <Outlet />
        </div>
      </main>
      <PostFocusModal />
      <FloatingFocusWidget />
    </div>
  );
}`;
const newLayout = `import { useEffect, useRef, useState } from "react";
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
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-dvh bg-background overflow-hidden">
      <Sidebar mobileOpen={mobileOpen} onMobileToggle={setMobileOpen} />
      <main className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
        <header className="lg:hidden h-16 shrink-0 flex items-center justify-between gap-2 pl-16 pr-4 border-b border-border bg-background">
          <span className="text-sm font-heading font-bold tracking-widest text-foreground">BRIO</span>
          <SyncIndicator />
        </header>
        <div ref={scrollRef} className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-y-contain">
          <div className="max-w-6xl mx-auto min-w-0 px-3 sm:px-6 py-4 lg:py-6 pb-8">
            <div className="hidden lg:flex justify-end mb-4"><SyncIndicator /></div>
            <Outlet />
          </div>
        </div>
      </main>
      <PostFocusModal />
      <FloatingFocusWidget />
    </div>
  );
}`;
function layout(s) {
  if(s.trim()===newLayout.trim()) return s;
  if(s.trim()===oldLayout.trim()) return newLayout+'\n';
  // Aceita também a versão intermediária enviada anteriormente, sem apagar outras alterações.
  return steps(s,[
    ['flex flex-col flex-1 min-w-0 overflow-hidden','flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden'],
    ['lg:hidden h-16 shrink-0 flex items-center justify-between pl-16 pr-4 border-b border-border bg-background','lg:hidden h-16 shrink-0 flex items-center justify-between gap-2 pl-16 pr-4 border-b border-border bg-background'],
    ['flex-1 min-h-0 min-w-0 overflow-y-auto','flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-y-contain'],
    ['max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-6','max-w-6xl mx-auto min-w-0 px-3 sm:px-6 py-4 lg:py-6 pb-8'],
  ]);
}
function sidebar(s) {
  s=steps(s,[
    ['flex flex-col h-full items-center py-4','flex flex-col min-h-full items-center py-4'],
    ['flex-1 flex flex-col items-center gap-1 w-full px-2','flex-1 flex flex-col items-center gap-1 w-full px-3 lg:px-2'],
    ['flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl w-full transition-all duration-200','flex items-center gap-3 min-h-11 px-3 py-2.5 rounded-xl w-full transition-colors lg:flex-col lg:gap-1 lg:px-2',2],
    ['text-[10px] font-medium leading-none','text-sm font-medium leading-none lg:text-[10px]',3],
    ['text-gray-400 hover:text-white hover:bg-white/10','text-muted-foreground hover:text-foreground hover:bg-muted',2],
    ['hidden lg:flex w-16 bg-gray-900 flex-shrink-0 flex-col h-screen sticky top-0 border-r border-gray-800','hidden lg:flex w-16 bg-card flex-shrink-0 flex-col h-dvh overflow-y-auto border-r border-border'],
    ['lg:hidden fixed top-4 left-4 z-50 p-2 rounded-xl bg-gray-900 border border-gray-700','lg:hidden fixed top-2.5 left-3 z-50 h-11 w-11 flex items-center justify-center rounded-lg bg-card border border-border'],
    [['lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm','lg:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-black/60 backdrop-blur-sm'],'lg:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-black/50'],
    [['lg:hidden fixed left-0 top-0 bottom-0 z-40 w-16 bg-gray-900 flex flex-col overflow-y-auto border-r border-gray-800','lg:hidden fixed left-0 top-16 bottom-0 z-40 w-16 bg-gray-900 flex flex-col overflow-y-auto border-r border-gray-800'],'lg:hidden fixed left-0 top-16 bottom-0 z-40 w-64 max-w-[85vw] bg-card flex flex-col overflow-y-auto overscroll-y-contain border-r border-border'],
    ['flex flex-col items-center gap-1 px-2 py-2 rounded-xl w-full text-gray-500 hover:text-destructive hover:bg-destructive/10 transition-all duration-200','flex items-center justify-center gap-2 min-h-11 px-3 py-2 rounded-xl w-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors lg:flex-col lg:gap-1'],
  ]);
  s=change(s,'<X className="w-5 h-5 text-white"','<X className="w-5 h-5 text-foreground"');
  s=change(s,'<Menu className="w-5 h-5 text-white"','<Menu className="w-5 h-5 text-foreground"');
  s=change(s,'initial={{ x: -80 }}','initial={{ x: "-100%" }}');
  s=change(s,'exit={{ x: -80 }}','exit={{ x: "-100%" }}');
  return s;
}
try {
  const group=[prepare('src/components/layout/AppLayout.tsx',layout),prepare('src/components/layout/Sidebar.tsx',sidebar)];
  for(const p of group){if(p.changed)plan.set(p.file,p);status.push([p.file,p.changed?'PREPARADO':'JÁ AJUSTADO']);}
} catch(e){status.push(['AppLayout + Sidebar','REVISÃO MANUAL (par preservado): '+e.message]);}

add('src/components/layout/SyncIndicator.tsx',s=>steps(s,[
  ['flex items-center gap-1.5 text-xs text-muted-foreground bg-card border border-border rounded-full px-3 py-1.5','flex items-center gap-1.5 max-w-full text-xs text-muted-foreground bg-card border border-border rounded-full px-2.5 py-1.5'],
  ['hidden sm:inline','inline leading-tight'],
]));

add('src/components/tasks/TaskItem.tsx',s=>steps(s,[
  [['group relative flex items-start gap-3','group relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3'],'group relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3'],
  ['mt-0.5 flex h-7 w-7 shrink-0','flex h-11 w-10 shrink-0 sm:mt-0.5 sm:h-7 sm:w-7'],
  [['flex flex-wrap items-start justify-between gap-2','flex flex-col items-start gap-2 lg:flex-row lg:justify-between'],'flex min-w-0 flex-col items-start gap-2'],
  [['min-w-0 flex-1','min-w-0 w-full lg:flex-1'],'min-w-0 w-full'],
  ['break-words text-sm font-semibold text-foreground','[overflow-wrap:anywhere] text-sm font-semibold leading-relaxed text-foreground'],
  ['flex shrink-0 flex-wrap items-center gap-1.5','flex min-w-0 max-w-full flex-wrap items-center gap-1.5'],
  [['flex shrink-0 items-center gap-1','col-start-2 flex items-center justify-end gap-2 border-t border-border pt-2 sm:col-start-3 sm:row-start-1 sm:border-0 sm:pt-0'],'col-span-2 flex items-center justify-end gap-2 border-t border-border pt-1 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:border-0 sm:pt-0'],
  [['flex h-8 w-8 items-center justify-center','flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center'],'flex h-11 w-11 items-center justify-center sm:h-8 sm:w-8',2],
]));
add('src/pages/Tasks.tsx',s=>steps(s,[
  [['space-y-2 rounded-2xl border border-border bg-card p-4','space-y-3 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:p-4'],'space-y-3 min-w-0 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:p-4'],
  ['flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90','flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90'],
]));
add('src/components/tasks/TaskForm.tsx',s=>steps(s,[
  ['w-full bg-secondary/50 border border-border rounded-xl ','w-full min-w-0 max-w-full bg-secondary/50 border border-border rounded-xl '],
  ['px-3 py-2 text-sm text-foreground ','min-h-11 px-3 py-2.5 text-base sm:text-sm text-foreground '],
  ['bg-card border border-border rounded-2xl p-5','bg-card border border-border rounded-2xl p-4 sm:p-5 min-w-0'],
  ['w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors','w-11 h-11 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors'],
  ['flex justify-end gap-2 pt-2','flex flex-wrap justify-end gap-2 pt-2'],
  ['px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors','min-h-11 px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors'],
  ['px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-sm font-semibold transition-colors','min-h-11 px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-sm font-semibold transition-colors'],
]));
add('src/components/dashboard/WeeklyPlannerCard.tsx',s=>steps(s,[
  ['rounded-2xl border border-border bg-card p-5','rounded-2xl border border-border bg-card p-3 sm:p-5 min-w-0'],
  ['mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3','mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 sm:gap-3 rounded-xl border border-border bg-muted/30 p-2 sm:p-3'],
  ['rounded-lg border border-border p-2 hover:bg-muted','flex h-11 w-11 items-center justify-center rounded-lg border border-border p-2 hover:bg-muted',2],
  ['flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-foreground hover:bg-muted','flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-foreground hover:bg-muted'],
  ['rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground','min-h-11 min-w-0 max-w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground'],
  ['min-h-40 rounded-xl border border-border bg-muted/20 p-3','min-w-0 rounded-xl border border-border bg-muted/20 p-3 sm:min-h-40'],
  ['break-words text-xs font-medium','min-w-0 [overflow-wrap:anywhere] text-sm sm:text-xs font-medium',2],
  ['w-full min-w-0 rounded-lg border border-border bg-background px-2 py-1.5 text-xs','w-full min-w-0 max-w-full min-h-11 rounded-lg border border-border bg-background px-2 py-2 text-base sm:text-xs',2],
  ['w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs','w-full min-w-0 max-w-full min-h-11 rounded-lg border border-border bg-background px-2 py-2 text-base sm:text-sm'],
  ['w-full rounded-lg bg-primary px-2 py-1.5 text-xs text-primary-foreground','w-full min-h-11 rounded-lg bg-primary px-2 py-2 text-sm sm:text-xs text-primary-foreground'],
  ['flex items-center gap-1 rounded-lg bg-primary px-2 py-1.5 text-xs text-primary-foreground','flex min-h-11 items-center gap-1 rounded-lg bg-primary px-2 py-2 text-xs text-primary-foreground'],
  ['flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs text-muted-foreground','flex min-h-11 items-center gap-1 rounded-lg border border-border px-2 py-2 text-xs text-muted-foreground'],
]));
add('src/components/layout/HeroBanner.tsx',s=>steps(s,[
  ['mb-6 rounded-2xl border border-border bg-[hsl(230_30%_5%)] p-5 md:p-6','mb-6 min-w-0 rounded-2xl border border-border bg-card p-4 md:p-6'],
  ['flex flex-col gap-5 md:flex-row md:items-center','flex flex-col gap-4 xl:flex-row xl:items-center'],
  ['font-heading text-base font-bold leading-tight text-foreground','font-heading text-base font-bold leading-tight text-foreground [overflow-wrap:anywhere]'],
  ['flex items-center gap-2','grid grid-cols-2 gap-2 xl:flex xl:items-center'],
  ['flex items-center gap-2 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5','flex min-w-0 items-center gap-2 rounded-xl border border-border bg-secondary/40 px-2.5 py-2.5 sm:px-3.5',2],
]));
add('src/components/dashboard/TarefasDoDia.tsx',s=>steps(s,[
  ['text-sm flex-1 truncate','text-sm flex-1 min-w-0 [overflow-wrap:anywhere]'],
  ['flex-1 h-9 rounded-lg border border-input bg-background px-3 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20','flex-1 min-w-0 h-11 rounded-lg border border-input bg-background px-3 text-base sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'],
  ['h-9 w-9 flex items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors shrink-0','h-11 w-11 flex items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors shrink-0'],
]));
add('src/pages/Pomodoro.tsx',s=>steps(s,[
  ['h-72 w-72 md:h-80 md:w-80','aspect-square w-full max-w-72 md:max-w-80 min-w-0'],
  ['font-mono text-6xl font-bold tracking-tight text-foreground md:text-7xl','font-mono text-[clamp(2rem,12vw,3.75rem)] font-bold tracking-tight text-foreground md:text-7xl'],
  ['relative isolate min-h-full overflow-hidden rounded-3xl p-4 transition-[background-image] duration-500 sm:p-6 lg:p-8','relative isolate min-w-0 min-h-full overflow-hidden rounded-2xl p-3 transition-[background-image] duration-500 sm:p-6 lg:p-8'],
  ['rounded-3xl border border-border/80 bg-card/75 p-5 shadow-2xl shadow-background/20 backdrop-blur-xl sm:p-8','min-w-0 rounded-2xl border border-border/80 bg-card/75 p-3 sm:p-8 shadow-2xl shadow-background/20 backdrop-blur-xl'],
  ['flex h-12 items-center gap-2 rounded-xl px-10 text-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring','flex h-12 items-center gap-2 rounded-xl px-5 sm:px-10 text-base sm:text-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'],
  ['mt-6 flex items-center gap-3 rounded-xl border border-border/70 bg-background/30 px-5 py-3','mt-6 flex flex-wrap justify-center items-center gap-2 rounded-xl border border-border/70 bg-background/30 px-3 sm:px-5 py-3'],
  ['fixed bottom-6 right-6 z-50 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-primary/25 bg-card/95 p-3 shadow-2xl shadow-primary/10 backdrop-blur-xl','fixed bottom-4 right-4 z-50 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-primary/25 bg-card/95 p-3 shadow-2xl shadow-primary/10 backdrop-blur-xl'],
  ['w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl sm:p-6','w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-4 shadow-2xl sm:p-6'],
  ['mt-3 grid gap-2 md:grid-cols-[minmax(10rem,0.7fr)_minmax(15rem,1.3fr)_auto]','mt-3 grid min-w-0 gap-2 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)_auto]'],
]));
add('src/pages/Assistente.tsx',s=>steps(s,[
  ['flex flex-col h-[calc(100dvh-7rem)] max-h-[900px] gap-3','flex min-w-0 flex-col h-[calc(100dvh-7rem)] min-h-[18rem] max-h-[900px] gap-3'],
  ['flex items-center justify-between gap-3','flex flex-wrap items-center justify-between gap-2'],
  ['text-xs text-muted-foreground truncate','text-xs text-muted-foreground break-words'],
  ['flex-1 min-h-0 overflow-y-auto bg-card border border-border rounded-2xl p-4 space-y-4','flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain bg-card border border-border rounded-2xl p-3 sm:p-4 space-y-4'],
  ['h-full flex flex-col items-center justify-center text-center gap-4 py-6','min-h-full flex flex-col items-center justify-center text-center gap-4 py-6'],
  ['max-w-[80%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed','min-w-0 max-w-[85%] rounded-2xl px-3 sm:px-4 py-2.5 text-sm whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed'],
  ['flex-1 resize-none bg-transparent px-2 py-2 text-sm text-foreground placeholder-muted-foreground focus:outline-none disabled:opacity-60 max-h-32','flex-1 min-w-0 resize-none bg-transparent px-2 py-2 text-base sm:text-sm text-foreground placeholder-muted-foreground focus:outline-none disabled:opacity-60 max-h-32'],
  ['h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-40 text-white transition-colors','h-11 w-11 shrink-0 flex items-center justify-center rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-40 text-white transition-colors'],
]));
add('src/pages/Estudar.tsx',s=>steps(s,[
  ['grid grid-cols-4 gap-1 bg-secondary/50 border border-border rounded-2xl p-1','grid grid-cols-2 sm:grid-cols-4 gap-1 bg-secondary/50 border border-border rounded-2xl p-1'],
  ['relative h-10 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5','relative min-h-11 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 px-2'],
  ['grid grid-cols-3 gap-2.5','grid grid-cols-1 sm:grid-cols-3 gap-2.5'],
  ['flex-1 h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20','flex-1 min-w-0 h-11 rounded-xl border border-input bg-background px-3 text-base sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'],
  ['h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20','min-w-0 max-w-full h-11 rounded-xl border border-input bg-background px-3 text-base sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'],
  ['bg-card border border-border rounded-2xl p-8 flex flex-col items-center gap-6 text-center','bg-card border border-border rounded-2xl p-4 sm:p-8 flex flex-col items-center gap-6 text-center'],
  ['flex gap-3 w-full','flex flex-col sm:flex-row gap-3 w-full'],
]));
add('src/components/layout/FloatingFocusWidget.tsx',s=>steps(s,[
  ['fixed bottom-4 right-4 z-40 flex items-center gap-3 bg-card border border-border rounded-2xl shadow-2xl pl-4 pr-2 py-2','fixed bottom-4 right-3 z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-3 bg-card border border-border rounded-xl shadow-lg pl-3 pr-2 py-2'],
  ['w-9 h-9 rounded-xl bg-primary hover:bg-primary/90 flex items-center justify-center text-primary-foreground transition-colors shrink-0','w-11 h-11 rounded-xl bg-primary hover:bg-primary/90 flex items-center justify-center text-primary-foreground transition-colors shrink-0'],
]));
add('src/components/layout/PostFocusModal.tsx',s=>steps(s,[
  ['w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-2xl','w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-card p-4 sm:p-6 text-center shadow-2xl'],
]));
add('src/pages/Admin.tsx',s=>steps(s,[
  ['flex items-center gap-3 p-3 rounded-xl bg-secondary/40 border border-border','flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 p-3 rounded-xl bg-secondary/40 border border-border',2],
  ['flex-1 min-w-0','flex-1 min-w-0 basis-[calc(100%-3rem)] sm:basis-auto',2],
  ['ml-4 p-3 rounded-xl border border-border bg-card space-y-2','sm:ml-4 p-3 rounded-xl border border-border bg-card space-y-2'],
  ['grid grid-cols-3 gap-2','grid grid-cols-1 sm:grid-cols-3 gap-2'],
  ['w-full bg-secondary/50 border border-border rounded-xl px-2 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50','w-full min-w-0 max-w-full min-h-11 bg-secondary/50 border border-border rounded-xl px-2 py-2 text-base sm:text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50',3],
]));
add('index.html',s=>change(s,'content="width=device-width, initial-scale=1.0, maximum-scale=1"','content="width=device-width, initial-scale=1.0"'));
// Atualiza campos de edição e login sem interferir nas funções de autenticação.
add('src/pages/Login.tsx',s=>{
  const before='text-[15px] text-foreground placeholder-muted-foreground/60';
  const after='text-base sm:text-[15px] text-foreground placeholder-muted-foreground/60';
  return change(s,before,after,4);
});
add('src/pages/EditProfile.tsx',s=>{
  // Somente a versão de configurações da conta (novo layout) é suportada aqui.
  if(!s.includes('const fieldClass')) throw new Error('Use primeiro o EditProfile.tsx atualizado na conversa.');
  const before='py-3 text-sm text-foreground placeholder:text-muted-foreground';
  const after='py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground';
  s=change(s,before,after);
  return s;
});
add('src/pages/Profile.tsx',s=>{
  if(!s.includes('cardRef')||!s.includes('COLORS[0]')) throw new Error('Use primeiro o Profile.tsx atualizado na conversa.');
  s=change(s,'background: `linear-gradient(110deg, ${user?.avatarColor || COLORS[0]}35, transparent)`,','background: `linear-gradient(110deg, color-mix(in srgb, ${user?.avatarColor || COLORS[0]} 21%, transparent), transparent)`,');
  s=change(s,'w-[calc(100%-2rem)]','w-[calc(100%_-_2rem)]');
  s=cls(s,'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3','grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3');
  return s;
});

for(const [file,msg] of status)console.log(`${msg} — ${file}`);
console.log(`\n${plan.size} arquivo(s) com alterações preparadas. ${status.filter(([,s])=>s.startsWith('REVISÃO')).length} item(ns) precisam de revisão manual.`);
if(!apply){console.log('Verificação somente. Nada foi gravado. Para aplicar: node brio-mobile.cjs --apply');process.exit(0);}
if(plan.size===0){console.log('Nada para aplicar.');process.exit(0);}
const backup = fs.mkdtempSync(path.join(os.tmpdir(),'brio-mobile-backup-'));
// Verifica se todos os arquivos mantêm o conteúdo lido antes de gravar.
for(const p of plan.values())if(fs.readFileSync(p.full,'utf8')!==p.raw)throw new Error('Arquivo alterado durante verificação: '+p.file);
for(const p of plan.values()){
  const dest=path.join(backup,p.file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,p.raw,'utf8');
}
try {
  for(const p of plan.values())fs.writeFileSync(p.full,p.next,'utf8');
} catch(e){
  for(const p of plan.values())fs.copyFileSync(path.join(backup,p.file),p.full);
  throw e;
}
console.log('Aplicado. Cópias de segurança: '+backup);
console.log('Confira git diff, npm run typecheck e npm run build. Não houve commit ou publicação.');
