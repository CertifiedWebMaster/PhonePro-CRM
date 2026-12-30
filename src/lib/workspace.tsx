import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { fetchWorkspaceSettings, saveWorkspaceSettings } from './db';
import { getTradeProfile, type TradeId, type TradeProfile } from './trades';
import type { ComplianceSettings, WorkspaceSetting } from '../types';

export const DEFAULT_COMPLIANCE: ComplianceSettings = {
  callingHoursStart: '08:00',
  callingHoursEnd: '20:30',
  enforceDnc: true,
  requireRecordingConsent: true,
  smsOptOutFooter: true,
};

const FALLBACK_SETTINGS: WorkspaceSetting = {
  aiProvider: 'gemini_conversational',
  defaultCallerId: '+1 (813) 555-0194',
  callerIds: ['+1 (813) 555-0194', '+1 (407) 555-0148'],
  tradeId: 'roofing_solar',
  companyName: 'Renova Restoration & Roofing',
  compliance: DEFAULT_COMPLIANCE,
  updatedBy: '',
};

interface WorkspaceContextValue {
  settings: WorkspaceSetting;
  trade: TradeProfile;
  loading: boolean;
  refreshSettings: () => Promise<void>;
  updateTrade: (tradeId: TradeId) => Promise<void>;
  setLocalSettings: (next: WorkspaceSetting) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  settings: FALLBACK_SETTINGS,
  trade: getTradeProfile('roofing_solar'),
  loading: false,
  refreshSettings: async () => {},
  updateTrade: async () => {},
  setLocalSettings: () => {},
});

const TRADE_STORAGE_KEY = 'renova_active_trade_v1';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const [settings, setSettings] = useState<WorkspaceSetting>(() => {
    let savedTrade: TradeId = 'roofing_solar';
    try {
      const t = window.localStorage.getItem(TRADE_STORAGE_KEY);
      if (t) savedTrade = t as TradeId;
    } catch {
      // ignore
    }
    return { ...FALLBACK_SETTINGS, tradeId: savedTrade };
  });
  const [loading, setLoading] = useState(false);

  const refreshSettings = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const remote = await fetchWorkspaceSettings();
      setSettings((prev) => ({
        ...prev,
        ...remote,
        tradeId: remote.tradeId || prev.tradeId || 'roofing_solar',
        companyName:
          remote.companyName &&
          remote.companyName !== 'AutoDialer Pro Services' &&
          remote.companyName !== 'Florida Roof Advisors'
            ? remote.companyName
            : 'Renova Restoration & Roofing',
        compliance: remote.compliance || DEFAULT_COMPLIANCE,
      }));
    } catch {
      // keep fallback settings
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile) {
      void refreshSettings();
    }
  }, [profile, refreshSettings]);

  const updateTrade = useCallback(
    async (tradeId: TradeId) => {
      try {
        window.localStorage.setItem(TRADE_STORAGE_KEY, tradeId);
      } catch {
        // ignore
      }
      setSettings((prev) => ({ ...prev, tradeId }));
      if (profile && profile.role === 'admin') {
        try {
          const saved = await saveWorkspaceSettings(profile, {
            aiProvider: settings.aiProvider,
            defaultCallerId: settings.defaultCallerId,
            callerIds: settings.callerIds,
            tradeId,
            companyName:
              settings.companyName &&
              settings.companyName !== 'AutoDialer Pro Services' &&
              settings.companyName !== 'Florida Roof Advisors'
                ? settings.companyName
                : 'Renova Restoration & Roofing',
            compliance: settings.compliance || DEFAULT_COMPLIANCE,
          });
          setSettings(saved);
        } catch {
          // local preference already applied
        }
      }
    },
    [profile, settings]
  );

  const trade = getTradeProfile(settings.tradeId);

  return (
    <WorkspaceContext.Provider
      value={{
        settings,
        trade,
        loading,
        refreshSettings,
        updateTrade,
        setLocalSettings: setSettings,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
