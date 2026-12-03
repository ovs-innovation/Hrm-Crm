import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';
import CrmHome from './pages/crm/CrmHome';
import AIHub from './pages/crm/AIHub';
import Leads from './pages/crm/Leads';
import Contacts from './pages/crm/Contacts';
import Deals from './pages/crm/Deals';
import Documents from './pages/crm/Documents';
import Campaigns from './pages/crm/Campaigns';
import Meetings from './pages/crm/Meetings';
import Calls from './pages/crm/Calls';
import EmployeeList from './pages/employees/EmployeeList';
import EmployeeProfile from './pages/employees/EmployeeProfile';
import DepartmentList from './features/organization/components/DepartmentList';
import DesignationList from './features/organization/components/DesignationList';
import Reports from './pages/hrm/Reports';
import Attendance from './pages/hrm/Attendance';
import WfhBoard from './pages/hrm/WfhBoard';
import Clients from './pages/crm/Clients';
import Projects from './pages/crm/Projects';
import Leaves from './pages/hrm/Leaves';
import Holiday from './pages/hrm/Holiday';
import Tasks from './pages/hrm/Tasks';
import AnnouncementsView from './pages/hrm/AnnouncementsView';
import EmployeeReports from './pages/hrm/EmployeeReports';
import ShiftRoster from './pages/hrm/ShiftRoster';
import Appreciation from './pages/hrm/Appreciation';
import Payroll from './pages/hrm/Payroll';
import PayslipDetail from './pages/hrm/PayslipDetail';
import Tickets from './pages/hrm/Tickets';
import Recruitment from './pages/hrm/Recruitment';
import Settings from './pages/settings/Settings';
import Invoices from './pages/crm/Invoices';
import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import SetupWizard from './pages/auth/SetupWizard';
import AutomationBuilder from './pages/crm/AutomationBuilder';
import ReportBuilder from './pages/crm/ReportBuilder';
import Marketplace from './pages/crm/Marketplace';
import OrgChart from './pages/employees/OrgChart';
import AiCostDashboard from './pages/crm/AiCostDashboard';
import AIInbox from './pages/crm/AIInbox';
import KnowledgeBase from './pages/crm/KnowledgeBase';
import Forms from './pages/crm/Forms';
import WhatsAppAutomation from './pages/crm/WhatsAppAutomation';

const Workspace = lazy(() => import('./pages/workspace/Workspace'));
const InfraDashboard = lazy(() => import('./pages/infrastructure/InfraDashboard'));
const InfraServers = lazy(() => import('./pages/infrastructure/InfraServers'));
const InfraWebsites = lazy(() => import('./pages/infrastructure/InfraWebsites'));
const InfraServices = lazy(() => import('./pages/infrastructure/InfraServices'));
const InfraDomains = lazy(() => import('./pages/infrastructure/InfraDomains'));
const InfraSsl = lazy(() => import('./pages/infrastructure/InfraSsl'));
const InfraBackups = lazy(() => import('./pages/infrastructure/InfraBackups'));
const InfraAlerts = lazy(() => import('./pages/infrastructure/InfraAlerts'));
const InfraIncidents = lazy(() => import('./pages/infrastructure/InfraIncidents'));
const InfraLogs = lazy(() => import('./pages/infrastructure/InfraLogs'));
const InfraSettings = lazy(() => import('./pages/infrastructure/InfraSettings'));
const EngOverview = lazy(() => import('./pages/github/Overview'));
const EngTeam = lazy(() => import('./pages/github/Team'));
const EngPeople = lazy(() => import('./pages/github/People'));
const EngPerson = lazy(() => import('./pages/github/Person'));
const EngRepos = lazy(() => import('./pages/github/Repositories'));
const EngSummary = lazy(() => import('./pages/github/Summary'));
const EngProductivity = lazy(() => import('./pages/github/Productivity'));
const EngTimeline = lazy(() => import('./pages/github/Timeline'));
const EngProjects = lazy(() => import('./pages/github/Projects'));
const EngNotices = lazy(() => import('./pages/github/Notices'));
const EngReports = lazy(() => import('./pages/github/Reports'));
const EngSearch = lazy(() => import('./pages/github/Search'));
const EngFeed = lazy(() => import('./pages/github/Feed'));
const EngScorecards = lazy(() => import('./pages/github/Scorecards'));
const EngRecord = lazy(() => import('./pages/github/Record'));
const EngActivity = lazy(() => import('./pages/github/Activity'));
const EngSettings = lazy(() => import('./pages/github/Settings'));

