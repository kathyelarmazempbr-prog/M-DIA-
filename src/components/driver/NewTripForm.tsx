import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { KmlBadge } from '../common/KmlBadge';
import { CameraModal } from '../common/CameraModal';
import { ImageModal } from '../common/ImageModal';
import { Send, Camera, CheckCircle, Fuel, Truck, Calendar, FileText, UserCheck, ZoomIn, Clock, Trash2, RefreshCw, AlertCircle } from 'lucide-react';

interface NewTripFormProps {
  onSuccess?: () => void;
}

export const NewTripForm: React.FC<NewTripFormProps> = ({ onSuccess }) => {
  const { currentUser, users, routes, addTrip, getPerformanceColor } = useApp();

  const todayStr = new Date().toISOString().split('T')[0];

  const availableDrivers = (users || []).filter((u) => u.role === 'driver');
  const isDriver = currentUser?.role === 'driver';

  const defaultDriverCode = isDriver
    ? (currentUser?.code || '')
    : (availableDrivers[0]?.code || '');

  const [date, setDate] = useState(todayStr);
  const [selectedDriverCode, setSelectedDriverCode] = useState(defaultDriverCode);

  const [destinationCode, setDestinationCode] = useState('');
  const [destinationCustom, setDestinationCustom] = useState('');

  const [cavaloPlate, setCavaloPlate] = useState('');
  const [siderPlate, setSiderPlate] = useState('');

  const [kml, setKml] = useState<string>('2.60');
  const [notes, setNotes] = useState('');
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofCapturedAt, setProofCapturedAt] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);

  if (!currentUser) return null;

  const kmlNum = parseFloat(kml) || 0;
  const colors = getPerformanceColor(kmlNum);

  const activeDriver = isDriver
    ? currentUser
    : (availableDrivers.find((d) => d.code === (selectedDriverCode || defaultDriverCode)) || availableDrivers[0] || currentUser);

  const handleDestinationSelect = (code: string) => {
    setDestinationCode(code);
    if (code === 'OUT' || !code) {
      setDestinationCustom('');
    } else {
      const dest = routes.find((d) => d.code === code);
      if (dest) setDestinationCustom(dest.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kmlNum || kmlNum <= 0 || isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      await addTrip({
        date,
        driverId: activeDriver.id,
        driverCode: activeDriver.code || '',
        driverName: activeDriver.name || 'Motorista',
        originCode: 'FAB',
        originName: 'FÁBRICA DE ORIGEM',
        destinationCode: destinationCode || 'OUT',
        destinationName: destinationCustom || 'Destino Diverso',
        cavaloPlate: cavaloPlate.toUpperCase().trim(),
        siderPlate: siderPlate.toUpperCase().trim(),
        kml: kmlNum,
        notes,
        proofUrl: proofImage || '',
        proofCapturedAt: proofCapturedAt || (proofImage ? new Date().toISOString() : undefined),
      });

      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setCavaloPlate('');
        setSiderPlate('');
        setDestinationCode('');
        setDestinationCustom('');
        setNotes('');
        setProofImage(null);
        setProofCapturedAt(null);
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (err: any) {
      setSubmitError(
        err?.message?.includes('permission') || err?.message?.includes('PERMISSION_DENIED')
          ? 'Permissão negada ao gravar no banco de dados. Verifique as regras do Firestore.'
          : 'Erro ao salvar lançamento no banco de dados na nuvem. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-7 shadow-xs border border-slate-100 text-slate-800 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Fuel className="h-6 w-6 text-emerald-600" />
            <span>LANÇAR MÉDIA</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Registre os dados da viagem e média realizada para acompanhamento.
          </p>
        </div>
        <span className="hidden sm:inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 border border-slate-200">
          Cód. Motorista: <strong className="ml-1 text-emerald-700">{activeDriver.code}</strong>
        </span>
      </div>

      {submitted ? (
        <div className="py-12 text-center animate-in zoom-in-95 duration-200">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-4">
            <CheckCircle className="h-10 w-10" />
          </div>
          <h3 className="text-xl font-bold text-slate-900">Lançamento Salvo com Sucesso!</h3>
          <p className="text-sm text-slate-600 mt-2">
            A média do motorista <strong>{activeDriver.name}</strong> ({kmlNum.toFixed(2)} km/l) foi registrada no banco de dados.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {submitError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Section 0: Seleção de Motorista */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              <span>Motorista Responsável *</span>
            </label>

            {!isDriver ? (
              <select
                value={selectedDriverCode || defaultDriverCode}
                onChange={(e) => setSelectedDriverCode(e.target.value)}
                className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
              >
                {availableDrivers.map((d) => (
                  <option key={d.id} value={d.code}>
                    COD {d.code} - {d.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center justify-between text-sm font-bold text-slate-800 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                <span>{activeDriver.name}</span>
                <span className="text-xs font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                  COD {activeDriver.code}
                </span>
              </div>
            )}
          </div>

          {/* Section 1: Data e Destino da Viagem */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-600" />
              <span>Data & Destino da Viagem</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Data do Registro *
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Destino (Fábrica) *
                </label>
                <select
                  value={destinationCode}
                  onChange={(e) => handleDestinationSelect(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                >
                  <option value="">Selecione o Destino...</option>
                  {routes.map((dest) => (
                    <option key={`dest-${dest.code}`} value={dest.code}>
                      {dest.name}
                    </option>
                  ))}
                  <option value="OUT">Outro Destino (Digitação Livre)...</option>
                </select>
              </div>
            </div>

            {destinationCode === 'OUT' && (
              <div className="pt-1">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Nome do Destino / Fábrica *
                </label>
                <input
                  type="text"
                  value={destinationCustom}
                  onChange={(e) => setDestinationCustom(e.target.value)}
                  placeholder="Ex: ITAPISSUMA-PE, CABEDELO-PB, etc."
                  required
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors font-medium"
                />
              </div>
            )}
          </div>

          {/* Section 2: Equipamento */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-emerald-600" />
              <span>Placas dos Equipamentos</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Placa da Carreta *
                </label>
                <input
                  type="text"
                  value={cavaloPlate}
                  onChange={(e) => setCavaloPlate(e.target.value)}
                  placeholder="Ex: ABC-1D23"
                  required
                  className="w-full uppercase font-mono tracking-wider rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Placa do Sider *
                </label>
                <input
                  type="text"
                  value={siderPlate}
                  onChange={(e) => setSiderPlate(e.target.value)}
                  placeholder="Ex: SDR-1010"
                  required
                  className="w-full uppercase font-mono tracking-wider rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Média Realizada */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Fuel className="h-4 w-4 text-emerald-600" />
              <span>Média Realizada (km/l)</span>
            </h3>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="w-full sm:w-1/2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Média de Consumo (km/l) *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0.5"
                      max="10.0"
                      value={kml}
                      onChange={(e) => setKml(e.target.value)}
                      required
                      className="w-full rounded-xl bg-white border border-slate-300 px-3.5 py-3 text-2xl font-black text-emerald-700 focus:border-emerald-500 focus:outline-none shadow-xs"
                    />
                    <span className="absolute right-3 top-3.5 text-xs font-bold text-slate-400">
                      km/l
                    </span>
                  </div>
                </div>

                <div className={`w-full sm:w-1/2 rounded-xl p-3 border ${colors.bg} ${colors.border} ${colors.text} flex items-center justify-between`}>
                  <div>
                    <span className="block text-[10px] uppercase font-bold tracking-wider opacity-80">
                      Classificação da Média
                    </span>
                    <span className="text-sm font-extrabold block">
                      {colors.label}
                    </span>
                  </div>
                  <KmlBadge kml={kmlNum} size="lg" />
                </div>
              </div>

              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/80">
                <span className="flex items-center gap-1 text-emerald-700 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> ≥ 2.60 (Excelente)
                </span>
                <span className="flex items-center gap-1 text-amber-700 font-medium">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> 2.40 - 2.59 (Atenção)
                </span>
                <span className="flex items-center gap-1 text-rose-700 font-medium">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> &lt; 2.40 (Abaixo)
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Foto do Painel / Hodômetro */}
          <div className="space-y-2 pt-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-emerald-600" />
              <span>Foto do Painel / Hodômetro</span>
            </label>

            {!proofImage ? (
              <div>
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="w-full flex items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/90 p-4 text-sm font-bold text-emerald-800 transition-all cursor-pointer shadow-xs group"
                >
                  <div className="p-2 rounded-xl bg-white shadow-xs border border-emerald-200 text-emerald-600 group-hover:scale-105 transition-transform">
                    <Camera className="h-5 w-5" />
                  </div>
                  <span className="text-sm font-bold text-emerald-900">Registrar Foto</span>
                </button>
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-emerald-200 rounded-2xl space-y-3">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setIsZoomModalOpen(true)}
                    className="relative h-20 w-24 rounded-xl overflow-hidden border-2 border-emerald-500 bg-slate-900 shrink-0 group cursor-pointer shadow-xs"
                    title="Clique para dar zoom na foto"
                  >
                    <img src={proofImage} alt="Comprovante Anexado" className="h-full w-full object-cover group-hover:opacity-85 transition-opacity" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                      <ZoomIn className="h-6 w-6" />
                    </div>
                    <span className="absolute bottom-1 right-1 bg-black/70 text-[9px] text-white px-1 rounded font-mono">
                      Zoom
                    </span>
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>Foto Registrada</span>
                    </div>

                    {proofCapturedAt && (
                      <p className="text-[11px] text-slate-700 font-medium flex items-center gap-1 mt-1 bg-white border border-slate-200/80 rounded-lg px-2 py-1 w-fit">
                        <Clock className="h-3 w-3 text-emerald-600 shrink-0" />
                        <span>Horário:</span>
                        <strong className="text-slate-900 font-mono">{proofCapturedAt}</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsZoomModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Dar Zoom na Imagem</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Tirar Outra Foto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProofImage(null);
                      setProofCapturedAt(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer ml-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remover</span>
                  </button>
                </div>
              </div>
            )}

            <CameraModal
              isOpen={isCameraOpen}
              onClose={() => setIsCameraOpen(false)}
              driverName={activeDriver?.name}
              driverCode={activeDriver?.code}
              cavaloPlate={cavaloPlate}
              onCapture={(capturedDataUrl, _iso, formattedDateTime) => {
                setProofImage(capturedDataUrl);
                setProofCapturedAt(formattedDateTime);
              }}
            />

            <ImageModal
              imageUrl={isZoomModalOpen ? proofImage : null}
              title="Conferência da Foto do Painel"
              timestamp={proofCapturedAt || undefined}
              metadataInfo={`Motorista: ${activeDriver?.name || 'Motorista'} • Placa: ${cavaloPlate || '-'} • Média: ${kmlNum.toFixed(2)} km/l`}
              onClose={() => setIsZoomModalOpen(false)}
            />
          </div>

          {/* Section 5: Observações */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <span>Observações da Puxada (Opcional)</span>
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Trecho com serras fortes, trânsito na chegada ou condições climáticas."
              rows={2}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
            />
          </div>

          {/* Botão de Envio */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 py-4 px-6 text-base font-bold text-white transition-all shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>SALVANDO NO BANCO DE DADOS...</span>
              </>
            ) : (
              <>
                <Send className="h-5 w-5 stroke-[2.5]" />
                <span>CONFIRMAR E REGISTRAR MÉDIA</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
};
