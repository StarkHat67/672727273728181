import React from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { exportSaveJSON, loadCareerState } from '../engine/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  exportNotice: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    exportNotice: '',
  };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const msg = error instanceof Error ? error.message : 'Erro inesperado na interface.';
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('F1 APEX ErrorBoundary:', error, info);
  }

  handleExportBackup = () => {
    try {
      const active = loadCareerState();
      if (active) {
        if (active.ironman) {
          this.setState({
            exportNotice: 'Save ativo está em Modo Ironman; ele permanece salvo localmente no navegador.',
          });
          return;
        }
        const json = exportSaveJSON(active);
        this.triggerDownload(json, `f1_apex_backup_${active.player.surname.toLowerCase()}_${active.year}.json`);
        this.setState({ exportNotice: 'Save exportado com sucesso!' });
        return;
      }
      const rawSlots = localStorage.getItem('f1_apex_save_slots_v1');
      if (rawSlots && rawSlots !== '{}') {
        this.triggerDownload(rawSlots, 'f1_apex_slots_backup.json');
        this.setState({ exportNotice: 'Backup dos slots exportado com sucesso!' });
        return;
      }
      this.setState({ exportNotice: 'Nenhum save encontrado no navegador.' });
    } catch {
      this.setState({ exportNotice: 'Não foi possível acessar o armazenamento local.' });
    }
  };

  private triggerDownload(content: string, filename: string) {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#08090C] text-[#F1F5F9] flex items-center justify-center p-4">
        <div
          role="alert"
          className="apex-hero-card max-w-md w-full p-6 sm:p-8 text-left border border-white/15"
        >
          <div className="flex items-center gap-2 text-red-400 text-xs font-bold uppercase tracking-wider mb-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Falha de Telemetria
          </div>
          <h1 className="font-display text-3xl font-extrabold text-white mb-2">
            Algo saiu do traçado
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed mb-4">
            Ocorreu um erro inesperado ao exibir esta tela. Seu progresso salvo localmente continua intacto — recomendamos exportar um backup do save antes de recarregar o jogo.
          </p>
          {this.state.errorMessage && (
            <p className="text-xs font-mono-num text-slate-400 bg-black/40 border border-white/10 rounded-lg p-3 mb-5 break-words">
              {this.state.errorMessage}
            </p>
          )}
          {this.state.exportNotice && (
            <p className="text-xs font-semibold text-emerald-300 mb-4">{this.state.exportNotice}</p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={this.handleExportBackup}
              className="min-h-[48px] flex-1 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Exportar save
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[48px] flex-1 px-5 py-3 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
