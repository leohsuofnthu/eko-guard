export function Header() {
  return (
    <header className="z-10 flex h-11 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4">
      <h2 className="text-sm font-semibold text-gray-800">
        Daily Audit Dashboard
        <span className="ml-2 hidden font-normal text-gray-400 sm:inline">
          · live Metsaregister × EELIS
        </span>
      </h2>
      <div className="flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-1">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
        <span className="text-[11px] font-medium text-green-700">Engine active</span>
      </div>
    </header>
  );
}
