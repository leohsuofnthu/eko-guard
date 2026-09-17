export function MapLegend() {
  return (
    <div className="absolute bottom-6 left-6 z-[400] w-72 rounded-xl border border-gray-200 bg-white/95 p-5 shadow-xl backdrop-blur-sm">
      <h4 className="mb-3 border-b border-gray-100 pb-2 text-sm font-bold text-gray-800">
        Map Legend
      </h4>
      <div className="space-y-3 text-sm">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-2 border-emerald-700 bg-emerald-500/40" />
          <span className="text-gray-600">Bird areas · EOÜ (EELIS)</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-2 border-cyan-700 bg-cyan-500/40" />
          <span className="text-gray-600">Peatlands · Wetland NGO</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-2 border-orange-600 bg-orange-400/40" />
          <span className="text-gray-600">Safe Permit (Metsaregister)</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-2 border-red-700 bg-red-500/55" />
          <span className="font-semibold text-red-600">Spatial Conflict Detected</span>
        </div>
      </div>
    </div>
  );
}
