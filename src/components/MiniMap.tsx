import { ExternalLink, MapPin } from 'lucide-react';

interface MiniMapProps {
  address?: string;
  height?: string;
}

export function MiniMap({ address, height = 'h-48' }: MiniMapProps) {
  if (!address) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 px-4 py-4 text-xs text-slate-500 flex items-center gap-2">
        <MapPin size={14} className="shrink-0" />
        <span>No property address on file for this contact.</span>
      </div>
    );
  }

  const q = encodeURIComponent(address);
  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <span className="flex items-start gap-2 text-xs text-slate-200 min-w-0">
          <MapPin size={14} className="text-rose-400 shrink-0 mt-0.5" />
          <span className="break-words">{address}</span>
        </span>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${q}`}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-indigo-400 hover:text-indigo-200 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          Open <ExternalLink size={12} />
        </a>
      </div>
      <iframe
        title={`Satellite map of ${address}`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className={`w-full ${height} rounded-xl border border-white/10 bg-[#1F2937]`}
        src={`https://maps.google.com/maps?q=${q}&t=k&z=18&output=embed`}
      />
    </div>
  );
}
