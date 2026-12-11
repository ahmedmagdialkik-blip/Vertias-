import {createRoot} from 'react-dom/client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {
  mapAuthErrorMessage,
  MIN_AUTH_PASSWORD_LENGTH,
  normalizeAuthPath,
  parseAuthUrlCallback,
  resolveInitialAuthMode,
  resolvePortalGate,
  resolveSignupOutcome,
  validateAuthSubmission,
  type AuthMode
} from '../utils/portalAuthLogic';
import {
  APPLICATION_TRACK_CONFIGS,
  resolveApplicationTrack,
  type ApplicationTrackId
} from '../utils/applicationConfigs';
import {ApplicationForm} from './components/ApplicationForm';
import {
  DEFAULT_APPLICATION_SETTINGS,
  formatTrackStatusLabel,
  isTrackCurrentlyOpen,
  normalizeApplicationSettings,
  type ApplicationSettings
} from '../utils/committeesAndSettingsLogic';
import {CommitteesManagementView} from './components/CommitteesManagementView';
import {ApplicationsManagementView} from './components/ApplicationsManagementView';
import {ApplicationsReviewView} from './components/ApplicationsReviewView';
import {InviteOnboardingView} from './components/InviteOnboardingView';
import {HrInvitesView} from './components/HrInvitesView';
import {EmailCenterView} from './components/EmailCenterView';
import {QrAttendanceView} from './components/QrAttendanceView';
import {AccountsGovernanceView} from './components/AccountsGovernanceView';
import {SignupEmailsView} from './components/SignupEmailsView';
import {DepartmentsRegistryView,OperationsWorkspaceView} from './components/DepartmentsAndOpsView';
import {ConferenceCmsView} from './components/ConferenceCmsView';
import {SupportAccessView} from './components/SupportAccessView';
import {SupportSessionOverlay} from './components/SupportSessionOverlay';
import {WelcomeExperience} from './components/WelcomeExperience';
import {
  getAuthorizedManagementTabs,
  isQrScannerAuthorizedProfile,
  type PortalTabId
} from '../utils/managementLogic';
import type {SupportAccessSession} from '../utils/supportAccessLogic';
import {
  Briefcase,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  Mail,
  MailCheck,
  Megaphone,
  QrCode,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  UserRound,
  Users
} from 'lucide-react';

// Publishable key: safe in the browser. All access is enforced by Row Level Security in the database.
const PROOFS_BUCKET='application-proofs';
const SUPABASE_URL=(import.meta.env?.VITE_SUPABASE_URL||'').trim()||'https://iaionntcwjblvndmdesw.supabase.co';
const SUPABASE_KEY=(import.meta.env?.VITE_SUPABASE_ANON_KEY||'').trim()||'sb_publishable_1Qg2Z-_1-QvviWwr-ZM9_w_3nmqnxX7';
const SIGNUP_WELCOME_KEY='veritas_signup_welcome_v1';
const SIGNUP_WELCOME_EVENT='veritas-signup-welcome';

const sb:any=createClient(SUPABASE_URL,SUPABASE_KEY,{
  auth:{detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}
});

