import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "@/store/theme";
import { WorkshopProvider } from "@/store/workshop-store";
import { AppShell } from "@/components/layout/app-shell";
import { Spinner } from "@/components/ui";

const DashboardPage = lazy(() => import("@/pages/Dashboard"));
const AgendaPage = lazy(() => import("@/pages/Agenda"));
const ClientesPage = lazy(() => import("@/pages/Clientes"));
const VeiculosPage = lazy(() => import("@/pages/Veiculos"));
const RecepcaoPage = lazy(() => import("@/pages/Recepcao"));
const OrcamentosPage = lazy(() => import("@/pages/Orcamentos"));
const OrdensPage = lazy(() => import("@/pages/Ordens"));
const OrdemDetailPage = lazy(() => import("@/pages/OrdemDetail"));
const ServicosPage = lazy(() => import("@/pages/Servicos"));
const EquipePage = lazy(() => import("@/pages/Equipe"));
const EstoquePage = lazy(() => import("@/pages/Estoque"));
const ComprasPage = lazy(() => import("@/pages/Compras"));
const FinanceiroPage = lazy(() => import("@/pages/Financeiro"));
const CrmPage = lazy(() => import("@/pages/CRM"));
const RelatoriosPage = lazy(() => import("@/pages/Relatorios"));
const ConfiguracoesPage = lazy(() => import("@/pages/Configuracoes"));
const PortalPage = lazy(() => import("@/pages/Portal"));
const ApresentacaoPage = lazy(() => import("@/pages/Apresentacao"));

function PageLoader() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted-foreground">
      <Spinner className="size-5 text-primary" />
      <p className="text-[11px] font-medium">Carregando módulo...</p>
    </div>
  );
}

function DeckLoader() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-[#05080f] text-[#93a2bd]">
      <Spinner className="size-5 text-[#5d84ff]" />
      <p className="text-[11px] font-medium">Preparando apresentação...</p>
    </div>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

function AppToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position="top-right"
      closeButton
      richColors
      toastOptions={{
        classNames: {
          toast:
            "font-sans !rounded-xl !border-border !bg-card !text-card-foreground !shadow-elevated",
          title: "!text-[13px] !font-semibold",
          description: "!text-[11px] !text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-lg !text-xs",
          cancelButton: "!bg-muted !text-foreground !rounded-lg !text-xs",
          error: "!border-danger/25",
          success: "!border-success/25",
        },
      }}
    />
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <WorkshopProvider>
        <Routes>
          <Route
            path="/apresentacao"
            element={
              <Suspense fallback={<DeckLoader />}>
                <ApresentacaoPage />
              </Suspense>
            }
          />
          <Route
            path="/portal"
            element={
              <Page>
                <PortalPage />
              </Page>
            }
          />
          <Route element={<AppShell />}>
            <Route
              index
              element={
                <Page>
                  <DashboardPage />
                </Page>
              }
            />
            <Route
              path="/agenda"
              element={
                <Page>
                  <AgendaPage />
                </Page>
              }
            />
            <Route
              path="/clientes"
              element={
                <Page>
                  <ClientesPage />
                </Page>
              }
            />
            <Route
              path="/veiculos"
              element={
                <Page>
                  <VeiculosPage />
                </Page>
              }
            />
            <Route
              path="/recepcao"
              element={
                <Page>
                  <RecepcaoPage />
                </Page>
              }
            />
            <Route
              path="/orcamentos"
              element={
                <Page>
                  <OrcamentosPage />
                </Page>
              }
            />
            <Route
              path="/ordens"
              element={
                <Page>
                  <OrdensPage />
                </Page>
              }
            />
            <Route
              path="/ordens/:orderId"
              element={
                <Page>
                  <OrdemDetailPage />
                </Page>
              }
            />
            <Route
              path="/servicos"
              element={
                <Page>
                  <ServicosPage />
                </Page>
              }
            />
            <Route
              path="/equipe"
              element={
                <Page>
                  <EquipePage />
                </Page>
              }
            />
            <Route
              path="/estoque"
              element={
                <Page>
                  <EstoquePage />
                </Page>
              }
            />
            <Route
              path="/compras"
              element={
                <Page>
                  <ComprasPage />
                </Page>
              }
            />
            <Route
              path="/financeiro"
              element={
                <Page>
                  <FinanceiroPage />
                </Page>
              }
            />
            <Route
              path="/crm"
              element={
                <Page>
                  <CrmPage />
                </Page>
              }
            />
            <Route
              path="/relatorios"
              element={
                <Page>
                  <RelatoriosPage />
                </Page>
              }
            />
            <Route
              path="/configuracoes"
              element={
                <Page>
                  <ConfiguracoesPage />
                </Page>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        <AppToaster />
      </WorkshopProvider>
    </ThemeProvider>
  );
}
