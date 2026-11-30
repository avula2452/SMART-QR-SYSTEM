export function VegMark({
  isVeg,
  showLabel = true,
}: {
  isVeg: boolean;
  showLabel?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap shrink-0">
      <span
        aria-hidden="true"
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border ${
          isVeg ? 'border-emerald-700' : 'border-red-700'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isVeg ? 'bg-emerald-700' : 'bg-red-700'
          }`}
        />
      </span>
      {showLabel ? <span>{isVeg ? 'Veg' : 'Non-Veg'}</span> : <span className="sr-only">{isVeg ? 'Veg' : 'Non-Veg'}</span>}
    </span>
  );
}