const css=`*{box-sizing:border-box}body{margin:0;background:#EDE6D6;color:#1A1217;font:18px 'Cormorant Garamond',Georgia,serif}
h1,h2,h3,.brand{font-family:Cinzel,serif;font-weight:600}.c{padding:60px 24px;text-align:center}
.wrap{display:flex;min-height:100vh}.side{width:230px;background:#1A1217;color:#EDE6D6;padding:22px 14px;flex-shrink:0}
.side .brand{font-size:1.1rem;margin:0 8px 22px}.side button,.side a{display:block;width:100%;text-align:left;background:none;border:0;border-left:3px solid transparent;color:#EDE6D6;padding:11px 9px;font:inherit;cursor:pointer;border-radius:3px;text-decoration:none}
.side button.on,.side button:hover,.side a:hover{background:#30262B}.side button.on{border-left-color:#2F6B34}.main{flex:1;padding:28px;min-width:0}
input,textarea,select{font:inherit;padding:9px 11px;min-height:44px;border:1px solid #BAB1A0;background:#F7F2E6;color:#1A1217;border-radius:2px;max-width:100%}input:focus,textarea:focus,select:focus{outline:none;border-color:#2F6B34;box-shadow:0 0 0 2px #2F6B3420}
textarea{width:100%;min-height:90px}.btn{background:#1A1217;color:#EDE6D6;border:1px solid #1A1217;padding:10px 18px;min-height:44px;font:inherit;cursor:pointer;border-radius:2px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:background-color .16s ease,border-color .16s ease,transform .12s ease}.btn:hover{background:#30262B;border-color:#30262B}.btn:active{transform:translateY(1px)}.btn:focus-visible{outline:2px solid #2F6B34;outline-offset:2px}.btn.red{background:#8a2b2b;border-color:#8a2b2b}.btn.ghost{background:none;color:#1A1217;border:1px solid #BAB1A0}.btn.ghost:hover{background:#E5DDCF;border-color:#80766F}.btn:disabled{opacity:.58;cursor:not-allowed}.btn[aria-busy="true"]::before{content:"";width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;animation:vmSpin .75s linear infinite;flex-shrink:0}
@keyframes vmSpin{to{transform:rotate(360deg)}}
.tw{overflow-x:auto;margin:14px 0}table{border-collapse:collapse;width:100%;font-size:16px}td,th{border-bottom:1px solid #BAB1A0;padding:6px;text-align:left;vertical-align:top}th{font-family:Cinzel,serif;font-size:.8rem}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:14px}.card{background:#F7F2E6;padding:18px;border:1px solid #BAB1A0;border-left:3px solid #2F6B34}.card b{font-size:2.2rem;display:block}
.box{width:calc(100% - 24px);max-width:440px;margin:8vh auto;padding:clamp(20px,4vw,32px);background:#F7F2E6;border:1px solid #BAB1A0;box-shadow:3px 5px 0 #BAB1A055}.box input,.box select,.box textarea{width:100%;margin:8px 0}.msg{margin:10px 0;color:#2F6B34}.box .err{margin:10px 0;color:#8a2b2b;font-weight:600}
.toolbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0}.toolbar a{min-height:44px;display:inline-flex;align-items:center;color:#2F6B34;text-decoration:underline;text-underline-offset:3px;font-weight:600}.toolbar a:hover{color:#1A1217}.toolbar a:focus-visible{outline:2px solid #2F6B34;outline-offset:2px}
.badge{display:inline-block;padding:2px 10px;border-radius:12px;font-size:.8rem;background:#1A121722;margin-left:6px;font-family:Cormorant Garamond,serif}.badge.g{background:#2F6B3433;color:#1F4A25}.badge.r{background:#8a2b2b33;color:#6b1f1f}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.tabs button{background:none;border:1px solid #BAB1A0;padding:6px 14px;min-height:44px;font:inherit;cursor:pointer;color:#1A1217;display:inline-flex;align-items:center}.tabs button.on{background:#1A1217;color:#EDE6D6}
@media(max-width:760px){.wrap{flex-direction:column}.side{width:100%;display:flex;flex-wrap:wrap;gap:4px;padding:10px}.side .brand{width:100%;margin:4px}.side button,.side a{width:auto}.main{padding:16px}}
/* Security & Volunteer Application (/apply) */
.apply-shell{min-height:100vh;background:#1A1217;color:#EDE6D6;padding:26px 18px 64px}
.apply-top{max-width:860px;margin:0 auto 22px;display:flex;justify-content:space-between;align-items:center;gap:12px 16px;flex-wrap:wrap}
.apply-top-links{display:flex;align-items:center;gap:12px 18px;flex-wrap:wrap}
.apply-top a.brand-link{font-family:Cinzel,serif;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#EDE6D6;text-decoration:none;font-size:1rem;min-height:44px;display:inline-flex;align-items:center}
.apply-top a.back-link,.apply-top button.back-link{color:#BAB1A0;text-decoration:none;border:0;border-bottom:1px solid #BAB1A055;padding:6px 0;min-height:44px;display:inline-flex;align-items:center;background:transparent;font:inherit;font-size:1rem;cursor:pointer}
.apply-top a.back-link:hover,.apply-top button.back-link:hover{color:#EDE6D6;border-color:#4F9A57}
.apply-card{max-width:860px;margin:0 auto;background:#EDE6D6;color:#1A1217;border-top:4px solid #4F9A57;box-shadow:0 22px 54px rgba(0,0,0,0.45);padding:34px 36px}
.apply-head{border-bottom:1px solid #1A121724;padding-bottom:18px;margin-bottom:24px}
.apply-kicker{font-family:Cinzel,serif;font-size:.78rem;letter-spacing:.16em;text-transform:uppercase;color:#2F6B34;margin:0 0 6px}
.apply-title{margin:0;font-size:clamp(1.5rem,3.4vw,2.45rem);line-height:1.12}
.apply-sub{margin:8px 0 0;color:#1A1217CC;font-size:1.12rem;max-width:58ch}
.stepper{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 26px}
.step-btn{text-align:left;padding:10px 12px;min-height:48px;border:1px solid #1A121728;background:#F7F2E6;color:#1A121799;cursor:pointer;border-radius:2px;font:inherit;transition:all .16s ease}
.step-btn .sn{display:block;font-family:Cinzel,serif;font-size:.7rem;letter-spacing:.12em;color:#2F6B34}
.step-btn .sl{display:block;font-weight:600;font-size:.96rem;line-height:1.2}
.step-btn.is-current{background:#1A1217;color:#EDE6D6;border-color:#1A1217}
.step-btn.is-current .sn{color:#4F9A57}
.step-btn.is-done{border-color:#2F6B34;color:#1A1217}
.step-panel{animation:stepFade .26s ease-out}
@keyframes stepFade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){.step-panel{animation:none}.btn[aria-busy="true"]::before{animation:none}.step-btn,.choice,.dropzone,.progress-fill,.btn{transition:none!important}}
.f-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:18px;min-width:0}
.field label,.field legend,.choice-group legend{font-weight:600;font-size:1.05rem;color:#1A1217;padding:0;line-height:1.35}
.req{color:#8a2b2b;margin-left:4px}
.hint{font-size:.94rem;color:#1A1217A6;margin:0}
.field-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
.word-count{font-family:Cinzel,serif;font-size:.74rem;letter-spacing:.08em;text-transform:uppercase;color:#1A121799}
.word-count.is-met{color:#2F6B34;font-weight:600}
fieldset.choice-group{border:0;padding:0;margin:0 0 18px}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:10px;margin-top:8px}
.choice{position:relative;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#FAF6EE;border:1px solid #1A121738;border-radius:2px;cursor:pointer;min-height:44px;transition:border-color .15s ease,background-color .15s ease}
.choice:hover{border-color:#2F6B34}
.choice.is-on{background:#2F6B3418;border-color:#2F6B34;font-weight:600}
.choice input{margin:0;width:18px;height:18px;min-height:18px;accent-color:#2F6B34;flex-shrink:0}
.dropzone{border:1.5px dashed #2F6B3488;background:#FAF6EE;padding:24px 18px;text-align:center;border-radius:2px;transition:background-color .16s ease,border-color .16s ease}
.dropzone.is-drag{background:#2F6B3418;border-color:#2F6B34}
.dropzone.has-err{border-color:#8A2B2B;background:#FBF3F1}
.field.has-err input,.field.has-err textarea{border-color:#8A2B2B}
.field-err{margin-top:4px;font-size:.92rem;color:#6B1F1F;font-weight:600}
.proof-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr));gap:12px;margin-top:14px}
.proof-item{background:#FAF6EE;border:1px solid #1A121728;padding:10px;display:flex;flex-direction:column;gap:8px;border-radius:2px;min-width:0}
.proof-thumb{width:100%;height:120px;object-fit:cover;background:#EAE3D3;display:block}
.proof-doc{height:120px;display:flex;align-items:center;justify-content:center;background:#EAE3D3;font-family:Cinzel,serif;font-size:.9rem;letter-spacing:.08em;color:#1A1217}
.proof-meta{font-size:.9rem;line-height:1.3;word-break:break-word}
.review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;background:#FAF6EE;border:1px solid #1A121724;padding:16px;margin-bottom:18px}
.review-row{margin-bottom:10px}
.review-k{font-family:Cinzel,serif;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:#2F6B34;display:block}
.review-v{white-space:pre-wrap;word-break:break-word}
.progress-track{height:6px;background:#1A121722;margin:10px 0;overflow:hidden}
.progress-fill{height:100%;background:#2F6B34;transition:width .2s ease}
.apply-actions{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:22px;padding-top:18px;border-top:1px solid #1A121724}
.apply-status-open{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border:1px solid #2F6B34;background:#2F6B3418;color:#1F4A25;font-family:Cinzel,serif;font-size:.74rem;font-weight:600;letter-spacing:.12em;text-transform:uppercase;border-radius:2px;margin-bottom:12px}
.apply-status-dot{width:8px;height:8px;border-radius:50%;background:#2F6B34;flex-shrink:0}
.apply-card .warn{margin-top:6px;padding:8px 12px;background:#F7ECD5;border-left:3px solid #B27B16;color:#6E4506;font-size:.94rem}
.apply-card .err{margin-top:14px;padding:10px 14px;background:#F1DFDC;border-left:3px solid #8A2B2B;color:#6B1F1F;font-weight:600}
.vol-q-num{color:#2F6B34;font-family:Cinzel,serif;font-size:.86em;margin-right:6px}
.tag{display:inline-block;padding:2px 10px;border-radius:12px;font-size:.78rem;background:#E5DDCF;color:#51464A;border:1px solid #BAB1A0;font-family:inherit}
.tag.g{background:#E6EDE2;color:#2F6B34;border-color:#9CAF91}
.tag.r{background:#F0DFDA;color:#71393B;border-color:#C5A19A}

/* Admin dossier + proof viewer */
.dossier-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px 18px;background:#FAF6EE;padding:14px;border:1px solid #1A12171E;margin:12px 0}
.dossier-q{margin:12px 0;padding-top:10px;border-top:1px solid #1A12171A}
.dossier-q b{font-family:Cinzel,serif;font-size:.8rem;letter-spacing:.05em;text-transform:uppercase;color:#2F6B34;display:block;margin-bottom:4px}
.lightbox{position:fixed;inset:0;background:rgba(26,18,23,0.92);z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px}
.lightbox img{max-width:94vw;max-height:82vh;object-fit:contain;border:2px solid #EDE6D6}
.lightbox-bar{margin-top:14px;display:flex;gap:12px;align-items:center;color:#EDE6D6;flex-wrap:wrap}

@media(min-width:1920px){
  .apply-top,.apply-card{max-width:980px}
}
@media(max-width:767px){
  .wrap{flex-direction:column}
  .side{width:100%;display:flex;flex-wrap:wrap;gap:4px;padding:10px}
  .side .brand{width:100%;margin:4px}
  .side button,.side a{width:auto}
  .main{padding:16px}
  .apply-card{padding:22px 16px}
  .stepper{grid-template-columns:1fr 1fr}
  .f-grid,.review-grid{grid-template-columns:1fr}
}

@media(max-width:480px){
  .box{margin:24px auto;padding:22px 16px}
  .apply-shell{padding:18px 12px 48px}
  .apply-card{padding:20px 14px}
  .step-btn{padding:9px 10px}
  .step-btn .sl{font-size:.86rem}
  .apply-actions{flex-direction:column;align-items:stretch}
  .apply-actions .btn,.apply-actions .toolbar,.apply-actions .toolbar .btn{width:100%}
  .box .toolbar .btn{width:100%}
}

/* Veritas administration dashboard: Willow-inspired structure, Veritas palette */
.admin-layout{min-height:100vh;display:flex;background:#EDE6D6;color:#1A1217;font:15px/1.55 Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.admin-sidebar{width:258px;min-width:258px;height:100vh;position:sticky;top:0;display:flex;flex-direction:column;overflow:hidden;background:#1A1217;border-right:1px solid #51464a;padding:19px 13px 13px;color:#EDE6D6}
.admin-brand{padding:5px 10px 21px;border-bottom:1px solid #51464a}
.admin-wordmark{font-family:Cinzel,Georgia,serif;font-weight:700;font-size:19px;letter-spacing:.075em;color:#EDE6D6}
.admin-wordmark span{color:#BAB1A0}
.admin-brand-sub{margin-top:4px;font-size:10px;letter-spacing:.22em;color:#BAB1A0;text-transform:uppercase}
.admin-nav-scroll{flex:1;min-height:0;overflow-y:auto;padding:13px 0 18px}
.admin-nav-group{margin:0 0 17px}
.admin-nav-group-title{padding:0 12px 7px;color:#BAB1A0;font-size:10px;font-weight:700;letter-spacing:.19em;text-transform:uppercase}
.admin-nav-item{width:100%;display:flex;align-items:center;gap:12px;min-height:43px;margin:2px 0;padding:9px 12px;border:0;border-radius:8px;background:transparent;color:#D7CCBD;font:inherit;text-align:left;cursor:pointer;position:relative}
.admin-nav-item svg{color:#BAB1A0;flex:0 0 auto}
.admin-nav-item:hover{background:#30262B;color:#EDE6D6}
.admin-nav-item.active{background:#30262B;color:#EDE6D6;font-weight:650}
.admin-nav-item.active:before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:4px;background:#2F6B34}
.admin-nav-item.active svg{color:#EDE6D6}
.admin-sidebar-footer{border-top:1px solid #51464a;padding-top:12px}
.admin-profile{display:flex;align-items:center;gap:10px;padding:10px 9px;border:1px solid #51464a;background:#30262B;border-radius:9px;min-width:0}
.admin-avatar{width:34px;height:34px;flex:0 0 auto;border-radius:50%;display:grid;place-items:center;background:#51464a;color:#EDE6D6;font-size:11px;font-weight:750;border:1px solid #BAB1A0}
.admin-profile-copy{min-width:0;display:flex;flex-direction:column;line-height:1.35}
.admin-profile-copy strong{font-size:12px;color:#EDE6D6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.admin-profile-copy span{font-size:11px;color:#BAB1A0;margin-top:3px}
.admin-site-link{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 9px 2px;color:#D7CCBD;text-decoration:none;font-size:12px}
.admin-site-link span{display:flex;align-items:center;gap:8px}
.admin-site-link:hover{color:#EDE6D6}
.admin-main-column{flex:1;min-width:0;display:flex;flex-direction:column;background:#EDE6D6}
.admin-topbar{height:70px;min-height:70px;position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:18px;padding:0 30px;background:rgba(237,230,214,.97);backdrop-filter:blur(14px);border-bottom:1px solid #BAB1A0}
.admin-breadcrumb{display:flex;align-items:center;gap:10px;min-width:0;color:#80766F;font-size:12px;letter-spacing:.12em;text-transform:uppercase}
.admin-breadcrumb svg{color:#9B9086}
.admin-breadcrumb strong{color:#1A1217;font-size:14px;letter-spacing:0;text-transform:none;white-space:nowrap}
.admin-top-actions{display:flex;align-items:center;gap:10px;flex:0 0 auto}
.admin-role-pill{display:inline-flex;align-items:center;gap:7px;border:1px solid #BAB1A0;background:#F7F2E6;color:#51464A;border-radius:99px;padding:6px 11px;font-size:10px;font-weight:700;letter-spacing:.12em}
.admin-role-dot{width:7px;height:7px;border-radius:50%;background:#2F6B34;box-shadow:0 0 0 3px #2F6B3418}
.admin-top-link{display:inline-flex;align-items:center;gap:7px;padding:8px 11px;border:1px solid #BAB1A0;border-radius:8px;color:#51464A;text-decoration:none;font-size:12px}
.admin-top-link:hover{background:#E5DDCF;color:#1A1217}
.admin-topbar .btn{min-height:35px;padding:7px 12px;font-size:12px}
.admin-content{width:100%;padding:29px 30px 52px;min-width:0;background:#EDE6D6}
.admin-layout h1,.admin-layout h2,.admin-layout h3,.admin-layout h4{font-family:Cinzel,Georgia,serif;letter-spacing:0;color:#1A1217}
.admin-layout h1{font-size:28px;line-height:1.2;margin:0 0 8px;font-weight:680}
.admin-layout h2{font-size:23px;line-height:1.25;margin:0 0 8px;font-weight:670}
.admin-layout h3{font-size:16px;font-weight:650}
.admin-layout p{color:#61575A}
.admin-page{display:flex;flex-direction:column;gap:18px}
.admin-page-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:1px}
.admin-page-heading p{margin:4px 0 0;max-width:720px}
.admin-kicker{margin:0 0 7px!important;color:#756B64!important;font-size:10px!important;font-weight:750;letter-spacing:.2em;text-transform:uppercase}
.admin-stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}
.admin-stat-card{min-width:0;padding:16px 17px;border:1px solid #BAB1A0;border-radius:10px;background:#F7F2E6;box-shadow:0 5px 18px rgba(26,18,23,.045)}
.admin-stat-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.admin-stat-label{display:block;color:#756B64;font-size:10px;font-weight:700;letter-spacing:.13em;text-transform:uppercase}
.admin-stat-icon{color:#80766F}
.admin-stat-value{display:block;margin-top:8px;color:#1A1217;font-size:29px;line-height:1.15;font-weight:650;font-variant-numeric:tabular-nums}
.admin-filter-panel,.admin-panel{padding:18px;border:1px solid #BAB1A0;border-radius:11px;background:#F7F2E6}
.admin-filter-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
.admin-filter-heading .admin-kicker{margin:0!important}
.admin-filter-count{color:#756B64;font-size:11px}
.admin-filter-grid{display:grid;grid-template-columns:minmax(220px,1.5fr) repeat(2,minmax(150px,1fr));gap:11px;align-items:center}
.admin-filter-grid-wide{grid-template-columns:minmax(210px,1.5fr) repeat(2,minmax(140px,1fr))}
.admin-layout input:not([type=checkbox]):not([type=radio]),.admin-layout select,.admin-layout textarea{background:#FBF8F1;color:#1A1217;border:1px solid #BAB1A0;border-radius:8px;font:inherit;padding:10px 12px;max-width:100%}
.admin-layout input::placeholder,.admin-layout textarea::placeholder{color:#8D8379}
.admin-layout input:focus,.admin-layout select:focus,.admin-layout textarea:focus{outline:none;border-color:#2F6B34;box-shadow:0 0 0 3px #2F6B3416}
.admin-toolbar-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:13px}
.admin-layout .toolbar{gap:9px}
.admin-layout .btn{background:#1A1217;color:#EDE6D6;border:1px solid #1A1217;border-radius:8px;padding:9px 14px;font-family:inherit;font-size:13px;font-weight:650;letter-spacing:0;text-transform:none;box-shadow:none}
.admin-layout .btn:hover{background:#30262B;border-color:#30262B}
.admin-layout .btn.ghost{background:transparent;color:#1A1217;border:1px solid #8E837D}
.admin-layout .btn.ghost:hover{background:#E5DDCF;color:#1A1217;border-color:#51464A}
.admin-layout .btn.red{background:#6B3438;border-color:#6B3438;color:#FFF0ED}
.admin-layout .btn.red:hover{background:#54282C}
.admin-layout .btn:disabled{opacity:.45}
.admin-layout .card{background:#FBF8F1;color:#1A1217;border:1px solid #BAB1A0;border-radius:10px;border-left:1px solid #BAB1A0;box-shadow:none}
.admin-layout .card p,.admin-layout .card span{color:inherit}
.admin-layout .card b.stat{color:#1A1217;font-size:30px}
.admin-layout .badge{background:#E5DDCF;color:#51464A;border:1px solid #BAB1A0;border-radius:99px;font-family:inherit;font-size:10px;letter-spacing:.04em}
.admin-layout .badge.g{background:#E6EDE2;color:#2F6B34;border-color:#9CAF91}
.admin-layout .badge.r{background:#F0DFDA;color:#71393B;border-color:#C5A19A}
.admin-layout .msg{color:#2F6B34}
.admin-layout .err{background:#F1DFDC;border-left-color:#8A2B2B;color:#6B1F1F}
.admin-layout .tw{border:1px solid #BAB1A0;border-radius:10px;background:#FBF8F1}
.admin-layout table{color:#1A1217;font-size:13px}
.admin-layout td,.admin-layout th{border-bottom:1px solid #D2C9BB;padding:12px 11px}
.admin-layout th{color:#51464A;background:#E5DDCF;font-family:inherit;font-size:10px;letter-spacing:.13em}
.admin-layout tbody tr:hover{background:#F1EBDD}
.admin-layout .tabs button{color:#51464A;border-color:#BAB1A0}
.admin-layout .tabs button.on{background:#1A1217;color:#EDE6D6}
.admin-layout .application-card{margin:0 0 12px!important;padding:17px 18px}
.admin-layout .dossier-grid{background:#F1EBDD;border:1px solid #BAB1A0;border-radius:8px}
.admin-layout .dossier-q{border-top-color:#D2C9BB}
.admin-layout .dossier-q b{color:#2F6B34}
.admin-layout .review-k{color:#756B64}
.admin-empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:190px;padding:30px;border:1px solid #BAB1A0;border-radius:11px;background:#F7F2E6;text-align:center}
.admin-empty-state svg{color:#756B64}
.admin-empty-state strong{color:#1A1217;font-size:15px}
.admin-empty-state p{margin:0;color:#756B64;font-size:13px}
.admin-activity{margin-top:20px}
.admin-activity-list{display:grid;gap:0}
.admin-activity-row{display:flex;justify-content:space-between;gap:14px;padding:11px 0;border-bottom:1px solid #D2C9BB;color:#1A1217;font-size:13px}
.admin-activity-row:last-child{border-bottom:0}
.admin-activity-row time{color:#756B64;white-space:nowrap;font-size:11px}
.admin-layout .box{background:#F7F2E6;color:#1A1217;border:1px solid #BAB1A0;box-shadow:none}
@media(max-width:1100px){.admin-sidebar{width:232px;min-width:232px}.admin-content{padding:24px 22px}.admin-topbar{padding:0 22px}.admin-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){
 .admin-layout{display:block}.admin-sidebar{position:relative;width:100%;min-width:0;height:auto;padding:12px 12px 8px}
 .admin-brand{padding:3px 7px 12px}.admin-nav-scroll{display:flex;gap:13px;overflow-x:auto;overflow-y:hidden;padding:9px 0 5px}
 .admin-nav-group{display:flex;align-items:center;gap:4px;margin:0;flex:0 0 auto}.admin-nav-group-title{display:none}
 .admin-nav-item{width:auto;min-height:38px;white-space:nowrap;padding:8px 10px;font-size:12px}
 .admin-nav-item.active:before{top:auto;right:8px;bottom:0;left:8px;width:auto;height:2px}
 .admin-sidebar-footer{display:none}.admin-topbar{position:relative;height:auto;min-height:58px;padding:10px 14px;align-items:flex-start;flex-direction:column;gap:9px}
 .admin-top-actions{flex-wrap:wrap}.admin-content{padding:20px 14px 36px}
 .admin-page-heading{flex-direction:column}.admin-filter-grid,.admin-filter-grid-wide{grid-template-columns:1fr}
}
@media(max-width:480px){.admin-stat-grid{grid-template-columns:1fr 1fr;gap:8px}.admin-stat-card{padding:12px}.admin-stat-value{font-size:24px}.admin-top-link{padding:7px 9px}}
`;

