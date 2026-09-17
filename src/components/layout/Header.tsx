export function Header() {
  return (
    <header className="z-10 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-8 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-gray-800">Daily Audit Dashboard</h2>
        <p className="text-xs text-gray-500">
          Processing real-time GeoJSON intersections from Maa-amet APIs
        </p>
      </div>
      <div className="flex gap-4">
        <div className="flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1.5">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
          <span className="text-sm font-medium text-green-700">Spatial Engine Active</span>
        </div>
      </div>
    </header>
  );
}
