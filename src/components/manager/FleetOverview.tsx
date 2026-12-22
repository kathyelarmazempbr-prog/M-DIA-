import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Trip } from '../../types';
import { KmlBadge } from '../common/KmlBadge';
import { ImageModal } from '../common/ImageModal';
import { formatDateBR } from '../../utils/exportUtils';
import {
  Search,
  Filter,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Truck,
  User as UserIcon,
  Fuel,
  RefreshCw,
  X,
  Check,
  AlertCircle,
  Calendar,
  FileText,
} from 'lucide-react';

export const FleetOverview: React.FC = () => {
  const { trips, users, routes, currentUser, updateTrip, deleteTrip, clearAllTrips, getPerformanceColor, addTrip } = useApp();

  const isDeveloper = currentUser?.role === 'developer';

  // Manual Trip States (Developer Only)
  const [isManualTripModalOpen, setIsManualTripModalOpen] = useState(false);
  const driversListForManual = useMemo(() => users.filter((u) => u.role === 'driver'), [users]);
  const [manualDriverCode, setManualDriverCode] = useState(driversListForManual[0]?.code || '');
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualDestCode, setManualDestCode] = useState('950');
  const [manualDestCustom, setManualDestCustom] = useState('ITAPISSUMA-PE');
  const [manualCavalo, setManualCavalo] = useState('');
  const [manualSider, setManualSider] = useState('');
  const [manualKml, setManualKml] = useState('2.60');
  const [manualNotes, setManualNotes] = useState('Lançamento manual (Desenvolvedor)');
  const [manualProofImage, setManualProofImage] = useState<string | null>(null);
  const [manualProofCapturedAt, setManualProofCapturedAt] = useState<string | null>(null);
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const handleManualTripSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDriver = driversListForManual.find((d) => d.code === manualDriverCode) || driversListForManual[0];
    if (!targetDriver || isSavingManual) return;

    setManualError(null);
    setIsSavingManual(true);
    try {
      const matchedRoute = routes.find((r) => r.code === manualDestCode);
      await addTrip({
        date: manualDate,
        driverId: targetDriver.id,
        driverCode: targetDriver.code,
        driverName: targetDriver.name,
        originCode: 'FAB',
        originName: 'FÁBRICA DE ORIGEM',
        destinationCode: manualDestCode || 'OUT',
        destinationName: manualDestCode === 'OUT' ? (manualDestCustom || 'Outro Destino') : (matchedRoute?.name || manualDestCustom || 'ITAPISSUMA-PE'),
        cavaloPlate: manualCavalo.toUpperCase().trim(),
        siderPlate: manualSider.toUpperCase().trim(),
        kml: parseFloat(manualKml) || 2.60,
        notes: manualNotes.trim() || 'Lançamento manual (Desenvolvedor)',
        proofUrl: manualProofImage || '',
        proofCapturedAt: manualProofCapturedAt || (manualProofImage ? new Date().toISOString() : undefined),
      });

      setIsManualTripModalOpen(false);
      setManualCavalo('');
      setManualSider('');
      setManualProofImage(null);
      setManualProofCapturedAt(null);
    } catch (err: any) {
      setManualError(err?.message || 'Erro ao salvar lançamento no banco de dados.');
    } finally {
      setIsSavingManual(false);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedCavalo, setSelectedCavalo] = useState('');
  const [selectedSider, setSelectedSider] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals state
  const [selectedProofTrip, setSelectedProofTrip] = useState<Trip | null>(null);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const handleConfirmClearAll = async () => {
    if (!isDeveloper) {
      console.warn('[RBAC BLOQUEIO] Apenas o perfil Desenvolvedor tem permissão para zerar o histórico.');
      setShowClearModal(false);
      return;
    }
    setIsClearing(true);
    try {
      await clearAllTrips();
      setShowClearModal(false);
    } catch (err) {
      console.error('Erro ao limpar banco de dados:', err);
    } finally {
      setIsClearing(false);
    }
  };

  const driversList = useMemo(() => users.filter((u) => u.role === 'driver'), [users]);

  // Unique equipment lists for filter
  const cavaloPlates = useMemo(() => {
    const set = new Set<string>();
    trips.forEach((t) => t.cavaloPlate && set.add(t.cavaloPlate.toUpperCase()));
    return Array.from(set);
  }, [trips]);

  const siderPlates = useMemo(() => {
    const set = new Set<string>();
    trips.forEach((t) => t.siderPlate && set.add(t.siderPlate.toUpperCase()));
    return Array.from(set);
  }, [trips]);

  // Filtered trips
  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      // Search term (driver name, code, origin, destination)
      if (searchQuery) {
        const term = searchQuery.toLowerCase();
        const matches =
          t.driverName.toLowerCase().includes(term) ||
          t.driverCode.toLowerCase().includes(term) ||
          t.originName.toLowerCase().includes(term) ||
          t.destinationName.toLowerCase().includes(term) ||
          t.cavaloPlate.toLowerCase().includes(term);
        if (!matches) return false;
      }

      // Driver
      if (selectedDriverId && t.driverId !== selectedDriverId) return false;

      // Cavalo
      if (selectedCavalo && t.cavaloPlate.toUpperCase() !== selectedCavalo.toUpperCase()) return false;

      // Sider
      if (selectedSider && t.siderPlate.toUpperCase() !== selectedSider.toUpperCase()) return false;

      // Start date
      if (startDate && t.date < startDate) return false;

      // End date
      if (endDate && t.date > endDate) return false;

      return true;
    });
  }, [trips, searchQuery, selectedDriverId, selectedCavalo, selectedSider, startDate, endDate]);

  // Summary KPIs for current filtered view
  const fleetKpis = useMemo(() => {
    if (filteredTrips.length === 0) {
      return { totalTrips: 0, avgKml: 0, totalDistKm: 0, lowCount: 0 };
    }
    const totalTrips = filteredTrips.length;
    const sumKml = filteredTrips.reduce((acc, t) => acc + t.kml, 0);
    const avgKml = sumKml / totalTrips;
    const totalDistKm = filteredTrips.reduce((acc, t) => acc + (t.distanceKm || 1200), 0);
    const lowCount = filteredTrips.filter((t) => t.kml < 2.40).length;

    return { totalTrips, avgKml, totalDistKm, lowCount };
  }, [filteredTrips]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedDriverId('');
    setSelectedCavalo('');
    setSelectedSider('');
    setStartDate('');
    setEndDate('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTrip) {
      setIsSavingEdit(true);
      try {
        await updateTrip(editingTrip);
      } finally {
        setIsSavingEdit(false);
        setEditingTrip(null);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Developer Quick Action Bar */}
      {isDeveloper && (
        <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg border border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Painel de Lançamento Manual (Desenvolvedor)</h3>
              <p className="text-xs text-slate-400">Adicione registros de consumo e foto para qualquer motorista.</p>
            </div>
          </div>
          <button
            onClick={() => setIsManualTripModalOpen(true)}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 text-xs sm:text-sm transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2 shrink-0"
          >
            <FileText className="h-4 w-4 stroke-[2.5]" />
            <span>Registrar Lançamento</span>
          </button>
        </div>
      )}
      {/* Clear All Confirmation Modal */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-xl">
                <Trash2 className="h-6 w-6 stroke-[2.2]" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-lg">Zerar Todos os Registros</h3>
                <p className="text-xs text-slate-500">Ação administrativa de reset total</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              Esta ação irá <strong>excluir permanentemente todos os {trips.length} lançamentos</strong> do banco de dados Firestore e do histórico do aplicativo para iniciar o uso oficial do zero.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowClearModal(false)}
                disabled={isClearing}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmClearAll}
                disabled={isClearing}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all flex items-center gap-2 shadow-md shadow-rose-600/20 disabled:opacity-50"
              >
                {isClearing ? (
                  <span>Limpando banco...</span>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>Confirmar Exclusão Total</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Proof Modal com Zoom Interativo e Evidência de Horário */}
      <ImageModal
        imageUrl={selectedProofTrip ? selectedProofTrip.proofUrl || null : null}
        title={`Comprovante - ${selectedProofTrip?.driverName || 'Motorista'}`}
        timestamp={selectedProofTrip?.proofCapturedAt || selectedProofTrip?.createdAt}
        metadataInfo={
          selectedProofTrip
            ? `Motorista: ${selectedProofTrip.driverName} (${selectedProofTrip.driverCode}) • Cavalo: ${selectedProofTrip.cavaloPlate} • Média: ${selectedProofTrip.kml.toFixed(2)} km/l`
            : undefined
        }
        onClose={() => setSelectedProofTrip(null)}
      />

      {/* KPI Cards Header */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Média Geral</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-3xl font-bold text-slate-900">{fleetKpis.avgKml.toFixed(2)}</span>
            <span className="text-xs text-slate-500 font-medium">km/l</span>
          </div>
          <KmlBadge kml={fleetKpis.avgKml} size="sm" showLabel />
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">TOTAL DE REGISTROS</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-3xl font-bold text-emerald-600">{fleetKpis.totalTrips}</span>
            <span className="text-xs text-slate-500 font-medium">registros</span>
          </div>
          <p className="text-[11px] text-slate-400">Total no período selecionado</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Registro Crítico</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-3xl font-bold text-rose-500">{fleetKpis.lowCount}</span>
            <span className="text-xs text-slate-500 font-medium">abaixo de 2.40</span>
          </div>
          <p className="text-[11px] text-rose-500/80 font-medium">Requerem atenção do supervisor</p>
        </div>
      </div>

      {/* Filter Control Box */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2">
            <Filter className="h-4 w-4 text-emerald-600" />
            <span>Filtros do Painel Gerencial</span>
          </h3>
          <div className="flex items-center gap-2 sm:gap-3">
            {(searchQuery || selectedDriverId || selectedCavalo || selectedSider || startDate || endDate) && (
              <button
                onClick={handleClearFilters}
                className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-emerald-50 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Limpar Filtros</span>
              </button>
            )}
            {isDeveloper && (
              <button
                onClick={() => setShowClearModal(true)}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 shadow-2xs"
                title="Apagar permanentemente todas as viagens do banco de dados"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Zerar Histórico</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          {/* Search Term */}
          <div className="col-span-1 sm:col-span-2 relative">
            <Search className="absolute left-3 top-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar Motorista, Origem ou Destino..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          {/* Driver filter */}
          <div>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
            >
              <option value="">Todos os Motoristas</option>
              {driversList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          {/* Cavalo Plate filter */}
          <div>
            <select
              value={selectedCavalo}
              onChange={(e) => setSelectedCavalo(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors font-medium"
            >
              <option value="">Todas as Placas</option>
              {cavaloPlates.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Date range start */}
          <div>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          {/* Date range end */}
          <div>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Trips Table Card */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2">
            <Truck className="h-4 w-4 text-emerald-600" />
            <span>Acompanhamento Geral de Lançamentos</span>
          </h3>
          <span className="text-[10px] bg-emerald-100 text-emerald-700 font-bold px-2 py-1 rounded">
            {filteredTrips.length} lançamentos
          </span>
        </div>

        {filteredTrips.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            Nenhum lançamento encontrado com os filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-400 uppercase text-[10px] font-bold tracking-widest border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Motorista</th>
                  <th className="py-3 px-4">Destino</th>
                  <th className="py-3 px-4">Cavalo</th>
                  <th className="py-3 px-4">Sider</th>
                  <th className="py-3 px-4 text-center">Média</th>
                  <th className="py-3 px-4 text-center">Comprovante</th>
                  {isDeveloper && (
                    <th className="py-3 px-4 text-right">Ações</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredTrips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-900 font-bold">
                      {formatDateBR(trip.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{trip.driverName}</div>
                      <div className="text-[10px] text-slate-400">{trip.driverCode}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-emerald-700">
                      {trip.destinationName}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                      {trip.cavaloPlate}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-500">
                      {trip.siderPlate}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <KmlBadge kml={trip.kml} size="sm" showLabel />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setSelectedProofTrip(trip)}
                        className={`p-1.5 rounded-lg transition-colors inline-flex ${
                          trip.proofUrl
                            ? 'bg-slate-100 text-emerald-700 hover:bg-emerald-50'
                            : 'bg-slate-50 text-slate-300 hover:bg-slate-100 hover:text-slate-500'
                        }`}
                        title={trip.proofUrl ? 'Visualizar Comprovante' : 'Nenhum comprovante anexado'}
                      >
                        <ImageIcon className="h-4 w-4" />
                      </button>
                    </td>
                    {isDeveloper && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setEditingTrip(trip)}
                            className="p-1.5 rounded-lg bg-slate-100 text-amber-600 hover:bg-amber-50 transition-colors"
                            title="Editar/Corrigir Lançamento"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Deseja realmente excluir a puxada do motorista ${trip.driverName}?`)) {
                                deleteTrip(trip.id);
                              }
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Excluir Lançamento"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Trip Modal (Manager correction feature) */}
      {editingTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative max-w-lg w-full rounded-3xl bg-slate-900 p-6 text-white shadow-2xl border border-slate-700">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-amber-400" />
                <span>Corrigir / Editar Lançamento</span>
              </h3>
              <button
                onClick={() => setEditingTrip(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Motorista: <strong className="text-emerald-400">{editingTrip.driverName}</strong> ({editingTrip.driverCode})
                </label>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Destino da Viagem</label>
                <input
                  type="text"
                  value={editingTrip.destinationName}
                  onChange={(e) => setEditingTrip({ ...editingTrip, destinationName: e.target.value })}
                  required
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:border-amber-400 focus:outline-none font-semibold text-emerald-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Data da Viagem</label>
                  <input
                    type="date"
                    value={editingTrip.date}
                    onChange={(e) => setEditingTrip({ ...editingTrip, date: e.target.value })}
                    required
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Média (km/l)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingTrip.kml}
                    onChange={(e) => setEditingTrip({ ...editingTrip, kml: parseFloat(e.target.value) || 0 })}
                    required
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-amber-400 font-black focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Placa Cavalo</label>
                  <input
                    type="text"
                    value={editingTrip.cavaloPlate}
                    onChange={(e) => setEditingTrip({ ...editingTrip, cavaloPlate: e.target.value.toUpperCase() })}
                    required
                    className="w-full uppercase font-mono rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Placa Sider</label>
                  <input
                    type="text"
                    value={editingTrip.siderPlate}
                    onChange={(e) => setEditingTrip({ ...editingTrip, siderPlate: e.target.value.toUpperCase() })}
                    required
                    className="w-full uppercase font-mono rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Observações / Motivo da Alteração</label>
                <textarea
                  value={editingTrip.notes || ''}
                  onChange={(e) => setEditingTrip({ ...editingTrip, notes: e.target.value })}
                  rows={2}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTrip(null)}
                  className="rounded-xl bg-slate-800 px-4 py-2 text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="rounded-xl bg-amber-500 px-4 py-2 font-bold text-slate-950 hover:bg-amber-400 flex items-center gap-1 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  <span>{isSavingEdit ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Manual Trip Modal (Developer Only) */}
      {isManualTripModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-emerald-600" />
                  <span>Registrar Lançamento</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inclusão manual de média e foto (Acesso Exclusivo Desenvolvedor).
                </p>
              </div>
              <button
                onClick={() => setIsManualTripModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleManualTripSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Motorista Responsável *</label>
                <select
                  value={manualDriverCode || driversListForManual[0]?.code || ''}
                  onChange={(e) => setManualDriverCode(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
                >
                  {driversListForManual.map((d) => (
                    <option key={d.code} value={d.code}>
                      COD {d.code} - {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Média (km/l) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={manualKml}
                    onChange={(e) => setManualKml(e.target.value)}
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Destino *</label>
                <select
                  value={manualDestCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    setManualDestCode(code);
                    const route = routes.find((r) => r.code === code);
                    setManualDestCustom(route ? route.name : '');
                  }}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
                >
                  {routes.map((route) => (
                    <option key={route.code} value={route.code}>
                      {route.name}
                    </option>
                  ))}
                  <option value="OUT">Outro Destino</option>
                </select>
              </div>

              {manualDestCode === 'OUT' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nome do Destino *</label>
                  <input
                    type="text"
                    value={manualDestCustom}
                    onChange={(e) => setManualDestCustom(e.target.value)}
                    placeholder="Ex: CABEDELO-PB"
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Placa Cavalo *</label>
                  <input
                    type="text"
                    value={manualCavalo}
                    onChange={(e) => setManualCavalo(e.target.value)}
                    placeholder="Ex: RLK-4A21"
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs uppercase font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Placa Sider (Carreta) *</label>
                  <input
                    type="text"
                    value={manualSider}
                    onChange={(e) => setManualSider(e.target.value)}
                    placeholder="Ex: SDR-1010"
                    required
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs uppercase font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Observações</label>
                <textarea
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Photo Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Foto Comprovante (Evidência) *</label>
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const objectUrl = URL.createObjectURL(file);
                      try {
                        const img = new Image();
                        await new Promise<void>((resolve, reject) => {
                          img.onload = () => resolve();
                          img.onerror = () => reject(new Error('Falha ao ler imagem'));
                          img.src = objectUrl;
                        });
                        const maxDim = 960;
                        let width = img.naturalWidth || 960;
                        let height = img.naturalHeight || 720;
                        if (width > maxDim || height > maxDim) {
                          const ratio = Math.min(maxDim / width, maxDim / height);
                          width = Math.round(width * ratio);
                          height = Math.round(height * ratio);
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                          ctx.drawImage(img, 0, 0, width, height);
                          setManualProofImage(canvas.toDataURL('image/jpeg', 0.78));
                          setManualProofCapturedAt(new Date().toISOString());
                        }
                        canvas.width = 0;
                        canvas.height = 0;
                      } catch {
                        setManualError('Erro ao processar a imagem selecionada.');
                      } finally {
                        URL.revokeObjectURL(objectUrl);
                      }
                    }}
                    className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 transition-all cursor-pointer"
                  />
                </div>
                {manualProofImage && (
                  <div className="mt-2 relative inline-block">
                    <img src={manualProofImage} alt="Comprovante" className="h-16 w-24 object-cover rounded-xl border border-slate-200 shadow-xs" />
                    <button
                      type="button"
                      onClick={() => { setManualProofImage(null); setManualProofCapturedAt(null); }}
                      className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-0.5 shadow-md"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              {manualError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>{manualError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsManualTripModalOpen(false)}
                  disabled={isSavingManual}
                  className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingManual}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold px-5 py-2.5 text-xs shadow-md shadow-emerald-600/20 transition-all"
                >
                  {isSavingManual ? 'Salvando no banco...' : 'Salvar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