function parseCSV(t:string){const rows:string[][]=[];let r:string[]=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'&&t[i+1]==='"'){c+='"';i++}else if(ch==='"')q=false;else c+=ch}else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))rows.push(r);r=[]}else c+=ch}r.push(c);if(r.some(x=>x.trim()))rows.push(r);return rows}

// ---------- Sign in / create account (email + password, no email confirmation step) ----------

function Auth({recovery,path,initialMessage,initialIsError}:any){
  const [mode,setMode]=useState<AuthMode>(()=>resolveInitialAuthMode(path,Boolean(recovery)));
  const [email,setEmail]=useState('');
  const [pw,setPw]=useState('');
  const [pw2,setPw2]=useState('');
  const [msg,setMsg]=useState(initialMessage||'');
  const [isErr,setIsErr]=useState(Boolean(initialIsError));
  const [resendEmail,setResendEmail]=useState('');
  const [busy,setBusy]=useState(false);
  const [signupWelcome,setSignupWelcome]=useState<{email:string;notice?:string}|null>(null);

  useEffect(()=>{
    if(recovery)setMode('reset');
    else setMode(prev=>{
      const norm=normalizeAuthPath(path);
      if(norm==='/signup'&&prev==='in')return 'up';
      if(norm==='/login'&&prev==='up')return 'in';
      return prev;
    });
  },[recovery,path]);

  useEffect(()=>{
    if(initialMessage){setMsg(initialMessage);setIsErr(Boolean(initialIsError))}
  },[initialMessage,initialIsError]);

  const switchMode=(next:AuthMode)=>{
    setMode(next);
    setMsg('');
    setIsErr(false);
    setResendEmail('');
    setSignupWelcome(null);
    const norm=normalizeAuthPath(location.pathname);
    if(norm==='/login'||norm==='/signup'){
      const target=next==='up'?'/signup':'/login';
      if(norm!==target)window.history.replaceState(null,'',target);
    }
  };

  const resendConfirmation=async()=>{
    const target=(resendEmail||email).trim().toLowerCase();
    if(!target)return;
    setBusy(true);
    const {error}=await sb.auth.resend({
      type:'signup',
      email:target,
      options:{emailRedirectTo:location.origin+'/login'}
    });
    setBusy(false);
    if(error){
      const mapped=mapAuthErrorMessage('up',error);
      setIsErr(true);
      setMsg(mapped.message);
      setSignupWelcome(current=>current?{...current,notice:mapped.message}:current);
    }else{
      setIsErr(false);
      const notice=`Confirmation email sent to ${target}. Check your inbox and spam folder.`;
      setMsg(notice);
      setSignupWelcome(current=>current?{...current,notice}:current);
    }
  };

  const go=async(e:any)=>{
    e.preventDefault();
    setMsg('');
    setIsErr(false);
    setResendEmail('');
    const em=email.trim().toLowerCase();
    const validationErr=validateAuthSubmission(mode,em,pw,pw2);
    if(validationErr){
      setIsErr(true);
      setMsg(validationErr);
      return;
    }

    setBusy(true);
    try{
      if(mode==='in'){
        const {error}=await sb.auth.signInWithPassword({email:em,password:pw});
        if(error){
          const mapped=mapAuthErrorMessage('in',error);
          setIsErr(true);
          setMsg(mapped.message);
          if(mapped.showResend)setResendEmail(em);
        }
      }else if(mode==='up'){
        try{sessionStorage.setItem(SIGNUP_WELCOME_KEY,'1')}catch{}
        const result=await sb.auth.signUp({
          email:em,
          password:pw,
          options:{emailRedirectTo:location.origin+'/login'}
        });
        const outcome=resolveSignupOutcome(result);
        if(outcome.status==='signed_in'){
          setMsg('');
          setIsErr(false);
          window.dispatchEvent(new Event(SIGNUP_WELCOME_EVENT));
        }else{
          try{sessionStorage.removeItem(SIGNUP_WELCOME_KEY)}catch{}
          setMsg(outcome.message);
          setIsErr(outcome.status==='error'||outcome.status==='already_registered');
          if(outcome.canResend)setResendEmail(em);
          if(outcome.status==='confirm_email')setSignupWelcome({email:em});
        }
      }else if(mode==='forgot'){
        const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+'/login'});
        if(error){
          const mapped=mapAuthErrorMessage('forgot',error);
          setIsErr(true);
          setMsg(mapped.message);
        }else{
          setIsErr(false);
          setMsg('If that email has an account, a reset link is on its way. Check your inbox and spam folder.');
        }
      }else{
        const {error}=await sb.auth.updateUser({password:pw});
        if(error){
          const mapped=mapAuthErrorMessage('reset',error);
          setIsErr(true);
          setMsg(mapped.message);
        }else{
          setIsErr(false);
          setMsg('Password updated. Redirecting to your account...');
          setTimeout(()=>{location.href='/account'},800);
        }
      }
    }finally{
      setBusy(false);
    }
  };

  const t:Record<AuthMode,string>={in:'Sign in',up:'Create account',forgot:'Reset password',reset:'Choose a new password'};
  if(signupWelcome)return <WelcomeExperience
    name={signupWelcome.email.split('@')[0]}
    email={signupWelcome.email}
    message="Your email is on the approved Veritas MUN team list, and your account registration has been received."
    nextStep={signupWelcome.notice||'We sent a confirmation link to your inbox. Open that email and confirm your address before signing in.'}
    actionLabel="Back to sign in"
    onAction={()=>switchMode('in')}
    secondaryLabel="Resend confirmation email"
    onSecondary={()=>void resendConfirmation()}
  />;
  return <form className="box" onSubmit={go}><h2 style={{margin:0}}>Veritas MUN</h2><h3>{t[mode]}</h3>
    {mode==='up'&&<p>Use the email you gave on the team form. Choose a password (at least {MIN_AUTH_PASSWORD_LENGTH} characters) and confirm your email before signing in.</p>}
    {mode!=='reset'&&<input type="email" required placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} aria-label="Email" autoComplete="email"/>}
    {mode!=='forgot'&&<input type="password" required minLength={mode==='up'||mode==='reset'?MIN_AUTH_PASSWORD_LENGTH:undefined} placeholder={mode==='in'?'Password':'New password'} value={pw} onChange={e=>setPw(e.target.value)} aria-label="Password" autoComplete={mode==='in'?'current-password':'new-password'}/>}
    {(mode==='up'||mode==='reset')&&<input type="password" required minLength={MIN_AUTH_PASSWORD_LENGTH} placeholder="Repeat password" value={pw2} onChange={e=>setPw2(e.target.value)} aria-label="Repeat password" autoComplete="new-password"/>}
    <div className="toolbar" style={{margin:'10px 0 0'}}>
      <button className="btn" disabled={busy} aria-busy={busy}>{busy?'Please wait...':t[mode]}</button>
      {resendEmail&&<button type="button" className="btn ghost" disabled={busy} aria-busy={busy} onClick={resendConfirmation}>Resend confirmation email</button>}
    </div>
    <div className={isErr?'err':'msg'} role={isErr?'alert':'status'}>{msg}</div>
    {mode!=='reset'&&<div className="toolbar">{mode!=='in'&&<a href="/login" onClick={e=>{e.preventDefault();switchMode('in')}}>Sign in</a>}{mode!=='up'&&<a href="/signup" onClick={e=>{e.preventDefault();switchMode('up')}}>Create account</a>}{mode==='in'&&<a href="#" onClick={e=>{e.preventDefault();switchMode('forgot')}}>Forgot password?</a>}</div>}</form>;
}