const InfraFallback = () => <div className="p-6 text-[13px] text-muted">Loading infrastructure…</div>;

function App() {
  return (
    <>
      <Toaster 
        position="top-right" 
        toastOptions={{ 
          duration: 3000,
          style: {
            background: '#FFFFFF',
            color: '#1E293B',
            border: '1px solid #E2E8F0',
            borderRadius: '6px',
            padding: '12px 14px',
            fontSize: '13px',
            fontWeight: '500',
          },
          success: {
            iconTheme: {
              primary: '#22C55E',
              secondary: '#FFFFFF',
            },
          },
          error: {
            iconTheme: {
              primary: '#EF4444',
              secondary: '#FFFFFF',
            },
          },
        }} 
      />
      <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/setup-wizard" element={<ProtectedRoute><SetupWizard /></ProtectedRoute>} />

        <Route path="/" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
          {/* CRM Home — Zoho-style onboarding */}
          <Route index element={<CrmHome />} />
          <Route path="ai" element={<AIHub />} />
          <Route path="ai-hub" element={<Navigate to="/ai" replace />} />
          <Route path="ai/knowledge" element={<KnowledgeBase />} />
          <Route path="ai/usage" element={<AiCostDashboard />} />

          {/* CRM — Sales */}
          <Route path="crm/forms" element={<Forms />} />
          <Route path="crm/form" element={<Navigate to="/crm/forms" replace />} />
          <Route path="crm/leads" element={<Leads />} />
          <Route path="crm/whatsapp" element={<WhatsAppAutomation />} />
          <Route path="crm/contacts" element={<Contacts />} />
          <Route path="crm/accounts" element={<Clients />} />
          <Route path="crm/deals" element={<Deals />} />
          <Route path="crm/invoices" element={<Invoices />} />
          <Route path="crm/documents" element={<Documents />} />
          <Route path="crm/knowledge-base" element={<Navigate to="/ai/knowledge" replace />} />
          <Route path="crm/campaigns" element={<Campaigns />} />
          <Route path="crm/automation" element={<AutomationBuilder />} />
          <Route path="crm/reports" element={<Navigate to="/reports/builder" replace />} />
          <Route path="crm/marketplace" element={<Marketplace />} />
          <Route path="crm/ai-costs" element={<Navigate to="/ai/usage" replace />} />
          <Route path="crm/inbox" element={<AIInbox />} />

          {/* CRM — Activities */}
          <Route path="crm/tasks" element={<Navigate to="/work/tasks" replace />} />
          <Route path="crm/meetings" element={<Meetings />} />
          <Route path="crm/calls" element={<Calls />} />

          <Route path="reports/builder" element={<ReportBuilder />} />
          <Route path="reports/*" element={<Reports />} />
          <Route path="analytics" element={<Navigate to="/reports" replace />} />

          {/* HRM */}
          <Route path="hrm/employees/:id" element={<EmployeeProfile />} />
          <Route path="hrm/employees" element={<EmployeeList />} />
          <Route path="hrm/leaves" element={<Leaves />} />
          <Route path="hrm/shift-roster" element={<ShiftRoster />} />
          <Route path="hrm/attendance" element={<Attendance />} />
          <Route path="hrm/wfh" element={<WfhBoard />} />
          <Route path="hrm/holiday" element={<Holiday />} />
          <Route path="hrm/tasks" element={<Navigate to="/work/tasks" replace />} />
          <Route path="hrm/org-chart" element={<OrgChart />} />
          <Route path="hrm/designation" element={<DesignationList />} />
          <Route path="hrm/department" element={<DepartmentList />} />
          <Route path="hrm/daily-reports" element={<EmployeeReports />} />
          <Route path="hrm/appreciation" element={<Appreciation />} />
          <Route path="hrm/announcements" element={<AnnouncementsView />} />
          <Route path="hrm/projects" element={<Navigate to="/work/projects" replace />} />
          <Route path="hrm/payroll" element={<Payroll />} />
          <Route path="hrm/payroll/invoice/:id" element={<PayslipDetail />} />
          <Route path="hrm/tickets" element={<Navigate to="/support/tickets" replace />} />
          <Route path="hrm/recruitment" element={<Recruitment />} />

          <Route path="work/projects" element={<Projects />} />
          <Route path="work/tasks/:id" element={<Tasks />} />
          <Route path="work/tasks" element={<Tasks />} />
          <Route path="support/tickets" element={<Tickets />} />
          <Route path="workspace" element={<Suspense fallback={<div className="p-6 text-[13px] text-muted">Loading workspace…</div>}><Workspace /></Suspense>} />
          <Route path="messenger" element={<Navigate to="/workspace" replace />} />
          <Route path="settings" element={<Settings />} />
          <Route path="crm" element={<Navigate to="/crm/accounts" replace />} />
          <Route path="projects" element={<Navigate to="/work/projects" replace />} />

          {/* Infrastructure — isolated module */}
          <Route path="infrastructure" element={<Suspense fallback={<InfraFallback />}><InfraDashboard /></Suspense>} />
          <Route path="infrastructure/servers" element={<Suspense fallback={<InfraFallback />}><InfraServers /></Suspense>} />
          <Route path="infrastructure/websites" element={<Suspense fallback={<InfraFallback />}><InfraWebsites /></Suspense>} />
          <Route path="infrastructure/services" element={<Suspense fallback={<InfraFallback />}><InfraServices /></Suspense>} />
          <Route path="infrastructure/domains" element={<Suspense fallback={<InfraFallback />}><InfraDomains /></Suspense>} />
          <Route path="infrastructure/ssl" element={<Suspense fallback={<InfraFallback />}><InfraSsl /></Suspense>} />
          <Route path="infrastructure/backups" element={<Suspense fallback={<InfraFallback />}><InfraBackups /></Suspense>} />
          <Route path="infrastructure/alerts" element={<Suspense fallback={<InfraFallback />}><InfraAlerts /></Suspense>} />
          <Route path="infrastructure/incidents" element={<Suspense fallback={<InfraFallback />}><InfraIncidents /></Suspense>} />
          <Route path="infrastructure/logs" element={<Suspense fallback={<InfraFallback />}><InfraLogs /></Suspense>} />
          <Route path="infrastructure/settings" element={<Suspense fallback={<InfraFallback />}><InfraSettings /></Suspense>} />

          <Route path="engineering/feed" element={<Suspense fallback={<InfraFallback />}><EngFeed /></Suspense>} />
          <Route path="engineering/scorecards" element={<Suspense fallback={<InfraFallback />}><EngScorecards /></Suspense>} />
          <Route path="engineering/team" element={<Suspense fallback={<InfraFallback />}><EngTeam /></Suspense>} />
          <Route path="engineering/people/:login" element={<Suspense fallback={<InfraFallback />}><EngPerson /></Suspense>} />
          <Route path="engineering/people" element={<Suspense fallback={<InfraFallback />}><EngPeople /></Suspense>} />
          <Route path="engineering/repositories" element={<Suspense fallback={<InfraFallback />}><EngRepos /></Suspense>} />
          <Route path="engineering/summary" element={<Suspense fallback={<InfraFallback />}><EngSummary /></Suspense>} />
          <Route path="engineering/productivity" element={<Suspense fallback={<InfraFallback />}><EngProductivity /></Suspense>} />
          <Route path="engineering/timeline" element={<Suspense fallback={<InfraFallback />}><EngTimeline /></Suspense>} />
          <Route path="engineering/projects" element={<Suspense fallback={<InfraFallback />}><EngProjects /></Suspense>} />
          <Route path="engineering/notices" element={<Suspense fallback={<InfraFallback />}><EngNotices /></Suspense>} />
          <Route path="engineering/reports" element={<Suspense fallback={<InfraFallback />}><EngReports /></Suspense>} />
          <Route path="engineering/search" element={<Suspense fallback={<InfraFallback />}><EngSearch /></Suspense>} />
          <Route path="engineering/repository" element={<Suspense fallback={<InfraFallback />}><EngRecord /></Suspense>} />
          <Route path="engineering/project" element={<Suspense fallback={<InfraFallback />}><EngRecord /></Suspense>} />
          <Route path="engineering/activity/:id" element={<Suspense fallback={<InfraFallback />}><EngActivity /></Suspense>} />
          <Route path="engineering/settings" element={<Suspense fallback={<InfraFallback />}><EngSettings /></Suspense>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
    </>
  );
}

export default App;
