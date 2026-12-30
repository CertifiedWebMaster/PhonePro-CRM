import { useState } from 'react';
import type { Lead } from '../types';
import { GoogleLeadsMap, type MapColorMode } from './GoogleLeadsMap';

interface LeadsMapProps {
  leads: Lead[];
  onSelectLead: (lead: Lead) => void;
  onLeadGeocoded?: (leadId: string, lat: number, lng: number) => void;
}

export function LeadsMap({ leads, onSelectLead, onLeadGeocoded }: LeadsMapProps) {
  const [colorMode, setColorMode] = useState<MapColorMode>('stage');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-white/[0.08] overflow-hidden">
      <GoogleLeadsMap
        leads={leads}
        selectedLeadId={selectedId}
        colorMode={colorMode}
        onColorModeChange={setColorMode}
        onSelectLead={(lead) => {
          setSelectedId(lead.id);
          onSelectLead(lead);
        }}
        onLeadGeocoded={onLeadGeocoded}
        heightClassName="h-[60vh] min-h-[420px]"
      />
    </div>
  );
}