// ---------- Public application form (/apply) ----------

const ALL_TRACK_IDS:readonly ApplicationTrackId[]=['Volunteers','Security','Press'];

function Apply(){
  const [track,setTrack]=useState<ApplicationTrackId>(()=>resolveApplicationTrack(location.search));
  const [settings,setSettings]=useState<ApplicationSettings>(DEFAULT_APPLICATION_SETTINGS);
  const [loadingSettings,setLoadingSettings]=useState<boolean>(true);

  useEffect(()=>{
    let active=true;
    sb.from('site_content')
      .select('key, value')
      .eq('key','application_settings')
      .maybeSingle()
      .then(({data}:any)=>{
        if(!active)return;
        setSettings(normalizeApplicationSettings(data?.value));
        setLoadingSettings(false);
      })
      .catch(()=>{
        if(active)setLoadingSettings(false);
      });
    return()=>{active=false};
  },[]);

  const switchTrack=(next:ApplicationTrackId)=>{
    setTrack(next);
    const url=new URL(location.href);
    url.searchParams.set('track',APPLICATION_TRACK_CONFIGS[next].slug);
    window.history.replaceState(null,'',url.pathname+url.search);
  };

  if(loadingSettings){
    return <div className="apply-shell">
      <div className="apply-top">
        <a className="brand-link" href="/">Veritas MUN</a>
        <a className="back-link" href="/">&larr; Back to Veritas MUN</a>
      </div>
      <div className="apply-card" style={{maxWidth:680}}>
        <p className="apply-kicker">Veritas MUN</p>
        <h1 className="apply-title">Checking application status...</h1>
      </div>
    </div>;
  }

  const activeConfig=APPLICATION_TRACK_CONFIGS[track];
  const isOpen=isTrackCurrentlyOpen(settings,track);
  const otherOpenTracks=ALL_TRACK_IDS
    .filter(id=>{
      if(id===track)return false;
      const cfg=APPLICATION_TRACK_CONFIGS[id];
      return settings[cfg.settingsKey].visible&&isTrackCurrentlyOpen(settings,id);
    })
    .map(id=>({id,label:APPLICATION_TRACK_CONFIGS[id].switchLabel}));

  if(!isOpen){
    return <div className="apply-shell">
      <div className="apply-top">
        <a className="brand-link" href="/">Veritas MUN</a>
        <div className="apply-top-links">
          {otherOpenTracks.map(item=>(
            <button key={item.id} type="button" className="back-link" onClick={()=>switchTrack(item.id)}>{item.label}</button>
          ))}
          <a className="back-link" href="/">&larr; Back to Veritas MUN</a>
        </div>
      </div>
      <div className="apply-card" style={{maxWidth:680}}>
        <div className="tag r" style={{marginBottom:12}}>
          {activeConfig.title} &mdash; {formatTrackStatusLabel(false)}
        </div>
        <p className="apply-kicker">{activeConfig.kicker}</p>
        <h1 className="apply-title">Applications are currently closed</h1>
        <p className="apply-sub">
          The {activeConfig.kicker} is not currently accepting new submissions. Please check back on the Veritas MUN homepage for updates.
        </p>
        <div className="toolbar" style={{marginTop:24}}>
          <a className="btn" href="/">Back to Veritas MUN</a>
          {otherOpenTracks.map(item=>(
            <button key={item.id} type="button" className="btn ghost" onClick={()=>switchTrack(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>;
  }

  return <ApplicationForm
    sb={sb}
    config={activeConfig}
    switchTracks={otherOpenTracks}
    onSwitchTrack={switchTrack}
  />;
}

function Account({me}:any){
  const [ann,setAnn]=useState<any[]>([]);
  useEffect(()=>{sb.from('announcements').select('*').order('created_at',{ascending:false}).then(({data}:any)=>setAnn(data||[]))},[]);
  const canScan=isQrScannerAuthorizedProfile(me);
  return <div className="main" style={{maxWidth:760,margin:'0 auto'}}>
    <h1>Welcome, {(me.full_name||'').split(' ')[0]}</h1>
    <div className="card"><b style={{fontSize:'1.4rem'}}>{me.full_name}</b>{me.position||'Member'}{me.department?' \u00b7 '+me.department:''}<br/>Access level: {me.role}</div>
    <h2>Announcements</h2>{ann.length?ann.map(a=><div className="card" key={a.id} style={{marginBottom:12}}><h3 style={{margin:0}}>{a.title}</h3><p style={{whiteSpace:'pre-wrap'}}>{a.body}</p></div>):<p>No announcements yet.</p>}
    <div className="toolbar">
      {(me.role==='admin'||me.role==='head')&&<a className="btn" href="/admin">{me.role==='admin'?'Admin panel':'Department portal'}</a>}
      <a className="btn ghost" href="/staff">Workspace &amp; Shifts</a>
      <a className="btn ghost" href="/pass">My QR Pass</a>
      {canScan&&<a className="btn ghost" href="/scanner">Live QR Scanner</a>}
      <a className="btn ghost" href="/">Back to site</a>
      <button className="btn ghost" onClick={()=>sb.auth.signOut()}>Sign out</button>
    </div></div>;
}

// Application dossier review is modularized in ./components/ApplicationsReviewView.tsx
function Crud({table,cols,order='created_at',log,pre}:any){
  const [rows,setRows]=useState<any[]>([]);const [q,setQ]=useState('');const [neu,setNeu]=useState<any>({});const [msg,setMsg]=useState('');
  const load=useCallback(async()=>{const {data,error}=await sb.from(table).select('*').order(order,{ascending:order!=='created_at'});if(error)setMsg(error.message);setRows(data||[])},[table,order]);
  useEffect(()=>{load()},[load]);
  const save=async(id:any,k:string,v:any)=>{const {error}=await sb.from(table).update({[k]:v}).eq('id',id);setMsg(error?error.message:'Saved');if(!error){log(`update ${table}`,{id,field:k});load()}};
  const add=async()=>{const {error}=await sb.from(table).insert(neu);setMsg(error?error.message:'Added');if(!error){log(`add ${table}`,neu);setNeu({});load()}};
  const del=async(id:any)=>{if(!confirm('Delete this row? This cannot be undone.'))return;const {error}=await sb.from(table).delete().eq('id',id);setMsg(error?error.message:'Deleted');if(!error){log(`delete ${table}`,{id});load()}};
  const shown=rows.filter(r=>!q||JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  const cell=(r:any,c:any)=>{const key=r.id+String(r[c.k]);
    if(c.t==='bool')return <input key={key} type="checkbox" defaultChecked={!!r[c.k]} onChange={e=>save(r.id,c.k,e.target.checked)}/>;
    if(c.t==='area')return <textarea key={key} defaultValue={r[c.k]||''} onBlur={e=>e.target.value!==(r[c.k]||'')&&save(r.id,c.k,e.target.value)}/>;
    return <input key={key} type={c.t==='num'?'number':'text'} defaultValue={r[c.k]??''} style={{width:c.t==='num'?80:170}} onBlur={e=>{const v=c.t==='num'?Number(e.target.value):e.target.value;v!==r[c.k]&&save(r.id,c.k,v)}}/>};
  return <div>{pre}<div className="toolbar"><input placeholder="Search" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search"/><span className="msg">{msg}</span></div>
    <div className="tw"><table><thead><tr>{cols.map((c:any)=><th key={c.k}>{c.l}</th>)}<th/></tr></thead><tbody>
      {shown.map(r=><tr key={r.id}>{cols.map((c:any)=><td key={c.k}>{cell(r,c)}</td>)}<td><button className="btn red" onClick={()=>del(r.id)}>Delete</button></td></tr>)}
      <tr>{cols.map((c:any)=><td key={c.k}>{c.t==='bool'?<input type="checkbox" checked={neu[c.k]??true} onChange={e=>setNeu({...neu,[c.k]:e.target.checked})}/>:c.t==='area'?<textarea value={neu[c.k]||''} onChange={e=>setNeu({...neu,[c.k]:e.target.value})}/>:<input placeholder={'New '+c.l.toLowerCase()} type={c.t==='num'?'number':'text'} value={neu[c.k]??''} style={{width:c.t==='num'?80:170}} onChange={e=>setNeu({...neu,[c.k]:c.t==='num'?Number(e.target.value):e.target.value})}/>}</td>)}<td><button className="btn" onClick={add}>Add</button></td></tr>
    </tbody></table></div></div>;
}

function Roster({log}:any){
  const [tick,setTick]=useState(0);const [msg,setMsg]=useState('');
  const importCsv=async(f:File)=>{const rows=parseCSV(await f.text());const head=rows[0].map(h=>h.trim().toLowerCase());const ix=(n:string)=>head.indexOf(n);
    if(ix('email')<0||ix('full_name')<0){setMsg('CSV needs columns: full_name, email, phone, department, position');return}
    const seen=new Set<string>();const bad:string[]=[];const out:any[]=[];
    rows.slice(1).forEach((r,i)=>{const email=(r[ix('email')]||'').trim().toLowerCase();const name=(r[ix('full_name')]||'').trim();
      if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){bad.push('row '+(i+2));return}if(seen.has(email)){bad.push('duplicate row '+(i+2));return}seen.add(email);
      out.push({full_name:name,email,phone:ix('phone')>=0?(r[ix('phone')]||'').trim():'',department:ix('department')>=0?(r[ix('department')]||'').trim():'',position:ix('position')>=0?((r[ix('position')]||'').trim()||'Member'):'Member'})});
    if(!out.length){setMsg('Nothing valid to import. Skipped: '+bad.join(', '));return}
    if(!confirm(`Import ${out.length} people? ${bad.length} rows will be skipped (missing or invalid email, or duplicates).`))return;
    const {error}=await sb.from('roster').upsert(out,{onConflict:'email'});setMsg(error?error.message:`Imported ${out.length}. Skipped: ${bad.join(', ')||'none'}`);
    if(!error){log('import roster',{count:out.length,skipped:bad.length});setTick(tick+1)}};
  const exportCsv=async()=>{const {data}=await sb.from('roster').select('full_name,email,phone,department,position');const h=['full_name','email','phone','department','position'];
    const csv=[h.join(',')].concat((data||[]).map((r:any)=>h.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))).join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='roster.csv';a.click();log('export roster')};
  return <div><h2>Roster</h2><p>Only emails on this list can create a direct team account. Position titles from the team sheet are preserved: Head, Co-head, SG, DSG and USG receive department-head access. Full administrator access is separate and is only assigned through an explicit admin flag; being in IT or Secretaries does not automatically grant it. New roster accounts are created active, and account access can be managed in Accounts.</p>
    <div className="toolbar"><label className="btn ghost">Import CSV<input type="file" accept=".csv" hidden onChange={e=>e.target.files?.[0]&&importCsv(e.target.files[0])}/></label><button className="btn ghost" onClick={exportCsv}>Export CSV</button><span className="msg">{msg}</span></div>
    <Crud key={tick} table="roster" order="full_name" log={log} cols={[{k:'full_name',l:'Name'},{k:'email',l:'Email'},{k:'phone',l:'Phone'},{k:'department',l:'Department'},{k:'position',l:'Position'}]}/></div>;
}


const DEFAULTS:any={hero_tagline:'Where diplomacy meets truth.',about_text:'',committees:{tba:true,items:[]},schedule:{tba:true,items:[]},faq:{tba:true,items:[]},register:{tba:true,link:''}};
function Content({log}:any){
  const [rows,setRows]=useState<any[]>([]);const [msg,setMsg]=useState('');const [nk,setNk]=useState('');
  const load=useCallback(async()=>{const {data}=await sb.from('site_content').select('*').order('key');setRows(data||[])},[]);useEffect(()=>{load()},[load]);
  const put=async(key:string,raw:any)=>{let value=raw;if(typeof raw==='string'){try{value=JSON.parse(raw)}catch{value=raw}}
    const {error}=await sb.from('site_content').upsert({key,value,updated_at:new Date().toISOString()});setMsg(error?error.message:`Saved "${key}"`);if(!error){log('update content',{key});load()}};
  const del=async(key:string)=>{if(!confirm(`Delete "${key}"?`))return;const {error}=await sb.from('site_content').delete().eq('key',key);setMsg(error?error.message:'Deleted');if(!error){log('delete content',{key});load()}};
  const seed=async()=>{for(const k of Object.keys(DEFAULTS))if(!rows.find(r=>r.key===k))await put(k,DEFAULTS[k])};
  return <div><h2>Site content</h2><p>Text and settings for the public site. Plain text is saved as text. Sections use JSON, for example <code>{'{"tba":false,"items":[...]}'}</code>.</p>
    <div className="toolbar"><button className="btn ghost" onClick={seed}>Add default keys</button><input placeholder="new key" value={nk} onChange={e=>setNk(e.target.value.replace(/\W/g,'_'))}/><button className="btn" onClick={()=>{if(nk){put(nk,'');setNk('')}}}>Add key</button><span className="msg">{msg}</span></div>
    {rows.map(r=>{const v=typeof r.value==='string'?r.value:JSON.stringify(r.value,null,1);return <div className="card" key={r.key+v} style={{marginBottom:12}}><b style={{fontSize:'1.1rem'}}>{r.key}</b>
      <textarea id={'k_'+r.key} defaultValue={v}/><div className="toolbar"><button className="btn" onClick={()=>put(r.key,(document.getElementById('k_'+r.key) as HTMLTextAreaElement).value)}>Save</button><button className="btn red" onClick={()=>del(r.key)}>Delete</button></div></div>})}</div>;
}

function Overview(){
  const [n,setN]=useState<any>({});
  const [recent,setRecent]=useState<any[]>([]);
  useEffect(()=>{(async()=>{
    const c=async(t:string,f?:any)=>{let q=sb.from(t).select('id',{count:'exact',head:true});if(f)q=f(q);return (await q).count||0};
    const [r,p,pend,wait,appr]=await Promise.all([
      c('roster'),c('profiles'),
      c('applications',(q:any)=>q.eq('status','pending')),
      c('applications',(q:any)=>q.eq('status','pending').not('recommendation','is',null)),
      c('profiles',(q:any)=>q.eq('active',false))
    ]);
    setN({r,p,w:Math.max(r-p,0),pend,wait,appr});
    const {data}=await sb.from('audit_log').select('*').order('created_at',{ascending:false}).limit(8);
    setRecent(data||[]);
  })()},[]);
  return <div className="admin-page">
    <div className="admin-page-heading">
      <div><p className="admin-kicker">VERITAS MUN / ADMINISTRATION</p><h1>Executive overview</h1><p>A central view of team access, application progress and recent administration activity.</p></div>
    </div>
    <div className="admin-stat-grid">
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">Accounts awaiting approval</span><UserRound className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.appr??'-'}</strong></div>
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">Pending applications</span><ClipboardList className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.pend??'-'}</strong></div>
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">Awaiting final decision</span><History className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.wait??'-'}</strong></div>
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">On the team roster</span><Users className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.r??'-'}</strong></div>
    </div>
    <div className="admin-stat-grid">
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">Registered accounts</span><UserRound className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.p??'-'}</strong></div>
      <div className="admin-stat-card"><div className="admin-stat-top"><span className="admin-stat-label">Not registered yet</span><Users className="admin-stat-icon" size={17}/></div><strong className="admin-stat-value">{n.w??'-'}</strong></div>
    </div>
    <div className="admin-panel admin-activity">
      <p className="admin-kicker">ADMINISTRATION / HISTORY</p><h2>Recent activity</h2>
      {recent.length?<div className="admin-activity-list">{recent.map(x=><div className="admin-activity-row" key={x.id}><span>{x.action}</span><time>{new Date(x.created_at).toLocaleString()}</time></div>)}</div>:<div className="admin-empty-state"><History size={22}/><strong>No activity recorded yet</strong><p>Changes made in the admin portal will appear here.</p></div>}
    </div>
  </div>;
}
const TAB_ICON_MAP:Record<PortalTabId,any>={
  overview:LayoutDashboard,
  applications:ClipboardList,
  applications_management:SlidersHorizontal,
  hr_invites:UserPlus,
  email_center:Mail,
  announcements:Megaphone,
  qr_attendance:QrCode,
  qr_scanner:ScanLine,
  my_pass:QrCode,
  operations:Briefcase,
  departments:Building2,
  roster:Users,
  signup_emails:MailCheck,
  accounts:UserRound,
  support_access:ShieldCheck,
  audit_log:History,
  committees_management:Landmark,
  conference_cms:CalendarDays,
  team_cards:Users
};

const GROUP_ORDER=['Operations','Applications & HR','Communications','QR & Floor','Team & Governance','Website CMS'] as const;

function resolvePreferredTab(path:string,tabs:{id:PortalTabId}[]):PortalTabId{
  const norm=normalizeAuthPath(path);
  const has=(id:PortalTabId)=>tabs.some(t=>t.id===id);
  if(norm==='/pass'&&has('my_pass'))return 'my_pass';
  if(norm==='/scanner'&&has('qr_scanner'))return 'qr_scanner';
  if(norm==='/staff'){
    if(has('operations'))return 'operations';
    if(has('my_pass'))return 'my_pass';
  }
  return tabs[0]?.id||'my_pass';
}

function Admin({me,path}:any){
  const admin=me.role==='admin';
  const [supportAuthorized,setSupportAuthorized]=useState(false);
  const [activeSupportSession,setActiveSupportSession]=useState<SupportAccessSession|null>(null);

  useEffect(()=>{
    if(!admin){
      setSupportAuthorized(false);
      setActiveSupportSession(null);
      return;
    }
    let mounted=true;
    (async()=>{
      try{
        const {data,error}=await sb.rpc('get_support_access_status');
        if(!mounted||error||!data)return;
        setSupportAuthorized(Boolean(data.authorized));
        if(data.active_session&&data.active_session.status==='active'){
          setActiveSupportSession(data.active_session as SupportAccessSession);
        }
      }catch{
        // Support access RPC may not exist on unmigrated DBs; keep disabled cleanly
      }
    })();
    return()=>{mounted=false};
  },[admin,me.id]);

  const authorizedTabs=useMemo(
    ()=>getAuthorizedManagementTabs(me,{supportAuthorized}),
    [me,supportAuthorized]
  );
  const [tab,setTab]=useState<PortalTabId>(()=>resolvePreferredTab(path,authorizedTabs));

  useEffect(()=>{
    if(!authorizedTabs.some(t=>t.id===tab)){
      setTab(resolvePreferredTab(path,authorizedTabs));
    }
  },[authorizedTabs,tab,path]);

  useEffect(()=>{
    const norm=normalizeAuthPath(path);
    if(norm==='/pass'||norm==='/scanner'||norm==='/staff'){
      setTab(resolvePreferredTab(norm,authorizedTabs));
    }
  },[path,authorizedTabs]);

  const log=useCallback((action:string,details:any={})=>sb.from('audit_log').insert({user_id:me.id,action,details}),[me.id]);

  if(normalizeAuthPath(path)==='/scanner'&&!isQrScannerAuthorizedProfile(me)){
    return <div className="box">
      <h2>Access denied</h2>
      <p>Live QR scanning is restricted to Secretariat / IT Administrators and Security operators.</p>
      <div className="toolbar">
        <a className="btn" href="/pass">My QR Pass</a>
        <a className="btn ghost" href="/account">My account</a>
      </div>
    </div>;
  }

  if(activeSupportSession){
    return <SupportSessionOverlay
      sb={sb}
      session={activeSupportSession}
      operatorName={me.full_name||me.email||'Admin'}
      onSessionEnded={()=>setActiveSupportSession(null)}
    />;
  }

  const navGroups=GROUP_ORDER.map(title=>({
    title,
    items:authorizedTabs.filter(t=>t.group===title)
  })).filter(g=>g.items.length>0);

  const activeTabDef=authorizedTabs.find(t=>t.id===tab);
  const initials=(me.full_name||'VM').split(' ').filter(Boolean).slice(0,2).map((part:string)=>part[0]).join('').toUpperCase();
  const roleBadgeLabel=admin?'ADMIN':me.role==='head'?(me.eb_rank==='co_head'?'CO-HEAD':'DEPARTMENT HEAD'):'STAFF MEMBER';
  const canIssueHrInvite=authorizedTabs.some(t=>t.id==='hr_invites');

  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <div className="admin-brand"><div className="admin-wordmark">VERITAS <span>MUN</span></div><div className="admin-brand-sub">{admin?'ADMINISTRATION PORTAL':'MANAGEMENT WORKSPACE'}</div></div>
      <div className="admin-nav-scroll">
        {navGroups.map(group=><div className="admin-nav-group" key={group.title}>
          <div className="admin-nav-group-title">{group.title}</div>
          {group.items.map(item=>{const Icon=TAB_ICON_MAP[item.id]||LayoutDashboard;return <button key={item.id} type="button" className={'admin-nav-item'+(tab===item.id?' active':'')} onClick={()=>setTab(item.id)} aria-current={tab===item.id?'page':undefined}><Icon size={17} strokeWidth={1.8}/><span>{item.label}</span></button>})}
        </div>)}
      </div>
      <div className="admin-sidebar-footer">
        <div className="admin-profile"><div className="admin-avatar">{initials}</div><div className="admin-profile-copy"><strong>{me.full_name||'Team member'}</strong><span>{me.position||me.role}{me.department?` · ${me.department}`:''}</span></div></div>
        <a className="admin-site-link" href="/"><span><Globe size={15}/>Conference website</span><ExternalLink size={14}/></a>
      </div>
    </aside>
    <div className="admin-main-column">
      <header className="admin-topbar">
        <div className="admin-breadcrumb"><span>VERITAS MUN</span><ChevronRight size={14}/><strong>{activeTabDef?.label||'Workspace'}</strong></div>
        <div className="admin-top-actions">
          <span className="admin-role-pill"><span className="admin-role-dot"/>{roleBadgeLabel}</span>
          <a className="admin-top-link" href="/account">My account</a>
          <button className="btn ghost" onClick={()=>sb.auth.signOut()}><LogOut size={14}/>Sign out</button>
        </div>
      </header>
      <main className="admin-content">
        {tab==='overview'&&<Overview/>}
        {tab==='applications'&&<ApplicationsReviewView sb={sb} me={me} canIssueHrInvite={canIssueHrInvite} onNavigateTab={(id)=>setTab(id as PortalTabId)}/>}
        {tab==='applications_management'&&<ApplicationsManagementView sb={sb} log={log}/>}
        {tab==='hr_invites'&&<HrInvitesView sb={sb} me={me}/>}
        {tab==='email_center'&&<EmailCenterView sb={sb} me={me} log={log}/>}
        {tab==='qr_attendance'&&<QrAttendanceView sb={sb} me={me} initialMode="registry"/>}
        {tab==='qr_scanner'&&<QrAttendanceView sb={sb} me={me} initialMode="scanner"/>}
        {tab==='my_pass'&&<QrAttendanceView sb={sb} me={me} initialMode="pass"/>}
        {tab==='operations'&&<OperationsWorkspaceView sb={sb} me={me} log={log}/>}
        {tab==='departments'&&<DepartmentsRegistryView sb={sb} me={me} log={log}/>}
        {tab==='committees_management'&&<CommitteesManagementView sb={sb} log={log}/>}
        {tab==='conference_cms'&&<ConferenceCmsView sb={sb} log={log} siteContentPanel={admin?<div className="admin-panel" style={{marginTop:14}}><Content log={log}/></div>:undefined}/>}
        {tab==='accounts'&&<AccountsGovernanceView sb={sb} me={me} log={log}/>}
        {tab==='support_access'&&supportAuthorized&&<SupportAccessView sb={sb} me={me} onSessionStarted={(s)=>setActiveSupportSession(s)}/>}
        {tab==='roster'&&<div className="admin-page"><div className="admin-page-heading"><div><p className="admin-kicker">TEAM MANAGEMENT / DIRECTORY</p><h1>Team roster</h1><p>Manage roster records and import the approved team list.</p></div></div><Roster log={log}/></div>}
        {tab==='signup_emails'&&<SignupEmailsView sb={sb} log={log}/>}
        {tab==='team_cards'&&<div className="admin-page"><div className="admin-page-heading"><div><p className="admin-kicker">WEBSITE / SECRETARIAT</p><h1>Team cards</h1><p>Manage the Secretariat cards shown on the public Veritas MUN website.</p></div></div><Crud table="team_cards" order="sort_order" log={log} cols={[{k:'sort_order',l:'Order',t:'num'},{k:'full_name',l:'Name'},{k:'title',l:'Title'},{k:'photo_url',l:'Photo URL'},{k:'visible',l:'Visible',t:'bool'}]}/></div>}
        {tab==='announcements'&&<div className="admin-page"><div className="admin-page-heading"><div><p className="admin-kicker">TEAM MANAGEMENT / COMMUNICATIONS</p><h1>Announcements</h1><p>Share updates with the whole team, a department, or department heads.</p></div></div><Crud table="announcements" log={log} cols={[{k:'title',l:'Title'},{k:'body',l:'Message',t:'area'},{k:'audience',l:'Audience'}]}/></div>}
        {tab==='audit_log'&&<div className="admin-page"><div className="admin-page-heading"><div><p className="admin-kicker">ADMINISTRATION / HISTORY</p><h1>Audit log</h1><p>A record of administrative changes.</p></div></div><Crud table="audit_log" log={()=>{}} cols={[{k:'created_at',l:'When'},{k:'action',l:'Action'}]}/></div>}
      </main>
    </div>
  </div>;
}
function App(){
  const [s,setS]=useState<any>(undefined);
  const [me,setMe]=useState<any>(undefined);
  const [profileLoading,setProfileLoading]=useState<boolean>(false);
  const [profileError,setProfileError]=useState<string|null>(null);
  const [rec,setRec]=useState(false);
  const [authNotice,setAuthNotice]=useState<{text:string;isError:boolean}|null>(null);
  const [showSignupWelcome,setShowSignupWelcome]=useState(()=>{try{return sessionStorage.getItem(SIGNUP_WELCOME_KEY)==='1'}catch{return false}});
  const [path,setPath]=useState<string>(()=>normalizeAuthPath(location.pathname));

  useEffect(()=>{
    const onSignupWelcome=()=>setShowSignupWelcome(true);
    window.addEventListener(SIGNUP_WELCOME_EVENT,onSignupWelcome);
    return()=>window.removeEventListener(SIGNUP_WELCOME_EVENT,onSignupWelcome);
  },[]);

  const dismissSignupWelcome=()=>{
    try{sessionStorage.removeItem(SIGNUP_WELCOME_KEY)}catch{}
    setShowSignupWelcome(false);
    if(['/signup','/login'].includes(normalizeAuthPath(location.pathname))){
      window.history.replaceState(null,'','/account');
      setPath('/account');
    }
  };

  useEffect(()=>{
    const onPop=()=>setPath(normalizeAuthPath(location.pathname));
    window.addEventListener('popstate',onPop);
    return()=>window.removeEventListener('popstate',onPop);
  },[]);

  useEffect(()=>{
    let active=true;
    const {data:l}=sb.auth.onAuthStateChange((ev:any,x:any)=>{
      if(!active)return;
      if(ev==='PASSWORD_RECOVERY')setRec(true);
      if(ev==='SIGNED_OUT'||ev==='USER_UPDATED')setRec(false);
      setS(x);
    });

    (async()=>{
      const cb=parseAuthUrlCallback(location.search,location.hash);
      if(cb.isRecovery&&active)setRec(true);

      if(cb.errorMessage){
        if(active)setAuthNotice({text:cb.errorMessage,isError:true});
        window.history.replaceState(null,'',location.pathname);
      }else if(cb.code){
        const {error}=await sb.auth.exchangeCodeForSession(cb.code);
        const cleanUrl=new URL(location.href);
        cleanUrl.searchParams.delete('code');
        cleanUrl.searchParams.delete('state');
        window.history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
        if(error&&active){
          setAuthNotice({
            text:'Confirmation link processed or opened in a different browser. Please sign in with your email and password.',
            isError:true
          });
        }
      }else if(cb.tokenHash&&cb.otpType){
        const {error}=await sb.auth.verifyOtp({token_hash:cb.tokenHash,type:cb.otpType});
        const cleanUrl=new URL(location.href);
        cleanUrl.searchParams.delete('token_hash');
        cleanUrl.searchParams.delete('type');
        window.history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
        if(error&&active){
          setAuthNotice({text:error.message||'Email link could not be verified.',isError:true});
        }else if(cb.otpType==='recovery'&&active){
          setRec(true);
        }
      }

      const {data}=await sb.auth.getSession();
      if(active)setS(data.session);
    })();

    return()=>{
      active=false;
      l.subscription.unsubscribe();
    };
  },[]);

  const loadProfile=useCallback(async(userId:string)=>{
    setProfileLoading(true);
    setProfileError(null);
    const {data,error}=await sb.from('profiles').select('*').eq('id',userId).maybeSingle();
    if(error){
      setProfileError(error.message||'Could not load your profile record.');
      setMe(null);
    }else{
      setMe(data||null);
    }
    setProfileLoading(false);
  },[]);

  useEffect(()=>{
    const uid=s?.user?.id;
    if(uid){
      setMe(undefined);
      loadProfile(uid);
    }else{
      setMe(undefined);
      setProfileError(null);
      setProfileLoading(false);
    }
  },[s?.user?.id,loadProfile]);

  if(path==='/apply')return <Apply/>;
  if(path==='/invite'||path.startsWith('/invite/')||path==='/eb-signup'||path==='/setup'){
    return <InviteOnboardingView sb={sb} pathname={path}/>;
  }

  const gate=resolvePortalGate({
    sessionLoading:s===undefined,
    hasSession:Boolean(s),
    isRecovery:rec,
    profileLoading:Boolean(s)&&(profileLoading||me===undefined),
    profileError,
    profile:me||null,
    pathname:path
  });

  if(gate==='loading_session'||gate==='loading_profile')return <p className="c">Loading...</p>;
  if(gate==='auth')return <Auth recovery={rec} path={path} initialMessage={authNotice?.text} initialIsError={authNotice?.isError}/>;
  if(gate==='profile_error'){
    return <div className="box"><h2>Could not load account</h2><p>{profileError}</p><div className="toolbar"><button className="btn" onClick={()=>s?.user?.id&&loadProfile(s.user.id)}>Retry</button><button className="btn ghost" onClick={()=>sb.auth.signOut()}>Sign out</button></div></div>;
  }
  if(gate==='missing_profile'){
    return <div className="box"><h2>Profile not found</h2><p>You signed in as <b>{s?.user?.email}</b>, but no staff profile record was found for this account. Make sure your email is on the team roster and ask an admin to check your profile.</p><div className="toolbar"><button className="btn" onClick={()=>s?.user?.id&&loadProfile(s.user.id)}>Retry</button><button className="btn ghost" onClick={()=>sb.auth.signOut()}>Sign out</button></div></div>;
  }
  if(gate==='waiting_approval'){
    return <div className="box"><h2>Waiting for approval</h2><p>Your account ({me.email||s?.user?.email}) is created and confirmed. An admin needs to mark your account Active in Accounts before you can access the portal.</p><div className="toolbar"><button className="btn" onClick={()=>s?.user?.id&&loadProfile(s.user.id)}>Check again</button><button className="btn ghost" onClick={()=>sb.auth.signOut()}>Sign out</button></div></div>;
  }
  if(gate==='access_denied'){
    return <div className="box"><h2>Access denied</h2><p>This area is for the Secretariat, IT and department heads.</p><div className="toolbar"><a className="btn" href="/account">My account</a><a className="btn ghost" href="/pass">My QR Pass</a></div></div>;
  }
  if(showSignupWelcome&&(gate==='admin'||gate==='account'))return <WelcomeExperience
    name={me?.full_name||''}
    email={me?.email||s?.user?.email||''}
    department={me?.department||''}
    position={me?.position||me?.role||''}
    message="Your Veritas MUN team account has been created successfully. Welcome aboard."
    nextStep="Your assigned position and department are shown above. Continue to your workspace to access your team tools and announcements."
    actionLabel="Enter your Veritas workspace"
    onAction={dismissSignupWelcome}
  />;
  if(gate==='admin')return <Admin me={me} path={path}/>;
  return <Account me={me}/>;
}

const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
createRoot(document.getElementById('root')!).render(<App/>);
